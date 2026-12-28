const express = require("express");
const { requireDb } = require("../db/supabase");
const { obtenerFilas } = require("../db/fuenteServicios");
const { requireAuth, requireTab } = require("../middleware/auth");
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

// La importación manual a la tabla antigua `servicios` se retiró: el dashboard solo lee `universal_contratos`
// (ver db/fuenteServicios.js), así que cargar filas aquí no cambiaba nada de lo que se ve.

module.exports = router;
