import { leerCsv, leerXlsx } from "./importarServicios.js";

/* ---------------------------------------------------------------- lectura de archivos */
const limpio = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
const ALIAS = {
  clave: ["clave", "clues", "id"],
  denominacion: ["denominacion", "nombre", "unidad"],
  region: ["region", "municipio", "delegacion"],
  latitud: ["latitud", "lat"],
  longitud: ["longitud", "lon", "lng", "long"],
  enlace: ["googlemapslink", "enlace", "link", "googlemaps"],
  esHospital: ["eshospital", "hospital"],
};
const ES_HOSPITAL = /HOSPITAL|GENERAL|MATERNO|ESPECIALIDAD/;
const numero = (v) => {
  const n = Number(String(v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
};

/** Convierte una matriz (primera fila = encabezados) en unidades. */
export function matrizAUnidades(matriz) {
  const filas = matriz.filter((f) => f.some((c) => String(c ?? "").trim() !== ""));
  if (filas.length < 2) return { unidades: [], descartadas: 0, error: "El archivo no tiene filas de datos." };
  const cab = filas[0].map(limpio);
  const col = {};
  for (const [campo, alias] of Object.entries(ALIAS)) col[campo] = cab.findIndex((c) => alias.includes(c));
  const faltan = ["clave", "denominacion", "latitud", "longitud"].filter((c) => col[c] < 0);
  if (faltan.length) return { unidades: [], descartadas: 0, error: `Faltan columnas: ${faltan.join(", ")}. Se esperan CLAVE, DENOMINACION, REGION, LATITUD, LONGITUD, Google_Maps_Link y (opcional) Es_Hospital.` };
  const unidades = [];
  let descartadas = 0;
  for (const f of filas.slice(1)) {
    const lat = numero(f[col.latitud]), lon = numero(f[col.longitud]);
    const clave = String(f[col.clave] ?? "").trim(), denominacion = String(f[col.denominacion] ?? "").trim();
    if (!clave || !denominacion || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) { descartadas++; continue; }
    const marca = col.esHospital >= 0 ? limpio(f[col.esHospital]) : "";
    unidades.push({
      clave, denominacion, latitud: lat, longitud: lon,
      region: col.region >= 0 ? String(f[col.region] ?? "").trim() : "",
      enlace: col.enlace >= 0 ? String(f[col.enlace] ?? "").trim() : "",
      esHospital: marca ? ["true", "1", "si", "verdadero", "x"].includes(marca) : ES_HOSPITAL.test(denominacion.toUpperCase()),
    });
  }
  return { unidades, descartadas, error: unidades.length ? "" : "Ninguna fila tiene coordenadas válidas." };
}

export async function leerArchivoUnidades(archivo) {
  if (/\.xlsx$/i.test(archivo.name)) {
    const hojas = await leerXlsx(await archivo.arrayBuffer());
    for (const h of hojas) {
      const r = matrizAUnidades(h.matriz);
      if (!r.error) return r;
    }
    return matrizAUnidades(hojas[0]?.matriz || []);
  }
  if (/\.xls$/i.test(archivo.name)) throw new Error("El formato .xls antiguo no se puede leer: guárdalo como .xlsx o CSV.");
  return matrizAUnidades(leerCsv(await archivo.text()));
}

/* ---------------------------------------------------------------- geografía */
const R = 6371;
const rad = (g) => (g * Math.PI) / 180;
/** Distancia en km en línea recta. */
export function haversine(a, b) {
  const dLat = rad(b.latitud - a.latitud), dLon = rad(b.longitud - a.longitud);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitud)) * Math.cos(rad(b.latitud)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

/** Ordena las paradas con el vecino más cercano partiendo de la primera (sirve como orden razonable de visita). */
export function ordenarCercania(paradas) {
  if (paradas.length < 3) return paradas;
  const resto = paradas.slice(1);
  const orden = [paradas[0]];
  while (resto.length) {
    const ult = orden[orden.length - 1];
    let mejor = 0;
    for (let i = 1; i < resto.length; i++) if (haversine(ult, resto[i]) < haversine(ult, resto[mejor])) mejor = i;
    orden.push(resto.splice(mejor, 1)[0]);
  }
  return orden;
}

export const fmtKm = (km) => `${km >= 100 ? Math.round(km) : km.toFixed(1)} km`;
export function fmtTiempo(seg) {
  const m = Math.round(seg / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min`;
}

/* ---------------------------------------------------------------- ruteo */
/**
 * Ruta por calles con OSRM (servidor público de demostración: uso ligero).
 * Devuelve { coords:[[lat,lon]…], km, seg, tramos:[{km,seg}], estimada:false }.
 * Si el servicio falla, devuelve una ruta en línea recta con distancia estimada (×1.3) y estimada:true.
 */
export async function calcularRuta(paradas, { regresar = false } = {}) {
  const puntos = regresar && paradas.length > 1 ? [...paradas, paradas[0]] : paradas;
  if (puntos.length < 2) return null;
  const rectas = () => {
    const tramos = puntos.slice(1).map((p, i) => { const km = haversine(puntos[i], p) * 1.3; return { km, seg: (km / 40) * 3600 }; });
    return {
      coords: puntos.map((p) => [p.latitud, p.longitud]), km: tramos.reduce((s, t) => s + t.km, 0), seg: tramos.reduce((s, t) => s + t.seg, 0), tramos, estimada: true,
    };
  };
  if (puntos.length > 100) return rectas();
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 12000);
  try {
    const coords = puntos.map((p) => `${p.longitud},${p.latitud}`).join(";");
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson&steps=false`, { signal: ctrl.signal });
    if (!r.ok) return rectas();
    const d = await r.json();
    const ruta = d.routes?.[0];
    if (d.code !== "Ok" || !ruta) return rectas();
    return {
      coords: ruta.geometry.coordinates.map(([lon, lat]) => [lat, lon]),
      km: ruta.distance / 1000, seg: ruta.duration,
      tramos: ruta.legs.map((l) => ({ km: l.distance / 1000, seg: l.duration })), estimada: false,
    };
  } catch {
    return rectas();
  } finally {
    clearTimeout(t);
  }
}

/** Enlace de Google Maps con la ruta (Google admite origen, destino y hasta 9 paradas intermedias). */
export function enlaceGoogleRuta(paradas, { regresar = false } = {}) {
  if (paradas.length < 2) return "";
  const pts = regresar ? [...paradas, paradas[0]] : paradas;
  const f = (p) => `${p.latitud},${p.longitud}`;
  const medio = pts.slice(1, -1).slice(0, 9);
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("origin", f(pts[0]));
  url.searchParams.set("destination", f(pts[pts.length - 1]));
  if (medio.length) url.searchParams.set("waypoints", medio.map(f).join("|"));
  url.searchParams.set("travelmode", "driving");
  return url.toString();
}
