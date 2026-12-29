// Registro de visitas a unidades: llegada, salida, foto y observaciones.
const express = require("express");
const { query, requireDb } = require("../db/supabase");
const { requireAuth, requireTab } = require("../middleware/auth");
const { registrar } = require("../lib/bitacora");

const router = express.Router();
router.use(requireAuth, requireTab("unidades"), requireDb);

const texto = (v) => String(v ?? "").trim().slice(0, 1000);
const foto = (v) => (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(v || "") && v.length <= 700000 ? v : "");
const coord = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

router.get("/", async (req, res, next) => {
  try {
    const r = await query(
      "select id, usuario, llegada, salida, observaciones, foto <> '' as con_foto, latitud, longitud from visitas where clave = $1 order by llegada desc limit 10",
      [String(req.query.clave || "")]);
    res.json({ visitas: r.rows, yo: req.usuario.usuario });
  } catch (e) { next(e); }
});

router.get("/:id/foto", async (req, res, next) => {
  try {
    const r = await query("select foto from visitas where id = $1", [Number(req.params.id) || 0]);
    res.json({ foto: r.rows[0]?.foto || "" });
  } catch (e) { next(e); }
});

// Llegada: la hora la pone el servidor.
router.post("/", async (req, res, next) => {
  try {
    const clave = String(req.body?.clave || "").slice(0, 60);
    const u = await query("select 1 from unidades_medicas where clave = $1", [clave]);
    if (!u.rows.length) return res.status(404).json({ error: "La unidad no existe." });
    const abierta = await query("select 1 from visitas where clave = $1 and usuario = $2 and salida is null", [clave, req.usuario.usuario]);
    if (abierta.rows.length) return res.status(409).json({ error: "Ya tienes una visita abierta en esta unidad." });
    await query("insert into visitas (clave, usuario, latitud, longitud) values ($1, $2, $3, $4)",
      [clave, req.usuario.usuario, coord(req.body.latitud), coord(req.body.longitud)]);
    registrar(req, "visitas.llegada", clave);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// Salida: solo quien abrió la visita.
router.put("/:id/salida", async (req, res, next) => {
  try {
    const f = req.body?.foto;
    if (f && !foto(f)) return res.status(400).json({ error: "La foto no es válida o pesa demasiado." });
    const r = await query(
      "update visitas set salida = now(), observaciones = $1, foto = $2 where id = $3 and usuario = $4 and salida is null returning clave",
      [texto(req.body?.observaciones), foto(f), Number(req.params.id) || 0, req.usuario.usuario]);
    if (!r.rows.length) return res.status(404).json({ error: "No se encontró tu visita abierta." });
    registrar(req, "visitas.salida", r.rows[0].clave);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
