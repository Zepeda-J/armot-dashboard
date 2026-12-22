import { useEffect, useMemo, useRef, useState } from "react";
import { api, guardarSesion } from "../api";
import Recuperar from "../components/Recuperar";

const CELDAS = (() => {
  // Mosaico determinista (mismo resultado en cada carga).
  let s = 5;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return Array.from({ length: 64 }, (_, i) => {
    const r = rnd();
    return `lg-m q${i % 16}${r > 0.8 ? " o" : r > 0.62 ? " g" : r > 0.55 ? " r" : ""}`;
  });
})();

const ICONO = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

export default function Login({ onLogin }) {
  const [usuario, setUsuario] = useState("");
  const [password, setPassword] = useState("");
  const [ver, setVer] = useState(false);
  const [mayus, setMayus] = useState(false);
  const [error, setError] = useState("");
  const [fase, setFase] = useState("idle"); // idle | load | ok | err
  const [lento, setLento] = useState(false);
  const montado = useRef(true);
  // Si se llega desde el enlace del correo (?restablecer=TOKEN) se abre directo el formulario de contraseña nueva.
  const tokenUrl = useMemo(() => new URLSearchParams(window.location.search).get("restablecer") || "", []);
  const [modo, setModo] = useState(tokenUrl ? "restablecer" : "login");

  useEffect(() => () => { montado.current = false; }, []);

  // Si el servidor tarda (Render puede estar dormido), se avisa en vez de dejar al usuario esperando a ciegas.
  useEffect(() => {
    if (fase !== "load") { setLento(false); return undefined; }
    const t = setTimeout(() => setLento(true), 4000);
    return () => clearTimeout(t);
  }, [fase]);

  async function enviar(e) {
    e.preventDefault();
    if (fase === "load" || fase === "ok") return;
    setError("");
    setFase("load");
    try {
      const d = await api.login(usuario.trim(), password);
      guardarSesion(d.token, d.usuario, d.rol);
      setFase("ok");
      await new Promise((r) => setTimeout(r, 650)); // deja ver la palomita
      onLogin({ usuario: d.usuario, rol: d.rol, perfil: d });
    } catch (err) {
      if (!montado.current) return;
      setError(err.message === "Failed to fetch" ? "No se pudo conectar con el servidor. Si estaba dormido, espera un minuto e inténtalo de nuevo." : err.message || "No se pudo iniciar sesión.");
      setFase("err");
    }
  }

  const etiqueta = fase === "load" ? "Verificando…" : fase === "ok" ? "Acceso correcto" : "Ingresar";

  return (
    <div className="lg-page">
      <section className="lg-art" aria-hidden="true">
        <i className="lg-orb lg-o1" /><i className="lg-orb lg-o2" />
        <div className="lg-brand"><i />Armot · Corporativo de Limpieza</div>
        <div>
          <h2>Todos tus contratos, en un solo vistazo.</h2>
          <p>Vigencias, montos y alertas en tiempo real para que ningún contrato se te pase.</p>
        </div>
        <div className="lg-mosaic">{CELDAS.map((c, i) => <div key={i} className={c} />)}</div>
      </section>

      <section className="lg-side">
        {modo !== "login" ? (
          <Recuperar modo={modo} token={tokenUrl} onVolver={() => { setModo("login"); if (tokenUrl) window.history.replaceState({}, "", window.location.pathname); }} />
        ) : (
        <form className={`lg-form${fase === "err" ? " lg-err" : ""}`} onSubmit={enviar} noValidate={false}>
          <div className="lg-lock" aria-hidden="true">
            <svg width="26" height="26" viewBox="0 0 24 24" {...ICONO}><rect x="4" y="11" width="16" height="10" rx="3" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
          </div>
          <div>
            <h1>Bienvenido</h1>
            <p className="lg-sub">Ingresa tus credenciales para continuar.</p>
          </div>

          <div className="lg-fld">
            <input id="lg-u" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" placeholder=" " required autoFocus />
            <label htmlFor="lg-u">Usuario</label>
          </div>
          <div className="lg-fld">
            <input
              id="lg-p" type={ver ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
              onKeyUp={(e) => setMayus(!!e.getModifierState?.("CapsLock"))} onBlur={() => setMayus(false)}
              autoComplete="current-password" placeholder=" " required
            />
            <label htmlFor="lg-p">Contraseña</label>
            <button type="button" className="lg-ey" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"} aria-pressed={ver}>
              {ver
                ? <svg width="20" height="20" viewBox="0 0 24 24" {...ICONO}><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.6 7.6C3.8 9.3 2 12 2 12s3.6 7 10 7c1.5 0 2.8-.3 4-.8" /></svg>
                : <svg width="20" height="20" viewBox="0 0 24 24" {...ICONO}><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></svg>}
            </button>
          </div>
          {mayus && <div className="lg-aviso" role="status">Bloq Mayús está activado.</div>}
          {error && <div className="lg-msg" role="alert">{error}</div>}

          <button type="submit" className={`lg-go${fase === "ok" ? " ok" : fase === "load" ? " load" : ""}`} disabled={fase === "load"}>
            <span className="lg-spin" aria-hidden="true" />
            <svg className="lg-tick" width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path pathLength="1" d="M5 13l4 4 10-10" /></svg>
            <span>{etiqueta}</span>
          </button>
          <button type="button" className="lg-link" onClick={() => setModo("olvide")}>¿Olvidaste tu contraseña?</button>
          <p className="lg-lento" role="status" aria-live="polite">{lento ? "El servidor está despertando; puede tardar hasta un minuto." : ""}</p>
        </form>
        )}
      </section>
    </div>
  );
}
