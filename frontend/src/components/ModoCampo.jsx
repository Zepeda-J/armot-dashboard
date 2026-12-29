// Vista de celular estilo Uber/DiDi: elegir unidad, trazar la ruta desde tu GPS y registrar la visita.
import { useEffect, useMemo, useState } from "react";
import MapaOSM from "./MapaOSM";
import Visitas from "./Visitas";
import { fmtKm, haversine } from "../lib/unidades";

export default function ModoCampo({ unidades, onCerrar }) {
  const [yo, setYo] = useState(null);
  const [gps, setGps] = useState("Buscando tu ubicación…");
  const [sel, setSel] = useState(null);
  const [ruta, setRuta] = useState(null);
  const [q, setQ] = useState("");
  const [ajuste, setAjuste] = useState(0);

  useEffect(() => {
    if (!navigator.geolocation) { setGps("Este dispositivo no permite ubicación."); return undefined; }
    const id = navigator.geolocation.watchPosition(
      (p) => { setYo({ latitud: p.coords.latitude, longitud: p.coords.longitude }); setGps(""); },
      () => setGps("Activa el permiso de ubicación para ver distancias y la ruta."),
      { enableHighAccuracy: true, maximumAge: 10000 });
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // La ruta se pide al elegir unidad (y al obtener la primera ubicación), no en cada movimiento.
  const hayGps = !!yo;
  useEffect(() => {
    setRuta(null);
    setAjuste((n) => n + 1);
    if (!sel || !yo) return undefined;
    const ctl = new AbortController();
    fetch(`https://router.project-osrm.org/route/v1/driving/${yo.longitud},${yo.latitud};${sel.longitud},${sel.latitud}?overview=full&geometries=geojson`, { signal: ctl.signal })
      .then((r) => r.json())
      .then((d) => {
        const r = d.routes?.[0];
        if (!r) return;
        setRuta({ coords: r.geometry.coordinates.map(([lon, lat]) => [lat, lon]), km: r.distance / 1000, min: Math.round(r.duration / 60) });
        setAjuste((n) => n + 1);
      })
      .catch(() => {});
    return () => ctl.abort();
  }, [sel?.clave, hayGps]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(() => {
    const t = q.trim().toLowerCase();
    const l = unidades.filter((u) => !t || `${u.denominacion} ${u.clave} ${u.region}`.toLowerCase().includes(t));
    const conKm = yo ? l.map((u) => ({ ...u, km: haversine(yo, u) })).sort((a, b) => a.km - b.km) : l;
    return conKm.slice(0, 20);
  }, [unidades, q, yo]);

  const puntos = sel ? [sel, ...(yo ? [{ ...yo, clave: "__yo", denominacion: "Yo" }] : [])] : lista;

  return (
    <div role="dialog" aria-label="Modo campo" style={{ position: "fixed", inset: 0, zIndex: 9000, display: "flex", flexDirection: "column", background: "var(--bg)", color: "var(--text)", paddingTop: "env(safe-area-inset-top, 0px)" }}>
      <MapaOSM puntos={puntos} yo={yo} ruta={ruta} seleccionada={sel?.clave} ajusteClave={`${ajuste}-${hayGps}`} alto={Math.round(window.innerHeight * 0.45)} onElegir={(u) => u.clave !== "__yo" && setSel(u)} />
      <div style={{ flex: 1, overflow: "auto", padding: "16px 16px calc(16px + env(safe-area-inset-bottom, 0px))", display: "grid", gap: 10, alignContent: "start" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <h3 style={{ margin: 0 }}>{sel ? sel.denominacion : "¿A qué unidad vas?"}</h3>
          <button className="btn" onClick={sel ? () => setSel(null) : onCerrar}>{sel ? "Volver" : "Salir"}</button>
        </div>
        {gps && <p className="nota">{gps}</p>}
        {sel ? (
          <>
            <span>{ruta ? `${ruta.min} min en auto, ${fmtKm(ruta.km)}` : yo ? `A ${fmtKm(haversine(yo, sel))} en línea recta` : sel.region}{sel.apertura ? `. Abre de ${sel.apertura} a ${sel.cierre}` : ""}</span>
            <a className="btn btn-primary" href={`https://www.google.com/maps/dir/?api=1&destination=${sel.latitud},${sel.longitud}&travelmode=driving`} target="_blank" rel="noopener noreferrer">Iniciar viaje</a>
            <Visitas key={sel.clave} clave={sel.clave} />
          </>
        ) : (
          <>
            <input className="input" placeholder="Buscar unidad, CLUES o municipio" aria-label="Buscar unidad" value={q} onChange={(e) => setQ(e.target.value)} />
            {lista.map((u) => (
              <button key={u.clave} className="btn" style={{ display: "flex", justifyContent: "space-between", textAlign: "left", gap: 8 }} onClick={() => setSel(u)}>
                <span><b>{u.denominacion}</b><br /><small>{u.region}</small></span>
                {u.km != null && <small>{fmtKm(u.km)}</small>}
              </button>
            ))}
            {!lista.length && <p className="nota">No hay unidades con esa búsqueda.</p>}
          </>
        )}
      </div>
    </div>
  );
}
