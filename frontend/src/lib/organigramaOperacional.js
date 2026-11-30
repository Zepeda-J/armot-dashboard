import { PERSONAL_OPERACIONES } from "../data/organigramaOperacional";

const MENORES = new Set(["de", "del", "la", "las", "los", "y", "e", "a", "en"]);
const SIGLAS = new Set(["ti", "cdmx"]);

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

const quitaAcentos = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const esSubdirector = (p) => /^SUBDIRECTOR/.test(quitaAcentos(p.puesto)) || /^SUBDIRECCION/.test(quitaAcentos(p.puesto));
const esCoordinador = (p) => quitaAcentos(p.puesto).includes("COORDINADOR");

// Colores por rama (las gerencias reciben uno distinto cada una).
const COLORES = { dir: "#2563eb", sub: "#0d9488", apoyo: "#64748b", ger: ["#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#0ea5e9"] };

const ACENTOS = { Direccion: "Dirección", Subdireccion: "Subdirección", Gestion: "Gestión", Analisis: "Análisis", Administracion: "Administración", Coordinacion: "Coordinación", Auditoria: "Auditoría", Automatizacion: "Automatización", Conciliacion: "Conciliación", Operacion: "Operación" };
const acentuar = (t) => t.replace(/\b[A-Za-zñ]+\b/g, (w) => ACENTOS[w] || w);

function persona(p, id) {
  return {
    id,
    nombre: titulo(p.nombre),
    puesto: acentuar(titulo(p.puesto)),
    area: acentuar(titulo(p.area)),
    ubicacion: titulo(p.ubicacion.replace(/\s*\/\s*P\.?\s*MATERNIDAD/i, " / P. Maternidad")),
    telefono: p.telefono,
  };
}

/**
 * Convierte la lista plana del Excel en el árbol:
 * Dirección General → Subdirecciones + Equipo de apoyo + Gerencias → (ubicación | categoría) → personas.
 * Los nodos con `grupos` o `personas` se expanden con un clic; los demás abren la ficha de la persona.
 */
export function construirOrganigrama(datos = PERSONAL_OPERACIONES) {
  const por = new Map();
  datos.forEach((d, i) => {
    const clave = d.area;
    if (!por.has(clave)) por.set(clave, []);
    por.get(clave).push({ ...d, _i: i });
  });

  const claveDG = [...por.keys()].find((k) => /^DIRECCION GENERAL/.test(quitaAcentos(k)));
  const dg = por.get(claveDG) || [];
  const director = dg.find((p) => /^DIRECTOR/.test(quitaAcentos(p.puesto))) || dg[0];
  const subs = dg.filter((p) => p !== director && esSubdirector(p));
  const apoyo = dg.filter((p) => p !== director && !esSubdirector(p));

  const hijos = [];
  subs.forEach((p) => hijos.push({ id: `sub-${p._i}`, tipo: "sub", color: COLORES.sub, etiqueta: "Subdirección", persona: persona(p, `p-${p._i}`) }));

  if (apoyo.length) {
    hijos.push({
      id: "apoyo", tipo: "apoyo", color: COLORES.apoyo, etiqueta: "Equipo de apoyo",
      titulo: "Equipo de apoyo operativo", subtitulo: "Dirección General", icono: "🧩",
      total: apoyo.length, personas: apoyo.map((p) => persona(p, `p-${p._i}`)),
    });
  }

  let nGer = 0;
  [...por.entries()].filter(([k]) => k !== claveDG).forEach(([k, lista]) => {
    const gerente = lista.find((p) => /^GERENTE/.test(quitaAcentos(p.puesto)));
    const resto = lista.filter((p) => p !== gerente);
    const color = COLORES.ger[nGer++ % COLORES.ger.length];

    const ubicaciones = [...new Set(resto.map((p) => persona(p, "").ubicacion))];
    let grupos;
    if (ubicaciones.length > 1) {
      grupos = ubicaciones.map((u) => ({
        id: `${k}-${u}`, etiqueta: "Ubicación", titulo: u, icono: "📍",
        personas: resto.filter((p) => persona(p, "").ubicacion === u).map((p) => persona(p, `p-${p._i}`)),
      }));
    } else {
      const coords = resto.filter(esCoordinador);
      const otros = resto.filter((p) => !esCoordinador(p));
      grupos = [
        { id: `${k}-coord`, etiqueta: "Equipo", titulo: "Coordinadores", icono: "🧭", personas: coords.map((p) => persona(p, `p-${p._i}`)) },
        { id: `${k}-adm`, etiqueta: "Equipo", titulo: "Administrativos y auxiliares", icono: "🗂️", personas: otros.map((p) => persona(p, `p-${p._i}`)) },
      ];
    }
    grupos = grupos.filter((g) => g.personas.length).map((g) => ({ ...g, color, total: g.personas.length }));

    hijos.push({
      id: `ger-${k}`, tipo: "ger", color, etiqueta: "Gerencia",
      titulo: acentuar(titulo(k)), persona: gerente ? persona(gerente, `p-${gerente._i}`) : null,
      total: resto.length + (gerente ? 1 : 0), grupos,
    });
  });

  const raiz = {
    id: "dir", tipo: "dir", color: COLORES.dir, etiqueta: "Dirección General",
    titulo: acentuar(titulo(claveDG)), persona: director ? persona(director, `p-${director._i}`) : null, total: datos.length, hijos,
  };

  const todas = datos.map((d, i) => persona(d, `p-${i}`));
  const stats = {
    total: datos.length,
    gerencias: hijos.filter((h) => h.tipo === "ger").length,
    subdirecciones: subs.length,
    coordinadores: datos.filter(esCoordinador).length,
    ubicaciones: new Set(todas.map((p) => p.ubicacion.split(" / ")[0].toLowerCase())).size,
  };
  return { raiz, stats };
}

/** Texto en el que se busca para cada persona. */
export const textoBusqueda = (p) => quitaAcentos([p.nombre, p.puesto, p.ubicacion, p.area].join(" ")).toLowerCase();
export const normalizar = (s) => quitaAcentos(s).toLowerCase().trim();
