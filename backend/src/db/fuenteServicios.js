// Fuente de datos del "Resumen Global" y del asistente de IA.
// Lee la tabla maestra public.universal_contratos de Supabase y la presenta con las columnas que ya usa el tablero
// (dependencia, estado, empresa, montos, fechas...). Es la ÚNICA fuente: no hay respaldo en la tabla antigua "servicios".
// Cada campo del tablero se alimenta de la PRIMERA columna que exista de su lista (CAMPOS). Si ninguna existe, el campo
// queda vacío en lugar de romper toda la consulta. Para mapear otra columna, agrégala a la lista del campo.
const { query } = require("./supabase");

const IVA = 1.16;
// Cantidades que cuentan como personal (operarios) según la columna unidad_de_medida.
const PATRONES_PERSONAL = "array['%elemento%','%operari%','%persona%','%plaza%','%empleado%','%personal%']";

// campo del tablero → columnas posibles de universal_contratos, en orden de preferencia.
const CAMPOS = {
  siglas: ["siglas"],
  dependencia: ["dependencia"],
  estado: ["entidad_federativa"],
  empresa: ["empresa_que_opera"],
  unidad_medida: ["unidad_de_medida"],
  cant_min: ["cantidad_requerida_minima", "cantidad_minima"],
  cant_max: ["cantidad_requerida_maxima", "cantidad_maxima"],
  monto_min: ["monto_minimo"],
  monto_max: ["monto_maximo"],
  inicio: ["vigencia_inicio"],
  fin: ["vigencia_fin"],
  contrato: ["contrato"],
  estatus: ["estatus_contrato"],
  gerencia: ["gerencia_responsable"],
  procedimiento: ["tipo_de_procedimiento"],
  proveedor: ["proveedor_adjudicado"],
};

let cacheColumnas = { en: 0, set: null };

async function columnasDisponibles() {
  if (cacheColumnas.set && Date.now() - cacheColumnas.en < 5 * 60 * 1000) return cacheColumnas.set;
  const { rows } = await query(
    "select column_name from information_schema.columns where table_schema = 'public' and table_name = 'universal_contratos'"
  );
  cacheColumnas = { en: Date.now(), set: new Set(rows.map((r) => r.column_name)) };
  return cacheColumnas.set;
}

function construirSql(existentes) {
  const faltan = [];
  const col = (campo) => {
    const c = CAMPOS[campo].find((n) => existentes.has(n));
    if (!c) faltan.push(CAMPOS[campo][0]);
    return c ? `"${c}"` : null;
  };
  const texto = (campo) => { const c = col(campo); return c ? `nullif(trim(${c}::text), '')` : "null::text"; };
  const num = (campo) => { const c = col(campo); return c ? `coalesce(${c}, 0)` : "0"; };
  const fecha = (campo) => { const c = col(campo); return c ? `to_char(${c}, 'YYYY-MM-DD')` : "null::text"; };

  const um = col("unidad_medida");
  const esPersonal = um ? `(${um} is null or ${um} ilike any (${PATRONES_PERSONAL}))` : "true";
  const sql = `
  select
    id,
    coalesce(${texto("siglas")}, ${texto("dependencia")})              as dependencia,
    ${texto("dependencia")}                                           as dependencia_nombre,
    ${texto("estado")}                                                as estado,
    ${texto("empresa")}                                               as empresa,
    1::int                                                            as unidades,
    case when ${esPersonal} then ${num("cant_min")} else 0 end        as operarios_min,
    case when ${esPersonal} then ${num("cant_max")} else 0 end        as operarios_max,
    ${num("monto_min")}                                               as monto_min_sin_iva,
    ${num("monto_max")}                                               as monto_max_sin_iva,
    round(${num("monto_min")} * ${IVA})                               as monto_min_con_iva,
    round(${num("monto_max")} * ${IVA})                               as monto_max_con_iva,
    ${fecha("inicio")}                                                as fecha_inicio,
    ${fecha("fin")}                                                   as fecha_termino,
    ${texto("contrato")}                                              as no_contrato,
    null::text                                                        as ejercicio_fiscal,
    ${texto("estatus")}                                               as estatus,
    ${texto("gerencia")}                                              as gerencia,
    ${texto("procedimiento")}                                         as tipo_procedimiento,
    ${texto("proveedor")}                                             as proveedor
  from public.universal_contratos
  order by 2, 15, id`;
  return { sql, faltan };
}

const MENSAJES = {
  "42P01": "La tabla public.universal_contratos no existe o no es visible para el usuario de la conexión (revisa DATABASE_URL).",
  "42501": "El usuario de la conexión no tiene permiso de lectura sobre public.universal_contratos (grant select ...).",
  "42703": "Falta una columna indispensable en public.universal_contratos.",
};

// Siempre lee universal_contratos: ya no se usa la tabla "servicios". Si no se puede leer, se informa el motivo.
async function obtenerFilas() {
  try {
    const existentes = await columnasDisponibles();
    if (existentes.size === 0) { const e = new Error(MENSAJES["42P01"]); e.status = 503; throw e; }
    if (!existentes.has("id")) { const e = new Error("public.universal_contratos debe tener la columna id."); e.status = 503; throw e; }
    const { sql, faltan } = construirSql(existentes);
    if (faltan.length) console.warn(`[resumen] columnas no encontradas en universal_contratos (el campo queda vacío): ${faltan.join(", ")}`);
    const { rows } = await query(sql);
    return {
      filas: rows, origen: "universal_contratos", fuente: "Supabase · tabla universal_contratos",
      ...(faltan.length ? { aviso: `Faltan columnas en universal_contratos: ${faltan.join(", ")}. Esos campos aparecen vacíos.` } : {}),
    };
  } catch (e) {
    cacheColumnas = { en: 0, set: null };
    if (MENSAJES[e.code]) {
      console.error(`[resumen] ${e.code}: ${e.message}`);
      const err = new Error(`${MENSAJES[e.code]} (${e.code}: ${e.message})`);
      err.status = 503;
      throw err;
    }
    throw e;
  }
}

module.exports = { obtenerFilas, construirSql, CAMPOS };
