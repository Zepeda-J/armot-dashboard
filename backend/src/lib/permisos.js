// Permisos por pestaña y por campo.
// Niveles: "ninguno" (no ve la pestaña) < "lectura" < "editar".
// Cada rol trae una plantilla; el administrador puede ajustar un usuario concreto (se guarda solo lo que cambia).
const NIVELES = ["ninguno", "lectura", "editar"];
const rango = (n) => Math.max(0, NIVELES.indexOf(n));
const minimo = (a, b) => (rango(a) <= rango(b) ? a : b);

const f = (n, etiqueta) => ({ n, etiqueta: etiqueta || n });

const CAMPOS_CONTRATO = [
  f("dependencia", "Dependencia"), f("dependencia_nombre", "Nombre de dependencia"), f("estado", "Estado"), f("empresa", "Empresa"),
  f("gerencia", "Gerencia"), f("tipo_procedimiento", "Tipo de procedimiento"), f("proveedor", "Proveedor"), f("no_contrato", "No. de contrato"),
  f("unidades", "Unidades"), f("operarios_min", "Operarios mín."), f("operarios_max", "Operarios máx."),
  f("monto_min_sin_iva", "Monto mín. s/IVA"), f("monto_max_sin_iva", "Monto máx. s/IVA"),
  f("monto_min_con_iva", "Monto mín. c/IVA"), f("monto_max_con_iva", "Monto máx. c/IVA"),
  f("fecha_inicio", "Fecha de inicio"), f("fecha_termino", "Fecha de término"), f("estatus", "Estatus"),
];

const CAMPOS_PERSONAL = [
  f("nombre", "Nombre"), f("puesto", "Puesto"), f("departamento", "Departamento"), f("estado", "Estado"),
  f("email", "Correo"), f("telefono", "Teléfono"), f("nivel_acceso", "Nivel de acceso"), f("foto", "Foto"),
];

// Los campos de facturación y acuerdos se toman de tableros.js al registrarse (ver registrarTableros).
const CATALOGO = {
  resumen: { etiqueta: "Resumen Global", campos: CAMPOS_CONTRATO, soloLectura: true },
  contratos: { etiqueta: "Contratos", campos: CAMPOS_CONTRATO, soloLectura: true },
  coordinadores: { etiqueta: "Coordinadores", campos: CAMPOS_PERSONAL, acciones: ["crear", "eliminar"] },
  administracion: { etiqueta: "Administración", campos: CAMPOS_PERSONAL, acciones: ["crear", "eliminar"] },
  facturacion: { etiqueta: "Seguimiento de facturación", campos: [], acciones: ["crear", "eliminar"] },
  acuerdos: { etiqueta: "Acuerdos", campos: [], acciones: ["crear", "eliminar"] },
  organigrama: { etiqueta: "Organigrama Operacional", campos: [] },
  unidades: { etiqueta: "Mapa de unidades y rutas", campos: [], soloLectura: true },
};

function registrarTableros(TABLEROS) {
  for (const clave of Object.keys(TABLEROS)) {
    if (CATALOGO[clave]) CATALOGO[clave].campos = TABLEROS[clave].campos.map((c) => f(c.n, c.n));
  }
}

const ids = () => Object.keys(CATALOGO);

function plantilla(rol) {
  const tabs = {};
  const acciones = {};
  for (const id of ids()) {
    const c = CATALOGO[id];
    let nivel = "ninguno";
    if (rol === "admin" || rol === "usuario") nivel = c.soloLectura ? "lectura" : "editar";
    else if (rol === "personal" && ["coordinadores", "administracion", "organigrama"].includes(id)) nivel = "lectura";
    tabs[id] = nivel;
    acciones[id] = { crear: nivel === "editar", eliminar: nivel === "editar" };
  }
  return { tabs, acciones, campos: {} };
}

// Valida y limpia lo que manda el panel de administración (descarta cualquier clave desconocida).
function limpiarOverrides(entrada) {
  const salida = { tabs: {}, campos: {}, acciones: {} };
  const e = entrada && typeof entrada === "object" ? entrada : {};
  for (const id of ids()) {
    const c = CATALOGO[id];
    const tope = c.soloLectura ? "lectura" : "editar";
    const nivel = e.tabs?.[id];
    if (NIVELES.includes(nivel)) salida.tabs[id] = minimo(nivel, tope);
    const campos = e.campos?.[id];
    if (campos && typeof campos === "object") {
      for (const campo of c.campos) {
        const v = campos[campo.n];
        if (NIVELES.includes(v)) {
          salida.campos[id] = salida.campos[id] || {};
          salida.campos[id][campo.n] = minimo(v, tope);
        }
      }
    }
    const acc = e.acciones?.[id];
    if (acc && typeof acc === "object" && c.acciones) {
      for (const a of c.acciones) {
        if (typeof acc[a] === "boolean") {
          salida.acciones[id] = salida.acciones[id] || {};
          salida.acciones[id][a] = acc[a];
        }
      }
    }
  }
  return salida;
}

// Resultado final que usan el backend y el frontend:
//   efectivo[id] = { nivel, campos: { campo: nivel }, crear, eliminar }
function calcular(rol, overrides) {
  const base = plantilla(rol);
  const o = rol === "admin" ? {} : limpiarOverrides(overrides);
  const efectivo = {};
  for (const id of ids()) {
    const c = CATALOGO[id];
    const nivel = o.tabs?.[id] ?? base.tabs[id];
    const campos = {};
    for (const campo of c.campos) campos[campo.n] = minimo(o.campos?.[id]?.[campo.n] ?? nivel, nivel);
    const puedeEditar = nivel === "editar";
    efectivo[id] = {
      nivel,
      campos,
      crear: puedeEditar && (o.acciones?.[id]?.crear ?? base.acciones[id].crear),
      eliminar: puedeEditar && (o.acciones?.[id]?.eliminar ?? base.acciones[id].eliminar),
    };
  }
  return efectivo;
}

const puede = (efectivo, tab, nivel = "lectura") => rango(efectivo?.[tab]?.nivel) >= rango(nivel);
const campoVisible = (efectivo, tab, campo) => rango(efectivo?.[tab]?.campos?.[campo]) >= 1;
const campoEditable = (efectivo, tab, campo) => rango(efectivo?.[tab]?.campos?.[campo]) >= 2;

module.exports = { NIVELES, CATALOGO, registrarTableros, plantilla, limpiarOverrides, calcular, puede, campoVisible, campoEditable, ids };
