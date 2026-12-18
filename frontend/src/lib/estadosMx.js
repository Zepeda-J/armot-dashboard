// Los 32 estados: nombre oficial (como en el catálogo estados-municipios) y alias comunes.
// Los contornos están en lib/estadosGeo.js.
export const ESTADOS = [
  { id: "AGS", nombre: "Aguascalientes" },
  { id: "BC", nombre: "Baja California" },
  { id: "BCS", nombre: "Baja California Sur" },
  { id: "CAM", nombre: "Campeche" },
  { id: "COA", nombre: "Coahuila de Zaragoza", alias: ["Coahuila"] },
  { id: "COL", nombre: "Colima" },
  { id: "CHP", nombre: "Chiapas" },
  { id: "CHH", nombre: "Chihuahua" },
  { id: "CMX", nombre: "Ciudad de México", alias: ["CDMX", "Distrito Federal", "D.F.", "DF"] },
  { id: "DUR", nombre: "Durango" },
  { id: "GTO", nombre: "Guanajuato" },
  { id: "GRO", nombre: "Guerrero" },
  { id: "HGO", nombre: "Hidalgo" },
  { id: "JAL", nombre: "Jalisco" },
  { id: "MEX", nombre: "México", alias: ["Estado de México", "Edo. de México", "Edo. México", "Edomex"] },
  { id: "MIC", nombre: "Michoacán de Ocampo", alias: ["Michoacán"] },
  { id: "MOR", nombre: "Morelos" },
  { id: "NAY", nombre: "Nayarit" },
  { id: "NL", nombre: "Nuevo León" },
  { id: "OAX", nombre: "Oaxaca" },
  { id: "PUE", nombre: "Puebla" },
  { id: "QRO", nombre: "Querétaro" },
  { id: "ROO", nombre: "Quintana Roo" },
  { id: "SLP", nombre: "San Luis Potosí" },
  { id: "SIN", nombre: "Sinaloa" },
  { id: "SON", nombre: "Sonora" },
  { id: "TAB", nombre: "Tabasco" },
  { id: "TAM", nombre: "Tamaulipas" },
  { id: "TLA", nombre: "Tlaxcala" },
  { id: "VER", nombre: "Veracruz de Ignacio de la Llave", alias: ["Veracruz"] },
  { id: "YUC", nombre: "Yucatán" },
  { id: "ZAC", nombre: "Zacatecas" },
];

const limpia = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const INDICE = new Map();
ESTADOS.forEach((e) => [e.nombre, e.id, ...(e.alias || [])].forEach((n) => INDICE.set(limpia(n), e.id)));

/** Devuelve el id del estado (p. ej. "JAL") para cualquier forma común de escribirlo, o null. */
export const idEstado = (nombre) => INDICE.get(limpia(nombre)) ?? null;
export const ESTADO_POR_ID = Object.fromEntries(ESTADOS.map((e) => [e.id, e]));

