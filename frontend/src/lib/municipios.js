// Límites municipales (CONABIO 2023). Ubica cada unidad por su latitud y longitud.
const base = `${import.meta.env.BASE_URL}municipios/`;
const leer = (f) => fetch(base + f).then((r) => { if (!r.ok) throw new Error("No se pudieron cargar los límites municipales."); return r.json(); });
const enCaja = (b, x, y) => x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3];
function dentro(x, y, a) {
  let d = false;
  for (let i = 0, j = a.length - 1; i < a.length; j = i++) {
    const [xi, yi] = a[i], [xj, yj] = a[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
}
export async function cargarLimites(unidades) {
  const indice = await leer("indice.json");
  const claves = Object.keys(indice).filter((k) => unidades.some((u) => enCaja(indice[k].b, u.longitud, u.latitud)));
  const estados = await Promise.all(claves.map(async (k) => (await leer(`${k}.json`)).map((m) => ({ ...m, id: `${k}-${m.n}`, estado: indice[k].n }))));
  return estados.flat();
}
export const ubicar = (limites, u) => limites.find((m) => enCaja(m.b, u.longitud, u.latitud) && m.a.some((r) => dentro(u.longitud, u.latitud, r)));
