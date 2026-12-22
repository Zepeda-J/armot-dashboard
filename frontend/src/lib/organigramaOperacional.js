import { PERSONAL_OPERACIONES } from "../data/organigramaOperacional.js";

/* ------------------------------------------------------------------ formato */
const MENORES = new Set(["de", "del", "la", "las", "los", "y", "e", "a", "en"]);
const SIGLAS = new Set(["ti", "cdmx"]);
const ACENTOS = { Direccion: "Dirección", Subdireccion: "Subdirección", Gestion: "Gestión", Analisis: "Análisis", Administracion: "Administración", Coordinacion: "Coordinación", Auditoria: "Auditoría", Automatizacion: "Automatización", Conciliacion: "Conciliación", Operacion: "Operación" };

/** "ALFONSO ERNESTO ACEVEDO" -> "Alfonso Ernesto Acevedo" (respeta siglas y partículas). */
export function titulo(texto) {
  return String(texto || "")
    .toLowerCase()
    .split(/(\s+|\/)/)
    .map((p, i) => {
      if (!p.trim() || p === "/") return p;
      if (SIGLAS.has(p)) return p.toUpperCase();
      if (i > 0 && MENORES.has(p)) return p;
      return p.charAt(0).toUpperCase() + p.slice(1);
    })
    .join("");
}
const acentuar = (t) => t.replace(/\b[A-Za-zñ]+\b/g, (w) => ACENTOS[w] || w);
const quitaAcentos = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
export const normalizar = (s) => quitaAcentos(s).toLowerCase().trim();

export const iniciales = (n) => (n || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
export const colorDe = (t) => `hsl(${[...String(t)].reduce((a, c) => a + c.charCodeAt(0), 0) % 360} 55% 45%)`;

export function formatoTel(tel) {
  const d = String(tel || "").replace(/\D/g, "");
  return d.length === 10 ? `${d.slice(0, 2)} ${d.slice(2, 6)} ${d.slice(6)}` : d || "";
}
export function waLink(tel) {
  const d = String(tel || "").replace(/\D/g, "");
  return d.length >= 10 ? `https://wa.me/${d.length === 10 ? "52" + d : d}` : null;
}

export const COLORES = [
  { nombre: "Azul", valor: "#2563eb" }, { nombre: "Turquesa", valor: "#0d9488" }, { nombre: "Violeta", valor: "#8b5cf6" },
  { nombre: "Ámbar", valor: "#f59e0b" }, { nombre: "Verde", valor: "#10b981" }, { nombre: "Rojo", valor: "#ef4444" },
  { nombre: "Cielo", valor: "#0ea5e9" }, { nombre: "Gris", valor: "#64748b" },
];
const GER = ["#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#0ea5e9"];

/* ------------------------------------------------------- operaciones de árbol */
let contador = 0;
export const nuevoId = () => `n-${Date.now().toString(36)}${(contador++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
export const esGrupo = (n) => n.kind === "grupo";
export const esHoja = (n) => !n.hijos || n.hijos.length === 0;
/** Los hijos se dibujan como lista compacta si todos son personas sin equipo propio. */
export const hijosEnLista = (n) => !!n.hijos?.length && n.hijos.every((h) => !esGrupo(h) && esHoja(h));
export const nombreNodo = (n) => (esGrupo(n) ? n.titulo : n.nombre);

export function buscar(raiz, id) {
  if (raiz.id === id) return raiz;
  for (const h of raiz.hijos || []) {
    const r = buscar(h, id);
    if (r) return r;
  }
  return null;
}
export function padreDe(raiz, id) {
  for (const h of raiz.hijos || []) {
    if (h.id === id) return raiz;
    const r = padreDe(h, id);
    if (r) return r;
  }
  return null;
}
export function actualizar(raiz, id, fn) {
  if (raiz.id === id) return fn(raiz);
  return { ...raiz, hijos: (raiz.hijos || []).map((h) => actualizar(h, id, fn)) };
}
export function quitar(raiz, id) {
  return { ...raiz, hijos: (raiz.hijos || []).filter((h) => h.id !== id).map((h) => quitar(h, id)) };
}
export function agregarHijo(raiz, padreId, nodo) {
  return actualizar(raiz, padreId, (p) => ({ ...p, hijos: [...(p.hijos || []), nodo] }));
}
export function idsDe(nodo) {
  return [nodo.id, ...(nodo.hijos || []).flatMap(idsDe)];
}
export function mover(raiz, id, nuevoPadreId) {
  const nodo = buscar(raiz, id);
  if (!nodo || id === raiz.id || idsDe(nodo).includes(nuevoPadreId)) return raiz;
  return agregarHijo(quitar(raiz, id), nuevoPadreId, nodo);
}
/** Cuántas personas hay debajo de un nodo (sin contarlo a él). */
export function contarPersonas(n) {
  return (n.hijos || []).reduce((s, h) => s + (esGrupo(h) ? 0 : 1) + contarPersonas(h), 0);
}
/** Lista plana de posibles "reporta a" (todo el árbol menos el nodo y su rama). */
export function opcionesPadre(raiz, excluirId) {
  const fuera = new Set(excluirId ? idsDe(buscar(raiz, excluirId) || { id: excluirId }) : []);
  const out = [];
  (function rec(n, prof) {
    if (fuera.has(n.id)) return;
    out.push({ id: n.id, etiqueta: `${"— ".repeat(prof)}${esGrupo(n) ? "📁 " + n.titulo : n.nombre}${!esGrupo(n) && n.titulo ? ` (${n.titulo})` : ""}` });
    (n.hijos || []).forEach((h) => rec(h, prof + 1));
  })(raiz, 0);
  return out;
}

export function estadisticas(raiz) {
  const personas = [];
  (function rec(n) {
    if (!esGrupo(n)) personas.push(n);
    (n.hijos || []).forEach(rec);
  })(raiz);
  const ub = new Set(personas.map((p) => (p.ubicacion || "").split(" / ")[0].trim().toLowerCase()).filter(Boolean));
  return {
    total: personas.length,
    gerencias: personas.filter((p) => /^gerencia/i.test(p.titulo || "")).length,
    subdirecciones: personas.filter((p) => /^subdirec/i.test(quitaAcentos(p.puesto).toLowerCase())).length,
    coordinadores: personas.filter((p) => quitaAcentos(p.puesto).includes("COORDINADOR")).length,
    ubicaciones: ub.size,
  };
}

/* ------------------------------------------------------- niveles por encima de la raíz */
const RAMAS_SUPERIORES = ["#0ea5e9", "#f59e0b", "#10b981", "#8b5cf6", "#ef4444", "#64748b"];

/** Agrega un nivel por encima de la raíz actual: la raíz pasa a ser una rama del nodo nuevo.
 *  `ramas` crea, al mismo nivel que la raíz anterior, un responsable "Por asignar" por cada nombre de área. */
export function agregarNivelSuperior(raiz, datos, ramas = []) {
  const hermanas = ramas.map((area, i) => ({
    id: nuevoId(), kind: "persona", nombre: "Por asignar", puesto: "Responsable", titulo: area, etiqueta: "Dirección", area,
    ubicacion: "", telefono: "", foto: "", color: RAMAS_SUPERIORES[i % RAMAS_SUPERIORES.length], hijos: [],
  }));
  return {
    id: nuevoId(), kind: "persona", nombre: datos.nombre, puesto: datos.puesto || "", titulo: datos.titulo || "",
    etiqueta: datos.etiqueta || "Nivel superior", area: datos.titulo || "", ubicacion: "", telefono: "", foto: "", color: "",
    hijos: [raiz, ...hermanas],
  };
}

/** Quita el nivel más alto cuando solo tiene una rama: esa rama pasa a ser la raíz. */
export function quitarNivelSuperior(raiz) {
  return raiz.hijos.length === 1 ? raiz.hijos[0] : raiz;
}

/* ------------------------------------------------------------------ búsqueda */
const textoNodo = (n) => normalizar(esGrupo(n) ? n.titulo : [n.nombre, n.puesto, n.ubicacion, n.titulo, n.area].join(" "));
/** { golpes: ids que coinciden, abrir: ids a desplegar para verlos } */
export function buscarCoincidencias(raiz, q) {
  const golpes = new Set();
  const abrir = new Set();
  if (!q) return { golpes, abrir };
  (function rec(n, ancestros) {
    if (textoNodo(n).includes(q)) {
      golpes.add(n.id);
      ancestros.forEach((a) => abrir.add(a));
    }
    (n.hijos || []).forEach((h) => rec(h, [...ancestros, n.id]));
  })(raiz, []);
  return { golpes, abrir };
}

/* -------------------------------------------------------------- árbol inicial */
// Quién forma el equipo de cada subdirector (se busca por apellido/nombre dentro de la Dirección General).
const EQUIPOS = [
  { responsable: "IBARRA", equipo: ["VIRIDIANA"], gerencias: true },
  { responsable: "AYALA ROMO", equipo: ["NICTE", "OMAR", "JENNY"] },
  { responsable: "SOSA RUIZ", equipo: ["REBOLLEDO", "ABIGAIL", "BERNARDINO"] },
  { responsable: "TOVAR", equipo: ["OSCAR RIVAS", "MANUEL ANTONIO", "GABRIEL"] },
];
const APOYO = ["JORGE ALEJANDRO"];

function nodoPersona(p, extra = {}) {
  return {
    id: `p-${p._i}`, kind: "persona", nombre: titulo(p.nombre), puesto: acentuar(titulo(p.puesto)), area: acentuar(titulo(p.area)),
    ubicacion: titulo(p.ubicacion.replace(/\s*\/\s*P\.?\s*MATERNIDAD/i, " / P. Maternidad")), telefono: p.telefono,
    foto: "", etiqueta: "", titulo: "", color: "", hijos: [], ...extra,
  };
}

/** Convierte la lista plana del Excel en el árbol editable inicial. */
export function construirOrganigramaInicial(datos = PERSONAL_OPERACIONES) {
  const por = new Map();
  datos.forEach((d, i) => {
    if (!por.has(d.area)) por.set(d.area, []);
    por.get(d.area).push({ ...d, _i: i });
  });
  const claveDG = [...por.keys()].find((k) => /^DIRECCION GENERAL/.test(quitaAcentos(k)));
  const dg = por.get(claveDG) || [];
  const director = dg.find((p) => /^DIRECTOR/.test(quitaAcentos(p.puesto))) || dg[0];
  const resto = dg.filter((p) => p !== director);
  const usados = new Set();
  const tomar = (clave) => {
    const p = resto.find((x) => !usados.has(x) && quitaAcentos(x.nombre).includes(clave));
    if (p) usados.add(p);
    return p;
  };

  // Gerencias (todas cuelgan del primer subdirector, según la estructura pedida).
  let nGer = 0;
  const gerencias = [...por.entries()].filter(([k]) => k !== claveDG).map(([k, lista]) => {
    const gerente = lista.find((p) => /^GERENTE/.test(quitaAcentos(p.puesto)));
    const equipo = lista.filter((p) => p !== gerente);
    const color = GER[nGer++ % GER.length];
    const ubic = [...new Set(equipo.map((p) => nodoPersona(p).ubicacion))];
    const grupo = (id, tit, icono, miembros) => ({ id, kind: "grupo", titulo: tit, icono, etiqueta: "", color, hijos: miembros.map((p) => nodoPersona(p)) });
    let grupos;
    if (ubic.length > 1) {
      grupos = ubic.map((u) => grupo(`g-${k}-${u}`, u, "📍", equipo.filter((p) => nodoPersona(p).ubicacion === u)));
    } else {
      grupos = [
        grupo(`g-${k}-coord`, "Coordinadores", "🧭", equipo.filter((p) => quitaAcentos(p.puesto).includes("COORDINADOR"))),
        grupo(`g-${k}-adm`, "Administrativos y auxiliares", "🗂️", equipo.filter((p) => !quitaAcentos(p.puesto).includes("COORDINADOR"))),
      ].filter((g) => g.hijos.length);
    }
    const base = gerente ? nodoPersona(gerente) : { id: `ger-${k}`, kind: "persona", nombre: "Por asignar", puesto: "Gerente", area: titulo(k), ubicacion: "", telefono: "", foto: "", hijos: [] };
    return { ...base, etiqueta: "Gerencia", titulo: acentuar(titulo(k)), color, hijos: grupos };
  });

  const hijos = [];
  EQUIPOS.forEach((cfg) => {
    const resp = tomar(cfg.responsable);
    if (!resp) return;
    const miembros = cfg.equipo.map(tomar).filter(Boolean).map((p) => nodoPersona(p));
    hijos.push(nodoPersona(resp, { etiqueta: "Subdirección", color: "#0d9488", hijos: [...miembros, ...(cfg.gerencias ? gerencias : [])] }));
  });

  const apoyo = [...APOYO.map(tomar).filter(Boolean), ...resto.filter((p) => !usados.has(p))];
  hijos.push({ id: "g-apoyo", kind: "grupo", titulo: "Equipo de apoyo operativo", icono: "🧩", etiqueta: "Equipo de apoyo", color: "#64748b", hijos: apoyo.map((p) => nodoPersona(p)) });

  return nodoPersona(director, { id: "dir", etiqueta: "Dirección General", titulo: acentuar(titulo(claveDG)), color: "#2563eb", hijos });
}

/** Garantiza que un documento guardado tenga la forma esperada (hijos siempre es arreglo). */
export function normalizarDoc(raiz) {
  const rec = (n) => ({ ...n, hijos: Array.isArray(n.hijos) ? n.hijos.map(rec) : [] });
  return raiz && typeof raiz === "object" && Array.isArray(raiz.hijos) ? rec(raiz) : null;
}
