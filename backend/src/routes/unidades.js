// Unidades con ubicación (clave, denominación, región, latitud/longitud, enlace de Maps) para el mapa y las rutas.
const express = require("express");
const { getPool, query, requireDb } = require("../db/supabase");
const { requireAuth, requireRole, requireTab } = require("../middleware/auth");
const { registrar } = require("../lib/bitacora");

// Rectángulo aproximado de México: lo que caiga fuera casi siempre es un error de captura (lat/lon invertidas, signo…).
const enMexico = (lat, lon) => lat >= 14 && lat <= 33 && lon >= -119 && lon <= -86;

const router = express.Router();
const MAX_FILAS = 20000;

router.get("/", requireAuth, requireTab("unidades"), requireDb, async (req, res, next) => {
  try {
    const r = await query(
      "select clave, denominacion, region, latitud, longitud, enlace, es_hospital, domicilio, operarios, apertura, cierre, servicios, actualizado_en from unidades_medicas order by region, denominacion", []);
    res.json({
      unidades: r.rows.map((u) => ({
        clave: u.clave, denominacion: u.denominacion, region: u.region, latitud: Number(u.latitud), longitud: Number(u.longitud),
        enlace: u.enlace, esHospital: !!u.es_hospital,
        domicilio: u.domicilio, operarios: u.operarios, servicios: u.servicios || {}, apertura: u.apertura, cierre: u.cierre,
      })),
      actualizado: r.rows.reduce((m, u) => (!m || u.actualizado_en > m ? u.actualizado_en : m), null),
    });
  } catch (e) { next(e); }
});

const texto = (v, max) => String(v ?? "").trim().slice(0, max);

// POST /api/unidades/importar { filas: [{clave, denominacion, region, latitud, longitud, enlace, esHospital}], modo: "reemplazar" | "agregar" }
router.post("/importar", requireAuth, requireRole("admin"), requireDb, async (req, res, next) => {
  try {
    const filas = Array.isArray(req.body?.filas) ? req.body.filas : [];
    const modo = req.body?.modo === "agregar" ? "agregar" : "reemplazar";
    if (!filas.length) return res.status(400).json({ error: "El archivo no trae unidades." });
    if (filas.length > MAX_FILAS) return res.status(400).json({ error: `Máximo ${MAX_FILAS} unidades por carga.` });

    const limpias = new Map();
    let descartadas = 0;
    for (const f of filas) {
      const lat = Number(f.latitud), lon = Number(f.longitud);
      const clave = texto(f.clave, 60), denominacion = texto(f.denominacion, 300);
      if (!clave || !denominacion || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { descartadas++; continue; }
      const enlace = texto(f.enlace, 500);
      const op = String(f.operarios ?? "").trim() === "" ? null : Number(f.operarios);
      // Una misma CLUES puede venir en varios servicios: se juntan sus operarios por servicio.
      const servicios = { ...(limpias.get(clave)?.[11] || {}) };
      const servicio = texto(f.servicio, 120);
      if (servicio) Object.defineProperty(servicios, servicio, { value: Number.isInteger(op) && op >= 0 && op <= 100000 ? op : null, enumerable: true, configurable: true, writable: true });
      limpias.set(clave, [clave, denominacion, texto(f.region, 120), lat, lon, /^https?:\/\//i.test(enlace) ? enlace : "", !!f.esHospital, texto(f.domicilio, 400), Number.isInteger(op) && op >= 0 && op <= 100000 ? op : null, texto(f.apertura, 5), texto(f.cierre, 5), servicios]);
    }
    if (!limpias.size) return res.status(400).json({ error: "Ninguna fila tiene clave, denominación y coordenadas válidas." });

    // Todo en una transacción: si algo falla a la mitad, el catálogo anterior queda intacto.
    const todas = [...limpias.values()];
    const cli = await getPool().connect();
    try {
      await cli.query("begin");
      if (modo === "reemplazar") await cli.query("delete from unidades_medicas");
      for (let i = 0; i < todas.length; i += 500) {
        const lote = todas.slice(i, i + 500);
        const col = (n) => lote.map((v) => v[n]);
        await cli.query(
          `insert into unidades_medicas (clave, denominacion, region, latitud, longitud, enlace, es_hospital, domicilio, operarios, apertura, cierre, servicios)
           select * from unnest($1::text[], $2::text[], $3::text[], $4::float8[], $5::float8[], $6::text[], $7::boolean[], $8::text[], $9::int[], $10::text[], $11::text[], $12::jsonb[])
           on conflict (clave) do update set denominacion = excluded.denominacion, region = excluded.region, latitud = excluded.latitud,
             longitud = excluded.longitud, enlace = excluded.enlace, es_hospital = excluded.es_hospital, actualizado_en = now(),
             domicilio = coalesce(nullif(excluded.domicilio, ''), unidades_medicas.domicilio),
             operarios = coalesce(excluded.operarios, unidades_medicas.operarios),
             apertura = coalesce(nullif(excluded.apertura, ''), unidades_medicas.apertura),
             cierre = coalesce(nullif(excluded.cierre, ''), unidades_medicas.cierre),
             servicios = unidades_medicas.servicios || excluded.servicios`,
          [col(0), col(1), col(2), col(3), col(4), col(5), col(6), col(7), col(8), col(9), col(10), col(11).map((s) => JSON.stringify(s))]);
      }
      await cli.query("commit");
    } catch (e) {
      await cli.query("rollback").catch(() => {});
      throw e;
    } finally {
      cli.release();
    }
    const fueraDeMexico = todas.filter((v) => !enMexico(v[3], v[4])).map((v) => v[0]);
    registrar(req, "unidades.importar", modo, `${limpias.size} guardadas, ${descartadas} descartadas, ${fueraDeMexico.length} fuera de México`);
    res.json({ ok: true, guardadas: limpias.size, descartadas, modo, fueraDeMexico: fueraDeMexico.slice(0, 20), totalFueraDeMexico: fueraDeMexico.length });
  } catch (e) { next(e); }
});

// PUT /api/unidades/:clave  — corrige los datos o las coordenadas de una unidad (solo admin).
router.put("/:clave", requireAuth, requireRole("admin"), requireDb, async (req, res, next) => {
  try {
    const b = req.body || {};
    const lat = Number(b.latitud), lon = Number(b.longitud);
    const denominacion = texto(b.denominacion, 300);
    if (!denominacion) return res.status(400).json({ error: "El nombre es obligatorio." });
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return res.status(400).json({ error: "Las coordenadas no son válidas." });
    const enlace = texto(b.enlace, 500);
    const r = await query(
      `update unidades_medicas set denominacion = $1, region = $2, latitud = $3, longitud = $4, enlace = $5, es_hospital = $6, actualizado_en = now() where clave = $7`,
      [denominacion, texto(b.region, 120), lat, lon, /^https?:\/\//i.test(enlace) ? enlace : "", !!b.esHospital, req.params.clave]);
    if (!r.rowCount) return res.status(404).json({ error: "La unidad ya no existe." });
    registrar(req, "unidades.editar", req.params.clave, denominacion);
    res.json({ ok: true, fueraDeMexico: !enMexico(lat, lon) });
  } catch (e) { next(e); }
});

router.delete("/:clave", requireAuth, requireRole("admin"), requireDb, async (req, res, next) => {
  try {
    const r = await query("delete from unidades_medicas where clave = $1", [req.params.clave]);
    if (!r.rowCount) return res.status(404).json({ error: "La unidad ya no existe." });
    registrar(req, "unidades.eliminar", req.params.clave);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = router;
