import { useState } from "react";
import { api, guardarToken } from "../api";
import Modal from "./Modal";

// «Mi perfil»: correo para recuperar la contraseña (con código de confirmación) y cambio de contraseña.
export default function PerfilModal({ perfil, onCerrar, onActualizado, obligatorio = false }) {
  const [correo, setCorreo] = useState(perfil.correo || "");
  const [codigo, setCodigo] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [msgCorreo, setMsgCorreo] = useState(null);
  const [actual, setActual] = useState("");
  const [nueva, setNueva] = useState("");
  const [repetir, setRepetir] = useState("");
  const [msgPass, setMsgPass] = useState(null);
  const [ocupado, setOcupado] = useState(false);

  async function pedirCodigo() {
    setOcupado(true); setMsgCorreo(null);
    try {
      const r = await api.solicitarCorreo(correo.trim());
      setEnviado(true); setMsgCorreo({ ok: true, t: r.mensaje });
    } catch (e) { setMsgCorreo({ ok: false, t: e.message }); } finally { setOcupado(false); }
  }
  async function confirmar() {
    setOcupado(true); setMsgCorreo(null);
    try {
      const r = await api.confirmarCorreo(codigo.trim());
      setEnviado(false); setCodigo("");
      setMsgCorreo({ ok: true, t: "Correo confirmado. Ya puedes recuperar tu contraseña con él." });
      onActualizado({ correo: r.correo, correoVerificado: true });
    } catch (e) { setMsgCorreo({ ok: false, t: e.message }); } finally { setOcupado(false); }
  }
  async function cambiar() {
    setMsgPass(null);
    if (nueva !== repetir) return setMsgPass({ ok: false, t: "Las contraseñas nuevas no coinciden." });
    setOcupado(true);
    try {
      const r = await api.cambiarPassword(actual, nueva);
      if (r.token) guardarToken(r.token);
      setActual(""); setNueva(""); setRepetir("");
      setMsgPass({ ok: true, t: "Contraseña actualizada." });
      onActualizado({ debeCambiarPassword: false });
    } catch (e) { setMsgPass({ ok: false, t: e.message }); } finally { setOcupado(false); }
  }

  const Msg = ({ m }) => (m ? <div className={m.ok ? "nota" : "error-msg"} role={m.ok ? "status" : "alert"}>{m.t}</div> : null);
  const confirmado = perfil.correoVerificado && correo.trim().toLowerCase() === (perfil.correo || "").toLowerCase();

  return (
    <Modal titulo={obligatorio ? "🔒 Crea tu contraseña nueva" : "👤 Mi perfil"} onClose={obligatorio ? () => {} : onCerrar}>
      <div className="form-modal">
        {obligatorio && <div className="aviso">Tu contraseña es temporal. Cámbiala para continuar.</div>}
        <h3 className="perfil-h">Correo para recuperar tu contraseña</h3>
        <label className="field"><span className="field-label">Correo electrónico {confirmado && <b style={{ color: "var(--green)" }}>· confirmado ✓</b>}</span>
          <input className="input" type="email" value={correo} onChange={(e) => { setCorreo(e.target.value); setEnviado(false); }} placeholder="tucorreo@empresa.com" autoComplete="email" /></label>
        {!confirmado && (
          <div className="form-actions" style={{ justifyContent: "flex-start" }}>
            <button className="btn" onClick={pedirCodigo} disabled={ocupado || !correo.trim()}>{enviado ? "Reenviar código" : "Enviar código de confirmación"}</button>
          </div>
        )}
        {enviado && (
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
            <label className="field" style={{ flex: "1 1 160px" }}><span className="field-label">Código de 6 dígitos</span>
              <input className="input" inputMode="numeric" maxLength={6} value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))} autoComplete="one-time-code" /></label>
            <button className="btn btn-primary" onClick={confirmar} disabled={ocupado || codigo.length !== 6}>Confirmar</button>
          </div>
        )}
        <Msg m={msgCorreo} />

        <h3 className="perfil-h">Cambiar contraseña</h3>
        <div className="form-grid">
          <label className="field"><span className="field-label">Contraseña actual</span>
            <input className="input" type="password" value={actual} onChange={(e) => setActual(e.target.value)} autoComplete="current-password" /></label>
          <span />
          <label className="field"><span className="field-label">Contraseña nueva</span>
            <input className="input" type="password" value={nueva} onChange={(e) => setNueva(e.target.value)} autoComplete="new-password" /></label>
          <label className="field"><span className="field-label">Repetir contraseña nueva</span>
            <input className="input" type="password" value={repetir} onChange={(e) => setRepetir(e.target.value)} autoComplete="new-password" /></label>
        </div>
        <p className="nota" style={{ margin: 0 }}>Mínimo 8 caracteres, con letras y números.</p>
        <Msg m={msgPass} />
        <div className="form-actions">
          {!obligatorio && <button className="btn" onClick={onCerrar}>Cerrar</button>}
          <button className="btn btn-primary" onClick={cambiar} disabled={ocupado || !actual || !nueva}>🔑 Cambiar contraseña</button>
        </div>
      </div>
    </Modal>
  );
}
