const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { query } = require("../db/supabase");
const { requireAuth, invalidar } = require("../middleware/auth");
const S = require("../lib/seguridad");
const correo = require("../services/correo");

const router = express.Router();
const MIN_RESET = 30;
const MIN_CODIGO = 15;
const FALSO_HASH = bcrypt.hashSync("no-existe-" + Date.now(), 10);
const hoyPlus = (min) => new Date(Date.now() + min * 60000);

const firmar = (r) =>
  jwt.sign({ usuario: r.usuario, rol: r.rol, v: Number(r.token_version || 0) }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "12h",
  });

const perfil = (u) => ({
  usuario: u.usuario, rol: u.rol, correo: u.correo || "", correoVerificado: !!u.correoVerificado,
  debeCambiarPassword: !!u.debeCambiarPassword, permisos: u.permisos,
});

router.post("/login", async (req, res, next) => {
  try {
    const { usuario, password } = req.body || {};
    if (!usuario || !password) return res.status(400).json({ error: "Usuario y contraseña son obligatorios." });
    const nombre = String(usuario).trim().slice(0, 80);
    // Solo los intentos FALLIDOS cuentan (por IP y por usuario), para no bloquear a quien comparte IP en la oficina.
    if (S.bloqueado(`login-ip:${req.ip}`, 30, 15 * 60000) || S.bloqueado(`login-u:${nombre.toLowerCase()}`, 10, 15 * 60000)) {
      return res.status(429).json({ error: "Demasiados intentos. Espera unos minutos." });
    }

    const { rows } = await query("select * from usuarios where usuario = $1", [nombre]);
    const r = rows[0];
    // Se compara siempre contra un hash (aunque el usuario no exista) para que el tiempo de respuesta no delate qué usuarios existen.
    const ok = bcrypt.compareSync(String(password), r?.password_hash || FALSO_HASH);
    if (!r || r.activo === false || !ok) {
      S.fallo(`login-ip:${req.ip}`); S.fallo(`login-u:${nombre.toLowerCase()}`);
      return res.status(401).json({ error: "Usuario o contraseña incorrectos." });
    }
    const { cargarContexto } = require("../middleware/auth");
    invalidar(r.usuario);
    const ctx = await cargarContexto(r.usuario);
    res.json({
      token: firmar(r),
      ...perfil({ ...ctx, correoVerificado: ctx.correo_verificado, debeCambiarPassword: ctx.debe_cambiar_password }),
    });
  } catch (e) { next(e); }
});

router.get("/me", requireAuth, (req, res) => res.json(perfil(req.usuario)));

// ---- Recuperación de contraseña ----------------------------------------------------------
// Siempre responde igual, exista o no la cuenta, para no revelar qué usuarios o correos hay.
router.post("/olvide", async (req, res, next) => {
  const generico = { ok: true, mensaje: "Si la cuenta existe y tiene un correo confirmado, te enviamos un enlace para crear una contraseña nueva." };
  try {
    const dato = String(req.body?.dato ?? "").trim();
    if (!dato) return res.status(400).json({ error: "Escribe tu usuario o tu correo." });
    if (!S.limitar(`olvide-ip:${req.ip}`, 8, 15 * 60000) || !S.limitar(`olvide:${dato.toLowerCase()}`, 3, 15 * 60000)) {
      return res.status(429).json({ error: "Demasiadas solicitudes. Intenta de nuevo en unos minutos." });
    }
    const { rows } = await query(
      "select usuario, correo from usuarios where activo and correo_verificado and (usuario = $1 or lower(correo) = $2) limit 1",
      [dato, S.normalizarCorreo(dato)]
    );
    const u = rows[0];
    if (u) {
      const token = S.tokenAleatorio();
      await query("update tokens_correo set usado = true where usuario = $1 and tipo = 'reset' and not usado", [u.usuario]);
      await query("insert into tokens_correo (usuario, tipo, hash, correo, expira) values ($1,'reset',$2,$3,$4)", [u.usuario, S.sha256(token), u.correo, hoyPlus(MIN_RESET)]);
      // Sin await: así la respuesta tarda igual exista o no la cuenta.
      correo.enviar({ para: u.correo, ...correo.correoRestablecer({ usuario: u.usuario, token, minutos: MIN_RESET }) })
        .catch((e) => console.error("[auth] no se pudo enviar el correo de restablecimiento:", e.message));
    }
    res.json(generico);
  } catch (e) { next(e); }
});

router.post("/restablecer", async (req, res, next) => {
  try {
    const { token, password } = req.body || {};
    if (!token) return res.status(400).json({ error: "El enlace no es válido." });
    if (!S.limitar(`restablecer:${req.ip}`, 15, 15 * 60000)) return res.status(429).json({ error: "Demasiados intentos. Espera unos minutos." });
    const mal = S.validarPassword(password);
    if (mal) return res.status(400).json({ error: mal });

    const t = (await query("select id, usuario from tokens_correo where hash = $1 and tipo = 'reset' and not usado and expira > now()", [S.sha256(token)])).rows[0];
    if (!t) return res.status(400).json({ error: "El enlace venció o ya se usó. Solicita uno nuevo." });

    await query("update tokens_correo set usado = true where id = $1", [t.id]);
    await query(
      "update usuarios set password_hash = $1, debe_cambiar_password = false, token_version = token_version + 1 where usuario = $2",
      [bcrypt.hashSync(String(password), 10), t.usuario]
    );
    invalidar(t.usuario);
    res.json({ ok: true, mensaje: "Contraseña actualizada. Ya puedes iniciar sesión." });
  } catch (e) { next(e); }
});

// ---- Cambiar contraseña estando dentro ----------------------------------------------------
router.post("/cambiar-password", requireAuth, async (req, res, next) => {
  try {
    const { actual, nueva } = req.body || {};
    const mal = S.validarPassword(nueva);
    if (mal) return res.status(400).json({ error: mal });
    const r = (await query("select password_hash, token_version from usuarios where usuario = $1", [req.usuario.usuario])).rows[0];
    if (!r || !bcrypt.compareSync(String(actual ?? ""), r.password_hash)) return res.status(400).json({ error: "La contraseña actual no es correcta." });
    if (String(actual) === String(nueva)) return res.status(400).json({ error: "La contraseña nueva debe ser distinta." });
    const v = Number(r.token_version) + 1;
    await query("update usuarios set password_hash = $1, debe_cambiar_password = false, token_version = $2 where usuario = $3", [bcrypt.hashSync(String(nueva), 10), v, req.usuario.usuario]);
    invalidar(req.usuario.usuario);
    // Devuelve un token nuevo para que esta sesión siga activa (las demás se cierran).
    res.json({ ok: true, token: firmar({ usuario: req.usuario.usuario, rol: req.usuario.rol, token_version: v }) });
  } catch (e) { next(e); }
});

// ---- Registrar / confirmar el correo del usuario ------------------------------------------
router.post("/correo/solicitar", requireAuth, async (req, res, next) => {
  try {
    const c = S.normalizarCorreo(req.body?.correo);
    if (!S.CORREO_RE.test(c) || c.length > 120) return res.status(400).json({ error: "Escribe un correo válido." });
    if (!S.limitar(`correo:${req.usuario.usuario}`, 5, 60 * 60000)) return res.status(429).json({ error: "Demasiados códigos solicitados. Intenta más tarde." });
    const otro = (await query("select 1 from usuarios where lower(correo) = $1 and correo_verificado and usuario <> $2", [c, req.usuario.usuario])).rows[0];
    if (otro) return res.status(409).json({ error: "Ese correo ya está en uso por otra cuenta." });

    const cod = S.codigo6();
    await query("update tokens_correo set usado = true where usuario = $1 and tipo = 'verificar' and not usado", [req.usuario.usuario]);
    await query("insert into tokens_correo (usuario, tipo, hash, correo, expira) values ($1,'verificar',$2,$3,$4)", [req.usuario.usuario, S.sha256(`${req.usuario.usuario}:${cod}`), c, hoyPlus(MIN_CODIGO)]);
    try {
      await correo.enviar({ para: c, ...correo.correoCodigo({ usuario: req.usuario.usuario, codigo: cod, minutos: MIN_CODIGO }) });
    } catch (e) {
      if (e.noConfigurado) return res.status(503).json({ error: e.message + " Pide al administrador que configure BREVO_API_KEY o RESEND_API_KEY." });
      return res.status(502).json({ error: e.message });
    }
    res.json({ ok: true, mensaje: `Enviamos un código de 6 dígitos a ${c}.` });
  } catch (e) { next(e); }
});

router.post("/correo/confirmar", requireAuth, async (req, res, next) => {
  try {
    const cod = String(req.body?.codigo ?? "").trim();
    const t = (await query("select id, correo, hash, intentos from tokens_correo where usuario = $1 and tipo = 'verificar' and not usado and expira > now() order by id desc limit 1", [req.usuario.usuario])).rows[0];
    if (!t) return res.status(400).json({ error: "El código venció. Solicita uno nuevo." });
    if (t.intentos >= 5) return res.status(429).json({ error: "Demasiados intentos. Solicita un código nuevo." });
    if (t.hash !== S.sha256(`${req.usuario.usuario}:${cod}`)) {
      await query("update tokens_correo set intentos = intentos + 1 where id = $1", [t.id]);
      return res.status(400).json({ error: "El código no es correcto." });
    }
    await query("update tokens_correo set usado = true where id = $1", [t.id]);
    try {
      await query("update usuarios set correo = $1, correo_verificado = true where usuario = $2", [t.correo, req.usuario.usuario]);
    } catch (e) {
      if (e.code === "23505") return res.status(409).json({ error: "Ese correo ya está en uso por otra cuenta." });
      throw e;
    }
    invalidar(req.usuario.usuario);
    res.json({ ok: true, correo: t.correo });
  } catch (e) { next(e); }
});

module.exports = router;
module.exports.firmar = firmar;
