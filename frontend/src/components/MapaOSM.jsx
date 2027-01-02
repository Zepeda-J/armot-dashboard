import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";

// Mapa con mosaicos de OpenStreetMap, sin librerías externas: arrastrar, rueda/botones para zoom,
// marcadores agrupados cuando hay muchos, paradas numeradas y una ruta dibujada encima.
const TS = 256;
const ZMIN = 3, ZMAX = 18;
const mundo = (lat, lon, z) => {
  const n = TS * 2 ** z, s = Math.sin((Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};
const geo = (x, y, z) => {
  const n = TS * 2 ** z;
  return { lat: (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI, lon: (x / n) * 360 - 180 };
};

function encajar(puntos, w, h, pad = 48) {
  if (!puntos.length) return { z: 5, lat: 23.6, lon: -102.5 };
  const lats = puntos.map((p) => p.latitud), lons = puntos.map((p) => p.longitud);
  const [a, b, c, d] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)];
  const lat = (a + b) / 2, lon = (c + d) / 2;
  if (a === b && c === d) return { z: 15, lat, lon };
  for (let z = 16; z >= ZMIN; z--) {
    const p1 = mundo(b, c, z), p2 = mundo(a, d, z);
    if (Math.abs(p2.x - p1.x) <= w - pad * 2 && Math.abs(p2.y - p1.y) <= h - pad * 2) return { z, lat, lon };
  }
  return { z: ZMIN, lat, lon };
}

export default function MapaOSM({ limites = [], activos = [], puntos, paradas = [], ruta = null, seleccionada = null, onElegir, ajusteClave = 0, alto = 520, capa = "calles", circulo = null, yo = null, equipos = null, conteos = null }) {
  const cont = useRef(null);
  const [tam, setTam] = useState({ w: 800, h: alto });
  const [vista, setVista] = useState({ z: 5, lat: 23.6, lon: -102.5 });
  const arrastre = useRef(null);
  const rueda = useRef(0);
  const listo = useRef(false);

  useEffect(() => {
    const el = cont.current;
    if (!el) return undefined;
    const medir = () => setTam({ w: el.clientWidth || 800, h: el.clientHeight || alto });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [alto]);

  const ajustar = useCallback((lista) => setVista(encajar(lista, tam.w, tam.h)), [tam.w, tam.h]);
  // Se ajusta al cargar y cada vez que cambia ajusteClave (filtros, botón «Ajustar»).
  useEffect(() => {
    if (!tam.w) return;
    ajustar(ruta?.coords?.length ? ruta.coords.map(([latitud, longitud]) => ({ latitud, longitud })) : puntos);
    listo.current = true;
  }, [ajusteClave, tam.w > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const c = useMemo(() => mundo(vista.lat, vista.lon, vista.z), [vista]);
  const x0 = c.x - tam.w / 2, y0 = c.y - tam.h / 2;
  const pant = useCallback((lat, lon) => { const p = mundo(lat, lon, vista.z); return { x: p.x - x0, y: p.y - y0 }; }, [vista.z, x0, y0]);

  // mosaicos visibles
  const n = 2 ** vista.z;
  const tiles = [];
  for (let ty = Math.max(0, Math.floor(y0 / TS)); ty <= Math.min(n - 1, Math.floor((y0 + tam.h) / TS)); ty++) {
    for (let tx = Math.floor(x0 / TS); tx <= Math.floor((x0 + tam.w) / TS); tx++) {
      tiles.push({ k: `${capa}/${vista.z}/${tx}/${ty}`, src: capa === "satelite"
        ? `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${vista.z}/${ty}/${((tx % n) + n) % n}`
        : `https://tile.openstreetmap.org/${vista.z}/${((tx % n) + n) % n}/${ty}.png`, left: tx * TS - x0, top: ty * TS - y0 });
    }
  }

  function mover(dx, dy) {
    setVista((v) => {
      const p = mundo(v.lat, v.lon, v.z);
      const g = geo(p.x - dx, Math.max(0, Math.min(TS * 2 ** v.z, p.y - dy)), v.z);
      return { ...v, lat: g.lat, lon: ((g.lon + 540) % 360) - 180 };
    });
  }
  function zoom(dz, mx = tam.w / 2, my = tam.h / 2) {
    setVista((v) => {
      const z = Math.max(ZMIN, Math.min(ZMAX, v.z + dz));
      if (z === v.z) return v;
      const p = mundo(v.lat, v.lon, v.z);
      const bajoCursor = geo(p.x - tam.w / 2 + mx, p.y - tam.h / 2 + my, v.z);
      const q = mundo(bajoCursor.lat, bajoCursor.lon, z);
      const g = geo(q.x - mx + tam.w / 2, q.y - my + tam.h / 2, z);
      return { z, lat: g.lat, lon: g.lon };
    });
  }

  const bajar = (e) => {
    if (e.target.closest("button, a")) return;
    arrastre.current = { x: e.clientX, y: e.clientY, movido: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const mover_ = (e) => {
    const a = arrastre.current;
    if (!a) return;
    const dx = e.clientX - a.x, dy = e.clientY - a.y;
    if (Math.abs(dx) + Math.abs(dy) > 2) a.movido = true;
    a.x = e.clientX; a.y = e.clientY;
    mover(dx, dy);
  };
  const soltar = () => { arrastre.current = null; };
  const alRueda = (e) => {
    e.preventDefault();
    const ahora = Date.now();
    if (ahora - rueda.current < 180) return;
    rueda.current = ahora;
    const r = cont.current.getBoundingClientRect();
    zoom(e.deltaY < 0 ? 1 : -1, e.clientX - r.left, e.clientY - r.top);
  };
  useEffect(() => {
    const el = cont.current;
    el?.addEventListener("wheel", alRueda, { passive: false });
    return () => el?.removeEventListener("wheel", alRueda);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Marcadores: las paradas y la unidad seleccionada nunca se agrupan.
  const idsParada = new Map(paradas.map((p, i) => [p.clave, i + 1]));
  const sueltos = [], grupos = new Map();
  const margen = 40;
  for (const p of puntos) {
    const s = pant(p.latitud, p.longitud);
    if (s.x < -margen || s.y < -margen || s.x > tam.w + margen || s.y > tam.h + margen) continue;
    if (idsParada.has(p.clave) || equipos?.mapa?.has(p.clave) || p.clave === seleccionada || vista.z >= 15) { sueltos.push({ p, s }); continue; }
    const k = `${Math.floor(s.x / 56)}:${Math.floor(s.y / 56)}`;
    const g = grupos.get(k) || { items: [], x: 0, y: 0 };
    g.items.push(p); g.x += s.x; g.y += s.y;
    grupos.set(k, g);
  }
  const cumulos = [], individuales = [];
  for (const g of grupos.values()) {
    if (g.items.length === 1) individuales.push({ p: g.items[0], s: pant(g.items[0].latitud, g.items[0].longitud) });
    else cumulos.push({ items: g.items, x: g.x / g.items.length, y: g.y / g.items.length });
  }
  const cir = circulo ? { ...pant(circulo.latitud, circulo.longitud), r: (circulo.km * 1000) / (156543.03392 * Math.cos((circulo.latitud * Math.PI) / 180) / 2 ** vista.z) } : null;
  const miPos = yo ? pant(yo.latitud, yo.longitud) : null;
  const lineas = ruta?.coords?.map(([la, lo]) => { const s = pant(la, lo); return `${s.x.toFixed(1)},${s.y.toFixed(1)}`; }).join(" ");

  function abrirCumulo(items) {
    const e = encajar(items, tam.w, tam.h, 70);
    setVista({ ...e, z: Math.max(e.z, vista.z + 1) });
  }

  return (
    <div className={`osm${capa === "satelite" ? " sat" : ""}`} ref={cont} style={{ height: alto }} onPointerDown={bajar} onPointerMove={mover_} onPointerUp={soltar} onPointerCancel={soltar}
      role="application" aria-label="Mapa interactivo. Arrastra para moverte y usa los botones más y menos para acercar.">
      <div className="osm-tiles" aria-hidden="true">
        {tiles.map((t) => <img key={t.k} src={t.src} alt="" draggable={false} style={{ left: t.left, top: t.top }} width={TS} height={TS} />)}
      </div>
      <svg width={tam.w} height={tam.h} style={{ position: "absolute", inset: 0, pointerEvents: "none" }} aria-hidden="true">
        {limites.map((m) => {
          const a = pant(m.b[3], m.b[0]), b = pant(m.b[1], m.b[2]);
          if (b.x < 0 || b.y < 0 || a.x > tam.w || a.y > tam.h) return null;
          const on = activos.includes(m.n);
          const d = m.a.map((r) => `M${r.map(([lo, la]) => { const t = pant(la, lo); return `${t.x.toFixed(1)},${t.y.toFixed(1)}`; }).join("L")}Z`).join("");
          return <path key={m.id} d={d} fill={on ? "#7c3aed" : "none"} fillOpacity="0.18" stroke={capa === "satelite" ? "#fff" : "#6d28d9"} strokeWidth={on ? 2.5 : 0.9} />;
        })}
      </svg>
      {(lineas || cir || equipos) && (
        <svg className="osm-ruta" width={tam.w} height={tam.h} aria-hidden="true">
          {equipos?.lineas?.map((l, i) => (
            <polyline key={`eq${i}`} points={l.pts.map((q) => { const t = pant(q.latitud, q.longitud); return `${t.x.toFixed(1)},${t.y.toFixed(1)}`; }).join(" ")} fill="none" stroke={l.color} strokeWidth="3" strokeOpacity=".75" strokeDasharray="7 5" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {cir && <circle cx={cir.x} cy={cir.y} r={cir.r} className="osm-radio" />}
          {lineas && <polyline points={lineas} className="osm-ruta-base" />}
          {lineas && <polyline points={lineas} className={`osm-ruta-linea${ruta.estimada ? " est" : ""}`} />}
        </svg>
      )}
      {conteos && vista.z <= 13 && limites.map((m) => {
        const n = conteos.get(m.n);
        if (!n || (activos.length && !activos.includes(m.n))) return null;
        const c = pant((m.b[1] + m.b[3]) / 2, (m.b[0] + m.b[2]) / 2);
        if (c.x < 0 || c.y < 0 || c.x > tam.w || c.y > tam.h) return null;
        return <div key={`c${m.id}`} className="osm-mun" style={{ left: c.x, top: c.y }} title={`${m.n}: ${n} unidades`}><b>{n}</b> <span>{m.n}</span></div>;
      })}
      {miPos && <div className="osm-yo" style={{ left: miPos.x, top: miPos.y }} title="Mi ubicación" />}
      {cumulos.map((g, i) => (
        <button key={`g${i}`} type="button" className="osm-cumulo" style={{ left: g.x, top: g.y }} onClick={() => abrirCumulo(g.items)} aria-label={`${g.items.length} unidades: acercar`}>{g.items.length}</button>
      ))}
      {[...individuales, ...sueltos].map(({ p, s }) => {
        const num = idsParada.get(p.clave);
        const eq = equipos?.mapa?.get(p.clave);
        return (
          <Fragment key={p.clave}>
          <button type="button" style={eq && !num ? { left: s.x, top: s.y, background: eq.color, width: 22, height: 22, margin: "-11px 0 0 -11px", zIndex: 3 } : { left: s.x, top: s.y }}
            className={`osm-pin${p.esHospital ? " hosp" : ""}${p.clave === seleccionada ? " sel" : ""}${num ? " parada" : ""}`}
            onClick={() => onElegir?.(p)} title={`${p.denominacion}\n👷 ${p.operarios != null ? `${p.operarios} operarios` : "operarios sin dato"}\n🕒 ${p.apertura ? `${p.apertura} a ${p.cierre || "?"}` : "horario sin dato"}`} aria-label={`${p.denominacion}${num ? `, parada ${num}` : ""}`}>
            {num ? num : eq ? eq.n : ""}
          </button>
          {(vista.z >= 14 || p.clave === seleccionada) && (
            <div className="osm-etq" style={{ left: s.x, top: s.y }} aria-hidden="true">
              <span>👷 {p.operarios ?? "?"}</span> <span>🕒 {p.apertura ? `${p.apertura}–${p.cierre || "?"}` : "s/d"}</span>
            </div>
          )}
          </Fragment>
        );
      })}
      <div className="osm-ctl">
        <button type="button" onClick={() => zoom(1)} aria-label="Acercar" disabled={vista.z >= ZMAX}>＋</button>
        <button type="button" onClick={() => zoom(-1)} aria-label="Alejar" disabled={vista.z <= ZMIN}>−</button>
        <button type="button" onClick={() => ajustar(ruta?.coords?.length ? ruta.coords.map(([latitud, longitud]) => ({ latitud, longitud })) : puntos)} aria-label="Ajustar a los puntos" title="Ajustar a los puntos">⤢</button>
      </div>
      <div className="osm-attr">{capa === "satelite" ? "Imágenes © Esri" : <>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></>}</div>
    </div>
  );
}
