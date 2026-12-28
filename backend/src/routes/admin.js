// Panel de administración: usuarios, contraseñas y permisos por pestaña y campo. Solo rol "admin".
const express = require("express");
const bcrypt = require("bcryptjs");
const { query, requireDb } = require("../db/supabase");
const { requireAuth, requireRole, invalidar } = require("../middleware/auth");
const P = require("../lib/permisos");
const S = require("../lib/seguridad");
const correo = require("../services/correo");
const { registrar } = require("../lib/bitacora");

const router = express.Router();
router.use(requireAuth, requireRole("admin"), requireDb);

const ROLES = ["admin", "usuario", "personal"];
const USUARIO_RE = /^[A-Za-z0-9._-]{3,40}$/;

const publico = (u) => ({
  usuario: u.usuario, rol: u.rol, activo: u.activo !== false, correo: u.correo || "", correoVerificado: !!u.correo_verificado,
  debeCambiarPassword: !!u.debe_cambiar_password, creadoEn: u.creado_en, personalizado: !!u.personalizado,
});

async function admins() {
  return Number((await query("select count(*)::int as n from usuarios where rol = 'admin' and activo", [])).rows[0].n);
}

router.get("/catalogo", (req, res) => {
  res.json({
    niveles: P.NIVELES,
    roles: ROLES,
    pestanas: P.ids().map((id) => ({ id, ...P.CATALOGO[id] })),
    plantillas: Object.fromEntries(ROLES.map((r) => [r, P.calcular(r, {})])),
  });
});

router.get("/usuarios", async (req, res, next) => {
  try {
    const r = await query(
      `select u.usuario, u.rol, u.activo, u.correo, u.correo_verificado, u.debe_cambiar_password, u.creado_en,
              (p.usuario is not null and p.datos <> '{}'::jsonb) as personalizado
         from usuarios u left join permisos_usuario p on p.usuario = u.usuario order by u.usuario`, []);
    res.json({ usuarios: r.rows.map(publico) });
  } catch (e) { next(e); }
});

router.post("/usuarios", async (req, res, next) => {
  try {
    const usuario = String(req.body?.usuario ?? "").trim();
    const rol = req.body?.rol;
    if (!USUARIO_RE.test(usuario)) return res.status(400).json({ error: "El usuario debe tener de 3 a 40 caracteres (letras, números, punto, guion)." });
    if (!ROLES.includes(rol)) return res.status(400).json({ error: "Rol no válido." });
    const c = req.body?.correo ? S.normalizarCorreo(req.body.correo) : "";
    if (c && !S.CORREO_RE.test(c)) return res.status(400).json({ error: "Correo no válido." });
    let password = String(req.body?.password ?? "");
    let temporal = false;
    if (!password) { password = S.passwordTemporal(); temporal = true; }
    else { const mal = S.validarPassword(password); if (mal) return res.status(400).json({ error: mal }); }
    try {
      await query("insert into usuarios (usuario, password_hash, rol, correo, correo_verificado, debe_cambiar_password) values ($1,$2,$3,$4,false,true)",
        [usuario, bcrypt.hashSync(password, 10), rol, c || null]);
    } catch (e) {
      if (e.code === "23505") return res.status(409).json({ error: "Ese usuario ya existe." });
      throw e;
    }
    registrar(req, "usuario.crear", usuario, `rol ${rol}`);
    res.status(201).json({ ok: true, usuario, passwordTemporal: temporal ? password : undefined });
  } catch (e) { next(e); }
});

router.put("/usuarios/:usuario", async (req, res, next) => {
  try {
    const nombre = req.params.usuario;
    const actual = (await query("select * from usuarios where usuario = $1", [nombre])).rows[0];
    if (!actual) return res.status(404).json({ error: "Usuario no encontrado." });
    const rol = req.body?.rol ?? actual.rol;
    const activo = typeof req.body?.activo === "boolean" ? req.body.activo : actual.activo;
    if (!ROLES.includes(rol)) return res.status(400).json({ error: "Rol no válido." });
    const quitaAdmin = actual.rol === "admin" && actual.activo && (rol !== "admin" || !activo);
    if (nombre === req.usuario.usuario && (rol !== "admin" || !activo)) return res.status(400).json({ error: "No puedes quitarte el rol de administrador ni desactivarte." });
    if (quitaAdmin && (await admins()) <= 1) return res.status(400).json({ error: "Debe quedar al menos un administrador activo." });
    let c = actual.correo;
    let verificado = actual.correo_verificado;
    if (req.body?.correo !== undefined) {
      c = S.normalizarCorreo(req.body.correo) || null;
      if (c && !S.CORREO_RE.test(c)) return res.status(400).json({ error: "Correo no válido." });
      verificado = c && c === actual.correo ? actual.correo_verificado : false;
    }
    await query("update usuarios set rol = $1, activo = $2, correo = $3, correo_verificado = $4, token_version = token_version + $5 where usuario = $6",
      [rol, activo, c, verificado, !activo || rol !== actual.rol ? 1 : 0, nombre]);
    invalidar(nombre);
    registrar(req, "usuario.editar", nombre, `rol ${rol}, ${activo ? "activo" : "inactivo"}`);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.post("/usuarios/:usuario/password", async (req, res, next) => {
  try {
    const nombre = req.params.usuario;
    if (nombre === req.usuario.usuario) return res.status(400).json({ error: "Para cambiar tu propia contraseña usa «Mi perfil» (clic en tu nombre del menú)." });
    if (!(await query("select 1 from usuarios where usuario = $1", [nombre])).rows[0]) return res.status(404).json({ error: "Usuario no encontrado." });
    const nueva = req.body?.password ? String(req.body.password) : S.passwordTemporal();
    const mal = S.validarPassword(nueva);
    if (mal) return res.status(400).json({ error: mal });
    await query("update usuarios set password_hash = $1, debe_cambiar_password = true, token_version = token_version + 1 where usuario = $2", [bcrypt.hashSync(nueva, 10), nombre]);
    invalidar(nombre);
    registrar(req, "usuario.password", nombre, "contraseña temporal asignada");
    res.json({ ok: true, passwordTemporal: nueva });
  } catch (e) { next(e); }
});

router.post("/usuarios/:usuario/enviar-reset", async (req, res, next) => {
  try {
    const u = (await query("select usuario, correo, correo_verificado, activo from usuarios where usuario = $1", [req.params.usuario])).rows[0];
    if (!u) return res.status(404).json({ error: "Usuario no encontrado." });
    if (!u.correo || !u.correo_verificado) return res.status(400).json({ error: "Este usuario no tiene un correo confirmado. Asígnale una contraseña temporal." });
    const token = S.tokenAleatorio();
    await query("update tokens_correo set usado = true where usuario = $1 and tipo = 'reset' and not usado", [u.usuario]);
    await query("insert into tokens_correo (usuario, tipo, hash, correo, expira) values ($1,'reset',$2,$3, now() + interval '30 minutes')", [u.usuario, S.sha256(token), u.correo]);
    try {
      await correo.enviar({ para: u.correo, ...correo.correoRestablecer({ usuario: u.usuario, token, minutos: 30 }) });
    } catch (e) {
      return res.status(e.noConfigurado ? 503 : 502).json({ error: e.message });
    }
    res.json({ ok: true, mensaje: `Enlace enviado a ${u.correo}.` });
  } catch (e) { next(e); }
});

router.delete("/usuarios/:usuario", async (req, res, next) => {
  try {
    const nombre = req.params.usuario;
    if (nombre === req.usuario.usuario) return res.status(400).json({ error: "No puedes eliminar tu propio usuario." });
    const u = (await query("select rol, activo from usuarios where usuario = $1", [nombre])).rows[0];
    if (!u) return res.status(404).json({ error: "Usuario no encontrado." });
    if (u.rol === "admin" && u.activo && (await admins()) <= 1) return res.status(400).json({ error: "Debe quedar al menos un administrador activo." });
    await query("delete from permisos_usuario where usuario = $1", [nombre]);
    await query("delete from tokens_correo where usuario = $1", [nombre]);
    await query("delete from usuarios where usuario = $1", [nombre]);
    invalidar(nombre);
    registrar(req, "usuario.eliminar", nombre);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

router.get("/usuarios/:usuario/permisos", async (req, res, next) => {
  try {
    const u = (await query("select rol from usuarios where usuario = $1", [req.params.usuario])).rows[0];
    if (!u) return res.status(404).json({ error: "Usuario no encontrado." });
    const p = (await query("select datos from permisos_usuario where usuario = $1", [req.params.usuario])).rows[0];
    const overrides = p ? (typeof p.datos === "string" ? JSON.parse(p.datos) : p.datos) : {};
    res.json({ rol: u.rol, overrides, plantilla: P.calcular(u.rol, {}), efectivo: P.calcular(u.rol, overrides), bloqueado: u.rol === "admin" });
  } catch (e) { next(e); }
});

router.put("/usuarios/:usuario/permisos", async (req, res, next) => {
  try {
    const nombre = req.params.usuario;
    const u = (await query("select rol from usuarios where usuario = $1", [nombre])).rows[0];
    if (!u) return res.status(404).json({ error: "Usuario no encontrado." });
    if (u.rol === "admin") return res.status(400).json({ error: "Los administradores siempre tienen acceso completo." });
    const overrides = P.limpiarOverrides(req.body?.overrides);
    await query(
      `insert into permisos_usuario (usuario, datos, actualizado_por, actualizado_en) values ($1,$2::jsonb,$3,now())
       on conflict (usuario) do update set datos = excluded.datos, actualizado_por = excluded.actualizado_por, actualizado_en = now()`,
      [nombre, JSON.stringify(overrides), req.usuario.usuario]);
    invalidar(nombre);
    registrar(req, "permisos.guardar", nombre, `${Object.keys(overrides.tabs || {}).length} pestañas, ${Object.keys(overrides.campos || {}).length} con campos ajustados`);
    res.json({ ok: true, efectivo: P.calcular(u.rol, overrides) });
  } catch (e) { next(e); }
});

router.delete("/usuarios/:usuario/permisos", async (req, res, next) => {
  try {
    await query("delete from permisos_usuario where usuario = $1", [req.params.usuario]);
    invalidar(req.params.usuario);
    registrar(req, "permisos.restablecer", req.params.usuario);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Últimos movimientos registrados (más recientes primero).
router.get("/bitacora", async (req, res, next) => {
  try {
    const n = Math.min(Math.max(parseInt(req.query.limite, 10) || 100, 1), 500);
    const r = await query("select id, fecha, usuario, accion, objeto, detalle from bitacora order by id desc limit $1", [n]);
    res.json({ registros: r.rows });
  } catch (e) { next(e); }
});

module.exports = router;
