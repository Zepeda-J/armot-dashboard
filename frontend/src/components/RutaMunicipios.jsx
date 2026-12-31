// Selección de municipios con contador de ubicaciones y armado de la ruta.
import { useMemo, useState } from "react";
import { optimizarOrden } from "../lib/unidades";

const km2 = (a, b) => (a.latitud - b.latitud) ** 2 + (a.longitud - b.longitud) ** 2;

// Recorre municipio por municipio (en el orden más corto) y optimiza las paradas dentro de cada uno.
function armar(unidades, inicio) {
  const grupos = new Map();
  for (const u of unidades) {
    const k = `${u.estadoGeo}|${u.municipio}`;
    if (!grupos.has(k)) grupos.set(k, []);
    grupos.get(k).push(u);
  }
  const centros = [...grupos.values()].map((g) => ({
    g, latitud: g.reduce((s, u) => s + u.latitud, 0) / g.length, longitud: g.reduce((s, u) => s + u.longitud, 0) / g.length,
  }));
  const orden = optimizarOrden(inicio ? [inicio, ...centros] : centros).filter((c) => c.g);
  const ruta = [];
  for (const { g } of orden) {
    const desde = ruta[ruta.length - 1] || inicio;
    const primera = desde ? g.reduce((m, u) => (km2(desde, u) < km2(desde, m) ? u : m), g[0]) : g[0];
    ruta.push(...optimizarOrden([primera, ...g.filter((u) => u !== primera)]));
  }
  return ruta;
}

export default function RutaMunicipios({ unidades, seleccion, onChange, inicio, onRuta }) {
  const [q, setQ] = useState("");
  const conteo = useMemo(() => {
    const m = new Map();
    for (const u of unidades) {
      const c = m.get(u.municipio) || { n: 0, op: 0 };
      c.n += 1; c.op += u.operarios || 0;
      m.set(u.municipio, c);
    }
    return [...m].sort((a, b) => a[0].localeCompare(b[0], "es"));
  }, [unidades]);
  const elegidas = unidades.filter((u) => seleccion.includes(u.municipio));
  const visibles = conteo.filter(([n]) => n.toLowerCase().includes(q.trim().toLowerCase()));
  const alternar = (n) => onChange(seleccion.includes(n) ? seleccion.filter((x) => x !== n) : [...seleccion, n]);

  return (
    <details className="mu-ruta">
      <summary><b>🧭 Ruteo por municipio</b> · {seleccion.length} municipios · {elegidas.length} ubicaciones</summary>
      <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
        <input className="input" placeholder="Buscar municipio" aria-label="Buscar municipio" value={q} onChange={(e) => setQ(e.target.value)} />
        <div style={{ maxHeight: 240, overflow: "auto", display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 4 }}>
          {visibles.map(([n, c]) => (
            <label key={n} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={seleccion.includes(n)} onChange={() => alternar(n)} />
              <span style={{ flex: 1 }}>{n}</span><b>{c.n}</b>
            </label>
          ))}
        </div>
        {seleccion.length > 0 && (
          <div className="nota">
            {conteo.filter(([n]) => seleccion.includes(n)).map(([n, c]) => <div key={n}>{n}: <b>{c.n}</b> ubicaciones, {c.op} operarios</div>)}
            <div><b>Total: {elegidas.length} ubicaciones, {elegidas.reduce((s, u) => s + (u.operarios || 0), 0)} operarios</b></div>
          </div>
        )}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="btn btn-primary" disabled={!elegidas.length} onClick={() => onRuta(armar(elegidas, inicio))}>Armar ruta ({elegidas.length})</button>
          <button className="btn" disabled={!seleccion.length} onClick={() => onChange([])}>Quitar selección</button>
        </div>
        {elegidas.length > 25 && <p className="nota">Son muchas paradas para un solo día; para repartirlas usa “Plan de equipos” con las unidades filtradas.</p>}
      </div>
    </details>
  );
}
