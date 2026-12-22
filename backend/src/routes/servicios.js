const express = require("express");
const { getPool, requireDb } = require("../db/supabase");
const { obtenerFilas } = require("../db/fuenteServicios");
const { requireAuth, requireRole, requireTab } = require("../middleware/auth");
const P = require("../lib/permisos");

const router = express.Router();

// GET /api/servicios — todas las filas del reporte (tabla universal_contratos de Supabase; ver db/fuenteServicios.js).
// Los filtros, KPIs y gráficas se calculan en el frontend para que respondan
// en tiempo real al mover cualquier control (igual que el tablero de Streamlit).
router.get("/", requireAuth, requireTab(["resumen", "contratos"]), requireDb, async (req, res, next) => {
  try {
    const { filas, origen, fuente, aviso } = await obtenerFilas();
    // Columnas ocultas: se quitan las que el usuario no puede ver en ninguna de las dos pestañas que usan estos datos.
    const permisos = req.usuario.permisos;
    const ocultas = P.CATALOGO.resumen.campos.map((c) => c.n).filter((n) =>
      !["resumen", "contratos"].some((t) => P.puede(permisos, t) && P.campoVisible(permisos, t, n)));
    const salida = ocultas.length ? filas.map((f) => { const g = { ...f }; for (const n of ocultas) delete g[n]; return g; }) : filas;
    res.json({ filas: salida, origen, fuente, aviso, actualizado: new Date().toISOString() });
  } catch (e) { next(e); }
});

const TEXTO = ["dependencia", "estado", "empresa", "fecha_inicio", "fecha_termino", "no_contrato", "ejercicio_fiscal", "estatus"];
const NUMERO = ["unidades", "operarios_min", "operarios_max", "monto_min_sin_iva", "monto_max_sin_iva", "monto_min_con_iva", "monto_max_con_iva"];
const COLUMNAS = [...TEXTO, ...NUMERO];
const MAX_FILAS = 20000;

function limpiar(f) {
  const r = {};
  for (const c of TEXTO) r[c] = String(f?.[c] ?? "").trim().slice(0, 200);
  for (const c of NUMERO) {
    const n = Number(f?.[c]);
    r[c] = Number.isFinite(n) ? n : 0;
  }
  return r;
}

// POST /api/servicios/importar  { filas: [...], modo: "reemplazar" | "agregar" }
// Solo admin. Reemplazar borra y vuelve a cargar todo dentro de una transacción (si algo falla no se pierde nada).
router.post("/importar", requireAuth, requireRole("admin"), requireDb, async (req, res, next) => {
  const { filas, modo } = req.body || {};
  if (!Array.isArray(filas) || !filas.length) return res.status(400).json({ error: "No se recibieron filas para importar." });
  if (filas.length > MAX_FILAS) return res.status(413).json({ error: `Máximo ${MAX_FILAS} filas por carga.` });
  const datos = filas.map(limpiar).filter((f) => f.dependencia);
  if (!datos.length) return res.status(400).json({ error: "Ninguna fila tiene dependencia." });

  const client = await getPool().connect();
  try {
    await client.query("begin");
    if (modo === "reemplazar") await client.query("delete from servicios");
    for (let i = 0; i < datos.length; i += 500) {
      const lote = datos.slice(i, i + 500);
      const valores = [];
      const marcas = lote.map((f, j) => {
        COLUMNAS.forEach((c) => valores.push(f[c]));
        return `(${COLUMNAS.map((_, k) => `$${j * COLUMNAS.length + k + 1}`).join(",")})`;
      });
      await client.query(`insert into servicios (${COLUMNAS.join(",")}) values ${marcas.join(",")}`, valores);
    }
    await client.query("commit");
    res.json({ ok: true, insertadas: datos.length, modo: modo === "reemplazar" ? "reemplazar" : "agregar" });
  } catch (e) {
    await client.query("rollback").catch(() => {});
    next(e);
  } finally {
    client.release();
  }
});

module.exports = router;
