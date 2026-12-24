// Unidades con ubicación (clave, denominación, región, latitud/longitud, enlace de Maps) para el mapa y las rutas.
const express = require("express");
const { query, requireDb } = require("../db/supabase");
const { requireAuth, requireRole, requireTab } = require("../middleware/auth");

const router = express.Router();
const MAX_FILAS = 5000;

router.get("/", requireAuth, requireTab("unidades"), requireDb, async (req, res, next) => {
  try {
    const r = await query(
      "select clave, denominacion, region, latitud, longitud, enlace, es_hospital, actualizado_en from unidades_medicas order by region, denominacion", []);
    res.json({
      unidades: r.rows.map((u) => ({
        clave: u.clave, denominacion: u.denominacion, region: u.region, latitud: Number(u.latitud), longitud: Number(u.longitud),
        enlace: u.enlace, esHospital: !!u.es_hospital,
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
      limpias.set(clave, [clave, denominacion, texto(f.region, 120), lat, lon, /^https?:\/\//i.test(enlace) ? enlace : "", !!f.esHospital]);
    }
    if (!limpias.size) return res.status(400).json({ error: "Ninguna fila tiene clave, denominación y coordenadas válidas." });

    if (modo === "reemplazar") await query("delete from unidades_medicas", []);
    // Se inserta por lotes con unnest para no hacer miles de consultas.
    const todas = [...limpias.values()];
    for (let i = 0; i < todas.length; i += 500) {
      const lote = todas.slice(i, i + 500);
      const col = (n) => lote.map((v) => v[n]);
      await query(
        `insert into unidades_medicas (clave, denominacion, region, latitud, longitud, enlace, es_hospital)
         select * from unnest($1::text[], $2::text[], $3::text[], $4::float8[], $5::float8[], $6::text[], $7::boolean[])
         on conflict (clave) do update set denominacion = excluded.denominacion, region = excluded.region, latitud = excluded.latitud,
           longitud = excluded.longitud, enlace = excluded.enlace, es_hospital = excluded.es_hospital, actualizado_en = now()`,
        [col(0), col(1), col(2), col(3), col(4), col(5), col(6)]);
    }
    res.json({ ok: true, guardadas: limpias.size, descartadas, modo });
  } catch (e) { next(e); }
});

module.exports = router;
