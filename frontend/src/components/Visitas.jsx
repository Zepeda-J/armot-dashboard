import { useEffect, useState } from "react";
import { api } from "../api";

const fecha = (v) => new Date(v).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" });

// Reduce la foto del celular a JPEG de máximo 1024 px antes de enviarla.
async function comprimir(archivo) {
  const img = await createImageBitmap(archivo);
  const k = Math.min(1, 1024 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.7);
}

const posicion = () => new Promise((ok) => {
  if (!navigator.geolocation) return ok({});
  navigator.geolocation.getCurrentPosition((p) => ok({ latitud: p.coords.latitude, longitud: p.coords.longitude }), () => ok({}), { timeout: 8000 });
});

export default function Visitas({ clave }) {
  const [datos, setDatos] = useState({ visitas: [], yo: "" });
  const [obs, setObs] = useState("");
  const [foto, setFoto] = useState("");
  const [ver, setVer] = useState(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const cargar = () => api.visitas(clave).then(setDatos).catch((e) => setError(e.message));
  useEffect(() => { cargar(); }, [clave]);

  const hacer = async (fn) => {
    setOcupado(true); setError("");
    try { await fn(); await cargar(); } catch (e) { setError(e.message); }
    setOcupado(false);
  };
  const abierta = datos.visitas.find((v) => !v.salida && v.usuario === datos.yo);

  return (
    <div style={{ display: "grid", gap: 8, width: "100%" }}>
      <b>📝 Registro de visita</b>
      {!abierta ? (
        <button className="btn btn-primary" disabled={ocupado} onClick={() => hacer(async () => api.registrarLlegada({ clave, ...(await posicion()) }))}>📍 Registrar llegada</button>
      ) : (
        <>
          <span>Llegada: {fecha(abierta.llegada)}</span>
          <textarea className="input" rows={3} maxLength={1000} placeholder="Observaciones" value={obs} onChange={(e) => setObs(e.target.value)} />
          <label>📷 Foto <input type="file" accept="image/*" capture="environment" onChange={(e) => e.target.files[0] && comprimir(e.target.files[0]).then(setFoto).catch(() => setError("No se pudo leer la foto."))} /></label>
          {foto && <img src={foto} alt="Foto de la visita" style={{ maxWidth: 200, borderRadius: 8 }} />}
          <button className="btn btn-primary" disabled={ocupado} onClick={() => hacer(async () => { await api.registrarSalida(abierta.id, { observaciones: obs, foto }); setObs(""); setFoto(""); })}>🏁 Registrar salida</button>
        </>
      )}
      {error && <p className="nota" role="alert">{error}</p>}
      {datos.visitas.filter((v) => v.salida).map((v) => (
        <div key={v.id} style={{ borderTop: "1px solid rgba(128,128,128,.3)", paddingTop: 6 }}>
          <b>{v.usuario}</b> · {fecha(v.llegada)} · {Math.round((new Date(v.salida) - new Date(v.llegada)) / 60000)} min
          {v.observaciones && <div>{v.observaciones}</div>}
          {v.con_foto && <button className="fb-link" onClick={() => api.fotoVisita(v.id).then((r) => setVer({ id: v.id, foto: r.foto })).catch((e) => setError(e.message))}>Ver foto</button>}
          {ver?.id === v.id && <img src={ver.foto} alt="Foto de la visita" style={{ display: "block", maxWidth: "100%", borderRadius: 8 }} />}
        </div>
      ))}
    </div>
  );
}
