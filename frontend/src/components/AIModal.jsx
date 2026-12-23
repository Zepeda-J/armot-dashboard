import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Markdown from "./Markdown";
import GraficaIA from "./charts/GraficaIA";

const I = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
const ICONOS = {
  barras: <svg width="16" height="16" viewBox="0 0 24 24" {...I}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  pastel: <svg width="16" height="16" viewBox="0 0 24 24" {...I}><path d="M21 12A9 9 0 1 1 12 3v9z" /></svg>,
  mapa: <svg width="16" height="16" viewBox="0 0 24 24" {...I}><path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  alerta: <svg width="16" height="16" viewBox="0 0 24 24" {...I}><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17h.01" /></svg>,
  reloj: <svg width="16" height="16" viewBox="0 0 24 24" {...I}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>,
  gente: <svg width="16" height="16" viewBox="0 0 24 24" {...I}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M17 4.5a3.5 3.5 0 0 1 0 7M21.5 20a6 6 0 0 0-3.5-5.4" /></svg>,
};
const SUGERENCIAS = [
  { t: "Gráfica del monto máximo con IVA por dependencia", s: "Barras", i: "barras", c: "#636efa" },
  { t: "Distribución de contratos por estatus", s: "Pastel", i: "pastel", c: "#00cc96" },
  { t: "¿Qué estado concentra más unidades? Muéstrame un comparativo", s: "Comparativo", i: "mapa", c: "#ab63fa" },
  { t: "¿Cuántas facturas vencidas hay y por qué monto?", s: "Facturación", i: "alerta", c: "#ef553b" },
  { t: "¿Qué acuerdos vencen en los próximos 90 días?", s: "Acuerdos", i: "reloj", c: "#ffa15a" },
  { t: "¿Cuántos coordinadores activos hay y quiénes se dieron de baja?", s: "Personal", i: "gente", c: "#19d3f3" },
];
const SEGUIMIENTO = ["Resúmelo en 3 puntos", "Muéstralo en una gráfica", "¿Qué debería revisar primero?"];

function copiar(texto) {
  try { navigator.clipboard?.writeText(texto); } catch { /* sin permiso */ }
}

export default function AIModal({ mensajes, pensando, onEnviar, onNueva, onClose }) {
  const [pregunta, setPregunta] = useState("");
  const finRef = useRef(null);
  const ultimaRespRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    inputRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Una respuesta nueva se muestra desde su inicio (puede traer varias gráficas); lo demás baja al final.
  useEffect(() => {
    const ultimo = mensajes[mensajes.length - 1];
    if (!pensando && ultimo?.role === "assistant" && ultimaRespRef.current) {
      ultimaRespRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      finRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [mensajes, pensando]);

  function enviar(e) {
    e.preventDefault();
    const t = pregunta.trim();
    if (!t || pensando) return;
    setPregunta("");
    onEnviar(t);
  }

  const ultimo = mensajes[mensajes.length - 1];
  const verSeguimiento = !pensando && ultimo?.role === "assistant" && !ultimo.error;

  return createPortal(
    <div className="ia-fondo" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="ia-panel" role="dialog" aria-modal="true" aria-label="Asistente de IA">
        <header className="ia-cab">
          <div className="ia-av" aria-hidden="true" />
          <div style={{ minWidth: 0 }}>
            <h2 className="ia-tit">Asistente Armot</h2>
            <p className="ia-est"><i />Conectado a tus datos</p>
          </div>
          <span style={{ flex: 1 }} />
          {mensajes.length > 0 && (
            <button className="ia-ib" onClick={onNueva} disabled={pensando} aria-label="Nueva conversación" title="Nueva conversación">
              <svg width="20" height="20" viewBox="0 0 24 24" {...I}><path d="M12 5v14M5 12h14" /></svg>
            </button>
          )}
          <button className="ia-ib" onClick={onClose} aria-label="Cerrar" title="Cerrar (Esc)">
            <svg width="20" height="20" viewBox="0 0 24 24" {...I}><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </header>

        <div className="ia-hilo">
          {mensajes.length === 0 && (
            <div className="ia-vacio">
              <h3>¿Qué quieres saber<br />de tus datos?</h3>
              <p>Pregunta en lenguaje natural sobre contratos, coordinadores, administración, facturación o acuerdos. Si pides una estadística o una gráfica, la verás aquí.</p>
              <div className="ia-sugs">
                {SUGERENCIAS.map((g) => (
                  <button key={g.t} type="button" className="ia-sg" onClick={() => onEnviar(g.t)} disabled={pensando}>
                    <span className="ia-ico" style={{ background: g.c }}>{ICONOS[g.i]}</span>
                    {g.t}
                    <small>{g.s}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
          {mensajes.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="ia-burbuja user">{m.content}</div>
            ) : (
              <div key={i} ref={i === mensajes.length - 1 ? ultimaRespRef : null} className={`ia-burbuja assistant ${m.error ? "error" : ""}`}>
                <Markdown texto={m.content} />
                {m.graficas?.length > 0 && <div className="ia-graficas">{m.graficas.map((g, j) => <GraficaIA key={j} g={g} />)}</div>}
                {m.error && i === mensajes.length - 1 && mensajes[i - 1]?.role === "user" && (
                  <div className="ia-seg">
                    <button type="button" disabled={pensando} onClick={() => onEnviar(mensajes[i - 1].content)}>Reintentar</button>
                  </div>
                )}
                {!m.error && (
                  <div className="ia-acc">
                    <button type="button" className="ia-mini" onClick={() => copiar(m.content)} aria-label="Copiar respuesta" title="Copiar respuesta">
                      <svg width="15" height="15" viewBox="0 0 24 24" {...I}><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V6a2 2 0 0 1 2-2h9" /></svg>
                    </button>
                  </div>
                )}
              </div>
            )
          )}
          {pensando && (
            <div className="ia-burbuja assistant ia-piensa" role="status">
              <div className="ia-pasos">
                <div><i className="ia-giro" />Consultando tus datos…</div>
                <div>Analizando…</div>
                <div>Preparando la respuesta…</div>
              </div>
              <span className="ia-brillo" style={{ width: "92%" }} /><span className="ia-brillo" style={{ width: "76%" }} /><span className="ia-brillo" style={{ width: "58%" }} />
            </div>
          )}
          {verSeguimiento && (
            <div className="ia-seg">
              {SEGUIMIENTO.map((t) => <button key={t} type="button" onClick={() => onEnviar(t)}>{t}</button>)}
            </div>
          )}
          <div ref={finRef} />
        </div>

        <form className="ia-comp" onSubmit={enviar}>
          <div className="ia-cb">
            <input ref={inputRef} value={pregunta} onChange={(e) => setPregunta(e.target.value)} placeholder="Escribe tu pregunta o pide una gráfica…" maxLength={1000} aria-label="Pregunta" />
            <button className="ia-snd" type="submit" disabled={pensando || !pregunta.trim()} aria-label="Enviar">
              <svg width="18" height="18" viewBox="0 0 24 24" {...I}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
            </button>
          </div>
          <p className="ia-nota">Las respuestas se generan con los datos del dashboard. Verifica las cifras importantes.</p>
        </form>
      </aside>
    </div>,
    document.body
  );
}
