import { haversine, optimizarOrden, ordenarCercania } from "./unidades";

/**
 * Reparto de unidades entre 1..N personas (equipos).
 * Sin servicios externos: las distancias son en línea recta × FACTOR_CALLE y el tiempo de manejo
 * se estima con una velocidad media. Es una PROPUESTA para planear, no una ruta exacta.
 */
export const COLORES_EQUIPO = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#9333ea", "#0891b2", "#db2777", "#65a30d", "#4f46e5", "#ea580c"];
const FACTOR_CALLE = 1.3;

const centroide = (l) => ({ latitud: l.reduce((s, u) => s + u.latitud, 0) / l.length, longitud: l.reduce((s, u) => s + u.longitud, 0) / l.length });

function kmCamino(orden) {
  let t = 0;
  for (let i = 1; i < orden.length; i++) t += haversine(orden[i - 1], orden[i]);
  return t * FACTOR_CALLE;
}

/** Orden de visita de un equipo: empieza en el punto más alejado del centro y barre hacia el otro extremo. */
function ordenEquipo(lista) {
  if (lista.length < 3) return lista;
  const c = centroide(lista);
  const ini = lista.reduce((m, u) => (haversine(c, u) > haversine(c, m) ? u : m), lista[0]);
  return optimizarOrden([ini, ...lista.filter((u) => u !== ini)]);
}

function agrupar(unidades, k) {
  if (k <= 1) return [unidades.slice()];
  // Semillas: la más alejada del centro y luego la más lejana a las ya elegidas (determinista).
  const c = centroide(unidades);
  const semillas = [unidades.reduce((m, u) => (haversine(c, u) > haversine(c, m) ? u : m), unidades[0])];
  while (semillas.length < k) {
    let mejor = null, d = -1;
    for (const u of unidades) {
      const m = Math.min(...semillas.map((s) => haversine(s, u)));
      if (m > d) { d = m; mejor = u; }
    }
    semillas.push(mejor);
  }
  let centros = semillas.map((s) => ({ latitud: s.latitud, longitud: s.longitud }));
  let grupos = [];
  for (let it = 0; it < 30; it++) {
    grupos = centros.map(() => []);
    for (const u of unidades) {
      let b = 0;
      for (let i = 1; i < centros.length; i++) if (haversine(centros[i], u) < haversine(centros[b], u)) b = i;
      grupos[b].push(u);
    }
    const nuevos = grupos.map((g, i) => (g.length ? centroide(g) : centros[i]));
    const mov = nuevos.reduce((s, n, i) => s + haversine(n, centros[i]), 0);
    centros = nuevos;
    if (mov < 0.01) break;
  }
  return grupos.filter((g) => g.length);
}

/** Carga estimada (minutos) de un grupo: atención + manejo. */
function carga(g, minParada, velocidad) {
  if (!g.length) return 0;
  const orden = g.length < 3 ? g : ordenarCercania([g.reduce((m, u) => (u.latitud < m.latitud ? u : m), g[0]), ...g.filter((u, i, a) => u !== a.reduce((m, x) => (x.latitud < m.latitud ? x : m), a[0]))]);
  return g.length * minParada + (kmCamino(orden) / velocidad) * 60;
}

/** Pasa unidades de fronteras del equipo más cargado a vecinos mientras baje la jornada más larga. */
function equilibrar(grupos, minParada, velocidad) {
  let g = grupos.map((x) => x.slice());
  for (let it = 0; it < 120 && g.length > 1; it++) {
    const cargas = g.map((x) => carga(x, minParada, velocidad));
    const max = Math.max(...cargas);
    const H = cargas.indexOf(max);
    if (g[H].length < 2) break;
    const cH = centroide(g[H]);
    let mejor = null;
    for (let L = 0; L < g.length; L++) {
      if (L === H) continue;
      const cL = centroide(g[L]);
      // unidad de H más cercana al centro de L
      const u = g[H].reduce((m, x) => (haversine(cL, x) < haversine(cL, m) ? x : m), g[H][0]);
      const nuevaH = g[H].filter((x) => x !== u), nuevaL = [...g[L], u];
      const nuevoMax = Math.max(carga(nuevaH, minParada, velocidad), carga(nuevaL, minParada, velocidad));
      const d = haversine(cH, cL);
      if (nuevoMax < max - 1e-6 && (!mejor || nuevoMax < mejor.nuevoMax || (nuevoMax === mejor.nuevoMax && d < mejor.d))) mejor = { L, u, nuevoMax, d };
    }
    if (!mejor) break;
    g[H] = g[H].filter((x) => x !== mejor.u);
    g[mejor.L] = [...g[mejor.L], mejor.u];
  }
  return g;
}

/**
 * Propuesta para `k` personas. Devuelve equipos con su orden de visita y sus tiempos estimados.
 * @param {object} o { minParada (min por unidad), jornadaH (horas útiles por día), velocidad (km/h) }
 */
export function planParaPersonas(unidades, k, { minParada = 30, jornadaH = 8, velocidad = 35 } = {}) {
  const jornadaMin = Math.max(30, jornadaH * 60);
  const grupos = equilibrar(agrupar(unidades, Math.min(k, unidades.length)), minParada, velocidad);
  const equipos = grupos
    .map((g) => {
      const orden = ordenEquipo(g);
      const km = kmCamino(orden);
      const manejoMin = (km / velocidad) * 60, atencionMin = orden.length * minParada;
      const totalMin = manejoMin + atencionMin;
      return { orden, unidades: orden.length, km, manejoMin, atencionMin, totalMin, dias: Math.max(1, Math.ceil(totalMin / jornadaMin)) };
    })
    .sort((a, b) => b.totalMin - a.totalMin)
    .map((e, i) => ({ ...e, id: i + 1, color: COLORES_EQUIPO[i % COLORES_EQUIPO.length] }));
  const dias = Math.max(...equipos.map((e) => e.dias));
  return {
    personas: equipos.length,
    equipos,
    dias,
    jornadaMaxMin: Math.max(...equipos.map((e) => e.totalMin)),
    kmTotal: equipos.reduce((s, e) => s + e.km, 0),
    horasPersonaTotal: equipos.reduce((s, e) => s + e.totalMin, 0) / 60,
  };
}

/** Compara 1..maxPersonas y sugiere el menor número que termina dentro de los días disponibles. */
export function compararPlanes(unidades, maxPersonas, opc) {
  const planes = [];
  const tope = Math.max(1, Math.min(maxPersonas, unidades.length, 12));
  for (let k = 1; k <= tope; k++) planes.push(planParaPersonas(unidades, k, opc));
  const diasMeta = opc.dias || 1;
  const sugerido = planes.find((p) => p.dias <= diasMeta) || null;
  return { planes, sugerido: sugerido?.personas ?? null };
}
