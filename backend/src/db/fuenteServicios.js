// Fuente de datos del "Resumen Global" y del asistente de IA.
// Lee la tabla maestra public.universal_contratos de Supabase y la presenta con las columnas que ya usa el tablero
// (dependencia, estado, empresa, montos, fechas...). Si esa tabla no existe todavía, cae a la tabla antigua "servicios".
// Para ajustar qué columna alimenta cada campo, edita SOLO el SELECT de abajo.
const { query } = require("./supabase");

// Cantidades que cuentan como personal (operarios) según la columna unidad_de_medida.
const ES_PERSONAL = "(unidad_de_medida is null or unidad_de_medida ilike any (array['%elemento%','%operari%','%persona%','%plaza%','%empleado%','%personal%']))";
const IVA = 1.16;

const SQL_UNIVERSAL = `
  select
    id,
    coalesce(nullif(trim(siglas), ''), nullif(trim(dependencia), '')) as dependencia,
    nullif(trim(dependencia), '')                       as dependencia_nombre,
    nullif(trim(entidad_federativa), '')                as estado,
    nullif(trim(empresa_que_opera), '')                 as empresa,
    1::int                                              as unidades,
    case when ${ES_PERSONAL} then coalesce(cantidad_minima, 0) else 0 end as operarios_min,
    case when ${ES_PERSONAL} then coalesce(cantidad_maxima, 0) else 0 end as operarios_max,
    coalesce(monto_minimo, 0)                           as monto_min_sin_iva,
    coalesce(monto_maximo, 0)                           as monto_max_sin_iva,
    round(coalesce(monto_minimo, 0) * ${IVA})           as monto_min_con_iva,
    round(coalesce(monto_maximo, 0) * ${IVA})           as monto_max_con_iva,
    to_char(vigencia_inicio, 'YYYY-MM-DD')              as fecha_inicio,
    to_char(vigencia_fin, 'YYYY-MM-DD')                 as fecha_termino,
    nullif(trim(contrato), '')                          as no_contrato,
    null::text                                          as ejercicio_fiscal,
    nullif(trim(estatus_contrato), '')                  as estatus,
    nullif(trim(gerencia_responsable), '')              as gerencia,
    nullif(trim(tipo_de_procedimiento), '')             as tipo_procedimiento,
    nullif(trim(proveedor_adjudicado), '')              as proveedor
  from public.universal_contratos
  order by 2, 15, id`;

async function obtenerFilas() {
  if (process.env.FUENTE_RESUMEN !== "servicios") {
    try {
      const { rows } = await query(SQL_UNIVERSAL);
      return { filas: rows, origen: "universal_contratos", fuente: "Supabase · tabla universal_contratos" };
    } catch (e) {
      // 42P01: la tabla no existe · 42703: falta una columna · 42501: sin permiso → se usa la tabla anterior.
      if (!["42P01", "42703", "42501"].includes(e.code)) throw e;
      console.warn(`[resumen] universal_contratos no disponible (${e.code}: ${e.message}); se usa "servicios".`);
    }
  }
  const { rows } = await query("select * from servicios order by dependencia, no_contrato");
  return { filas: rows, origen: "servicios", fuente: "Supabase · tabla servicios" };
}

module.exports = { obtenerFilas, SQL_UNIVERSAL };
