import { useMemo, useState } from "react";
import { LIMITES } from "../lib/estadosLatLon";

const dentro = (lon, lat, anillo) => {
  let d = false;
  for (let i = 0, j = anillo.length - 1; i < anillo.length; j = i++) {
    const [xi, yi] = anillo[i], [xj, yj] = anillo[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) d = !d;
  }
  return d;
};

// Reparte las unidades por estado según sus coordenadas. Las que quedan apenas fuera
// (costas y fronteras simplificadas, a unos 5 km) se asignan al contorno más cercano.
// Caja envolvente de cada anillo (se calcula una vez): descarta casi todos los polígonos sin recorrer sus puntos.
const CAJAS = new WeakMap();
const caja = (r) => {
  let c = CAJAS.get(r);
  if (!c) {
    c = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of r) { if (x < c[0]) c[0] = x; if (y < c[1]) c[1] = y; if (x > c[2]) c[2] = x; if (y > c[3]) c[3] = y; }
    CAJAS.set(r, c);
  }
  return c;
};
const enCaja = (lon, lat, r) => { const c = caja(r); return lon >= c[0] && lon <= c[2] && lat >= c[1] && lat <= c[3]; };

function repartir(unidades) {
  const por = new Map(), fuera = [];
  for (const u of unidades) {
    let e = LIMITES.find((s) => s.a.some((r) => enCaja(u.longitud, u.latitud, r) && dentro(u.longitud, u.latitud, r)));
    if (!e) {
      let min = 0.05;
      for (const s of LIMITES) for (const r of s.a) for (const [x, y] of r) {
        const d = Math.hypot(x - u.longitud, y - u.latitud);
        if (d < min) { min = d; e = s; }
      }
    }
    if (!e) { fuera.push(u); continue; }
    if (!por.has(e)) por.set(e, []);
    por.get(e).push(u);
  }
  return { grupos: [...por].sort((a, b) => a[0].n.localeCompare(b[0].n, "es")), fuera };
}

function MapaEstado({ estado, unidades, grande, elegida, onElegir }) {
  // Encuadre con el contorno y los puntos; la longitud se corrige por la latitud.
  const pts = [...estado.a.flat(), ...unidades.map((u) => [u.longitud, u.latitud])];
  const k = Math.cos((pts[0][1] * Math.PI) / 180);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [lon, lat] of pts) {
    x0 = Math.min(x0, lon * k); x1 = Math.max(x1, lon * k); y0 = Math.min(y0, lat); y1 = Math.max(y1, lat);
  }
  const W = 1000, H = 700, M = 24;
  const f = Math.min((W - M * 2) / (x1 - x0 || 1), (H - M * 2) / (y1 - y0 || 1));
  const ox = (W - (x1 - x0) * f) / 2, oy = (H - (y1 - y0) * f) / 2;
  const xy = (lon, lat) => [ox + (lon * k - x0) * f, oy + (y1 - lat) * f];
  const d = estado.a.map((r) => `M${r.map(([lon, lat]) => xy(lon, lat).map((n) => n.toFixed(1)).join(",")).join("L")}Z`).join("");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={`${estado.n}: ${unidades.length} unidades`}>
      <path d={d} fill="currentColor" fillOpacity="0.07" stroke="currentColor" strokeOpacity="0.55" strokeWidth={grande ? 1.5 : 3} />
      {unidades.map((u) => {
        const [x, y] = xy(u.longitud, u.latitud), sel = elegida?.clave === u.clave;
        return (
          <circle key={u.clave} cx={x} cy={y} r={sel ? 12 : grande ? 6 : 9} fill={sel ? "#d97706" : u.esHospital ? "#dc2626" : "#2563eb"}
            stroke="#fff" strokeWidth="1.5" style={grande ? { cursor: "pointer" } : undefined} onClick={onElegir && (() => onElegir(u))}>
            <title>{`${u.denominacion} (${u.clave})`}</title>
          </circle>
        );
      })}
    </svg>
  );
}

export default function MapasEstados({ unidades }) {
  const { grupos, fuera } = useMemo(() => repartir(unidades), [unidades]);
  const [abierto, setAbierto] = useState(null);
  const [elegida, setElegida] = useState(null);
  const actual = grupos.find(([e]) => e.id === abierto);
  const tarjeta = { border: "1px solid rgba(128,128,128,.35)", borderRadius: 12, padding: 12 };
  return (
    <section style={{ display: "grid", gap: 12 }} aria-label="Mapas por estado">
      <h3 style={{ margin: 0 }}>🗺️ Mapas por estado ({grupos.length})</h3>
      <div className="mu-leyenda"><span style={{ color: "#dc2626" }}>● Hospital</span><span style={{ color: "#2563eb" }}>● Otra unidad</span></div>
      {actual && (
        <div style={tarjeta}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <b>{actual[0].n} · {actual[1].length} unidades</b>
            <button className="btn" onClick={() => setAbierto(null)}>Cerrar</button>
          </div>
          <MapaEstado estado={actual[0]} unidades={actual[1]} grande elegida={elegida} onElegir={setElegida} />
          <ul style={{ maxHeight: 220, overflow: "auto", margin: 0, paddingLeft: 18 }}>
            {actual[1].map((u) => (
              <li key={u.clave}><button className="fb-link" style={{ fontWeight: elegida?.clave === u.clave ? 700 : 400 }} onClick={() => setElegida(u)}>{u.denominacion} ({u.clave})</button></li>
            ))}
          </ul>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 12 }}>
        {grupos.map(([e, us]) => (
          <button key={e.id} type="button" onClick={() => { setAbierto(e.id); setElegida(null); }}
            style={{ ...tarjeta, background: "transparent", color: "inherit", cursor: "pointer", textAlign: "left" }}>
            <b>{e.n}</b> · {us.length}
            <MapaEstado estado={e} unidades={us} />
          </button>
        ))}
      </div>
      {fuera.length > 0 && <p className="nota">{fuera.length} unidades caen fuera de los estados (revisa sus coordenadas): {fuera.slice(0, 20).map((u) => u.clave).join(", ")}{fuera.length > 20 ? "…" : ""}</p>}
    </section>
  );
}
