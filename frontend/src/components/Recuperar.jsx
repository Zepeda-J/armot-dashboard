import { useState } from "react";
import { api } from "../api";

// Formularios de recuperación dentro de la pantalla de login:
//   modo "olvide"      -> pide usuario o correo y envía el enlace
//   modo "restablecer" -> llega desde el enlace del correo (?restablecer=TOKEN) y define la contraseña nueva
export default function Recuperar({ modo, token, onVolver }) {
  const [dato, setDato] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [msg, setMsg] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [hecho, setHecho] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (ocupado) return;
    setMsg(null);
    if (modo === "restablecer" && nueva !== repetir) return setMsg({ ok: false, t: "Las contraseñas no coinciden." });
    setOcupado(true);
    try {
      const r = modo === "olvide" ? await api.olvidePassword(dato.trim()) : await api.restablecerPassword(token, nueva);
      setMsg({ ok: true, t: r.mensaje });
      setHecho(true);
      if (modo === "restablecer") window.history.replaceState({}, "", window.location.pathname);
    } catch (err) {
      setMsg({ ok: false, t: err.message === "Failed to fetch" ? "No se pudo conectar con el servidor." : err.message });
    } finally { setOcupado(false); }
  }

  return (
    <form className="lg-form" onSubmit={enviar}>
      <div>
        <h1>{modo === "olvide" ? "Recuperar contraseña" : "Contraseña nueva"}</h1>
        <p className="lg-sub">
          {modo === "olvide" ? "Escribe tu usuario o tu correo confirmado y te enviaremos un enlace." : "Crea una contraseña nueva para tu cuenta."}
        </p>
      </div>
      {!hecho && modo === "olvide" && (
        <div className="lg-fld">
          <input id="rc-d" value={dato} onChange={(e) => setDato(e.target.value)} placeholder=" " autoComplete="username" required autoFocus />
          <label htmlFor="rc-d">Usuario o correo</label>
        </div>
      )}
      {!hecho && modo === "restablecer" && (
        <>
          <div className="lg-fld">
            <input id="rc-n" type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder=" " autoComplete="new-password" required autoFocus />
            <label htmlFor="rc-n">Contraseña nueva</label>
          </div>
          <div className="lg-fld">
            <input id="rc-r" type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} placeholder=" " autoComplete="new-password" required />
            <label htmlFor="rc-r">Repetir contraseña</label>
          </div>
          <p className="lg-sub" style={{ margin: 0 }}>Mínimo 8 caracteres, con letras y números.</p>
        </>
      )}
      {msg && <div className={msg.ok ? "lg-ok" : "lg-msg"} role={msg.ok ? "status" : "alert"}>{msg.t}</div>}
      {!hecho && <button type="submit" className={`lg-go${ocupado ? " load" : ""}`} disabled={ocupado}><span className="lg-spin" aria-hidden="true" /><span>{ocupado ? "Enviando…" : modo === "olvide" ? "Enviar enlace" : "Guardar contraseña"}</span></button>}
      <button type="button" className="lg-link" onClick={onVolver}>← Volver a iniciar sesión</button>
    </form>
  );
}
