// Bitácora de cambios sensibles (usuarios, permisos, contraseñas, unidades…). Nunca guarda contraseñas ni tokens.
const { query, configurado } = require("../db/supabase");

// No espera ni propaga errores: la bitácora no debe tumbar la operación principal.
function registrar(req, accion, objeto, detalle) {
  if (!configurado()) return;
  const quien = req?.usuario?.usuario || null;
  query("insert into bitacora (usuario, accion, objeto, detalle, ip) values ($1,$2,$3,$4,$5)",
    [quien, accion, objeto == null ? null : String(objeto).slice(0, 200), detalle ? String(detalle).slice(0, 500) : null, req?.ip || null])
    .catch((e) => console.error("[bitacora]", e.message));
}

module.exports = { registrar };
