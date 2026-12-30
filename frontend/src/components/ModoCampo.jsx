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
    <div className="uc" role="dialog" aria-label="Modo campo">
      <style>{CSS}</style>
      <div className="uc-mapa">
        <MapaOSM puntos={puntos} yo={yo} ruta={ruta} seleccionada={sel?.clave} ajusteClave={`${ajuste}-${hayGps}`} alto={Math.round(window.innerHeight * (sel ? 0.46 : 0.42))} onElegir={(u) => u.clave !== "__yo" && setSel(u)} />
        <button className="uc-atras" aria-label={sel ? "Volver a la lista" : "Salir del modo campo"} onClick={sel ? () => setSel(null) : onCerrar}>←</button>
      </div>
      <div className="uc-hoja">
        <div className="uc-asa" aria-hidden="true" />
        {gps && <p className="uc-sub">{gps}</p>}
        {sel ? (
          <>
            <div className="uc-fila uc-elegida">
              <span className="uc-ico" aria-hidden="true">{sel.esHospital ? "🏥" : "🏢"}</span>
              <span><b>{sel.denominacion}</b><small>{sel.region}{sel.apertura ? ` · ${sel.apertura} a ${sel.cierre}` : ""}{sel.operarios != null ? ` · ${sel.operarios} operarios` : ""}</small></span>
              <span className="uc-dato"><b>{ruta ? `${ruta.min} min` : ""}</b><small>{ruta ? fmtKm(ruta.km) : yo ? fmtKm(haversine(yo, sel)) : ""}</small></span>
            </div>
            <a className="uc-cta" href={`https://www.google.com/maps/dir/?api=1&destination=${sel.latitud},${sel.longitud}&travelmode=driving`} target="_blank" rel="noopener noreferrer">Iniciar viaje</a>
            <Visitas key={sel.clave} clave={sel.clave} />
          </>
        ) : (
          <>
            <input className="uc-buscar" placeholder="🔍  ¿A dónde vas?" aria-label="Buscar unidad, CLUES o municipio" value={q} onChange={(e) => setQ(e.target.value)} />
            {lista.map((u) => (
              <button key={u.clave} className="uc-fila" onClick={() => setSel(u)}>
                <span className="uc-ico" aria-hidden="true">{u.esHospital ? "🏥" : "📍"}</span>
                <span><b>{u.denominacion}</b><small>{u.region}</small></span>
                <span className="uc-dato">{u.km != null && <small>{fmtKm(u.km)}</small>}</span>
              </button>
            ))}
            {!lista.length && <p className="uc-sub">No hay unidades con esa búsqueda.</p>}
          </>
        )}
      </div>
    </div>
  );
}

// Estilo tipo app de viajes: blanco y negro, panel inferior y botón principal grande.
const CSS = `
.uc{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;background:#fff;color:#000;color-scheme:light;font-family:system-ui,-apple-system,sans-serif;padding-top:env(safe-area-inset-top,0px)}
.uc-mapa{position:relative;flex:none}
.uc-atras{position:absolute;top:12px;left:12px;z-index:5;width:46px;height:46px;border-radius:50%;border:0;background:#fff;color:#000;font-size:22px;box-shadow:0 2px 10px rgba(0,0,0,.25)}
.uc-hoja{position:relative;z-index:6;flex:1;overflow:auto;margin-top:-20px;border-radius:20px 20px 0 0;background:#fff;box-shadow:0 -4px 16px rgba(0,0,0,.14);padding:8px 16px calc(16px + env(safe-area-inset-bottom,0px));display:grid;gap:10px;align-content:start}
.uc-asa{width:40px;height:4px;border-radius:2px;background:#ddd;margin:0 auto 4px}
.uc-buscar{width:100%;box-sizing:border-box;border:0;border-radius:999px;background:#eee;color:#000;padding:15px 20px;font-size:17px;font-weight:600}
.uc-fila{display:grid;grid-template-columns:40px 1fr auto;gap:12px;align-items:center;text-align:left;border:0;border-bottom:1px solid #eee;background:none;color:#000;padding:10px 2px;font:inherit}
.uc-fila small{display:block;color:#666}
.uc-elegida{border:2px solid #000;border-radius:12px;padding:12px}
.uc-ico{width:40px;height:40px;border-radius:50%;background:#eee;display:grid;place-items:center}
.uc-dato{text-align:right}
.uc-sub{color:#666;margin:0}
.uc-cta,.uc .btn-primary{display:block;text-align:center;text-decoration:none;background:#000;color:#fff;border:0;border-radius:10px;padding:16px;font-size:17px;font-weight:700}
.uc textarea{width:100%;box-sizing:border-box;border:0;border-radius:10px;background:#eee;color:#000;padding:12px;font:inherit}
.uc .nota{color:#666}
.uc .fb-link{color:#000;text-decoration:underline}
`;
