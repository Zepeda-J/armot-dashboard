import { useEffect, useState } from "react";
import Login from "./pages/Login";
import AIAssistant from "./components/AIAssistant";
import Jarvis from "./components/Jarvis";
import ResumenGlobal from "./tabs/ResumenGlobal";
import Contratos from "./tabs/Contratos";
import Personal from "./tabs/Personal";
import Tablero from "./tabs/Tablero";
import OrganigramaOperacional from "./tabs/OrganigramaOperacional";
import { obtenerSesion, cerrarSesion } from "./api";
import { aplicarTema, temaInicial } from "./lib/tema";
import "./styles-extra.css";

// Pestañas por rol: "personal" solo ve Coordinadores y Administración (igual que PESTANAS_POR_ROL en Streamlit).
const TODAS = [
  { id: "resumen", etiqueta: "Resumen Global" },
  { id: "contratos", etiqueta: "Contratos" },
  { id: "coordinadores", etiqueta: "Coordinadores" },
  { id: "administracion", etiqueta: "Administración" },
  { id: "facturacion", etiqueta: "Seguimiento de facturación" },
  { id: "acuerdos", etiqueta: "Acuerdos" },
  { id: "organigrama", etiqueta: "Organigrama Operacional" },
];
const TEMAS = [
  { id: "light", nombre: "Tema claro", icono: "☀" },
  { id: "dark", nombre: "Tema oscuro", icono: "☾" },
  { id: "cinetico", nombre: "Tema cinético", icono: "⚡" },
];
const SVG = { width: 20, height: 20, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };
const ICONO_IA = <svg {...SVG}><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /><path d="M19 15l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" /></svg>;
const ICONO_MIC = <svg {...SVG}><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>;
const ICONO_SALIR = <svg {...SVG}><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l-5-5 5-5M5 12h11" /></svg>;
const PESTANAS_POR_ROL = { personal: ["coordinadores", "administracion", "organigrama"] };

export default function App() {
  const [sesion, setSesion] = useState(obtenerSesion());
  const [tema, setTema] = useState(temaInicial());
  const [lateral, setLateral] = useState(true);
  const [activa, setActiva] = useState(null);
  const [iaAbierta, setIaAbierta] = useState(false);
  const [jarvis, setJarvis] = useState("apagado");

  // Estado de la IA y de Jarvis para marcar sus entradas del menú.
  useEffect(() => {
    const ia = (e) => setIaAbierta(!!e.detail?.abierto);
    const jv = (e) => setJarvis(e.detail?.estado || "apagado");
    window.addEventListener("armot:ia-estado", ia);
    window.addEventListener("armot:jarvis-estado", jv);
    return () => { window.removeEventListener("armot:ia-estado", ia); window.removeEventListener("armot:jarvis-estado", jv); };
  }, []);

  if (!sesion) return <Login onLogin={setSesion} />;

  const visibles = PESTANAS_POR_ROL[sesion.rol] ? TODAS.filter((t) => PESTANAS_POR_ROL[sesion.rol].includes(t.id)) : TODAS;
  const actual = activa && visibles.some((t) => t.id === activa) ? activa : visibles[0].id;
  const soloLectura = sesion.rol === "personal";
  const puedeVerTodo = !PESTANAS_POR_ROL[sesion.rol];

  function fijarTema(valor) {
    aplicarTema(valor);
    setTema(valor);
  }

  function salir() {
    cerrarSesion();
    setSesion(null);
  }

  return (
    <div className="app">
      <aside className={`sidebar ${lateral ? "" : "rail"}`} aria-label="Menú lateral">
        <div className="brand"><span className="brand-logo">📊</span><span className="side-txt">Armot · Dashboard</span></div>
        <div className="user-box" title={`${sesion.usuario} · ${sesion.rol?.toUpperCase()}`}>
          <span className="user-av" aria-hidden="true">{(sesion.usuario || "?").slice(0, 1).toUpperCase()}</span>
          <span className="side-txt"><b>{sesion.usuario}</b><small>{sesion.rol === "admin" ? "Administrador" : sesion.rol === "personal" ? "Personal" : "Usuario"}</small></span>
        </div>

        <div className="side-sec"><span className="side-txt">Asistentes</span></div>
        <nav className="side-menu" aria-label="Asistentes">
          {puedeVerTodo && (
            <button type="button" className="side-it side-ia" title="Asistente de IA" aria-pressed={iaAbierta} onClick={() => window.dispatchEvent(new CustomEvent("armot:ia", { detail: { accion: "alternar" } }))}>
              <span className="side-ic">{ICONO_IA}</span>
              <span className="side-txt">Asistente de IA</span>
              <span className="side-badge side-txt">Nuevo</span>
              <span className="side-tip">Asistente de IA</span>
            </button>
          )}
          <button type="button" className={`side-it ${jarvis !== "apagado" ? "on" : ""}`} title="Jarvis · voz" aria-pressed={jarvis !== "apagado"} onClick={() => window.dispatchEvent(new CustomEvent("armot:jarvis", { detail: { accion: "alternar" } }))}>
            <span className="side-ic">{ICONO_MIC}</span>
            <span className="side-txt">Jarvis · voz</span>
            <span className="side-dot" />
            <span className="side-tip">Jarvis · voz</span>
          </button>
        </nav>

        <div className="side-sec"><span className="side-txt">Apariencia</span></div>
        <div className="side-tema" role="group" aria-label="Tema">
          {TEMAS.map((t) => (
            <button key={t.id} type="button" className={tema === t.id ? "on" : ""} aria-pressed={tema === t.id} aria-label={t.nombre} title={t.nombre} onClick={() => fijarTema(t.id)}>{t.icono}</button>
          ))}
        </div>

        <button type="button" className="side-it side-out" title="Cerrar sesión" onClick={salir}>
          <span className="side-ic" style={{ background: "color-mix(in srgb, var(--red) 14%, var(--card))", color: "var(--red)" }}>{ICONO_SALIR}</span>
          <span className="side-txt">Cerrar sesión</span>
          <span className="side-tip">Cerrar sesión</span>
        </button>
      </aside>

      {puedeVerTodo && <AIAssistant />}

      <main className="main">
        <div className="topbar">
          <button className="btn btn-icon" onClick={() => setLateral((v) => !v)} aria-label="Mostrar u ocultar panel lateral">☰</button>
          <h1 className="app-title">Corporativo de Limpieza</h1>
          <span style={{ width: 38 }} />
        </div>

        <nav className="tabs" role="tablist">
          {visibles.map((t) => (
            <button key={t.id} role="tab" aria-selected={actual === t.id} className={`tab ${actual === t.id ? "on" : ""}`} onClick={() => setActiva(t.id)}>
              {t.etiqueta}
            </button>
          ))}
        </nav>

        {actual === "resumen" && <ResumenGlobal esAdmin={sesion.rol === "admin"} />}
        {actual === "contratos" && <Contratos />}
        {actual === "coordinadores" && <Personal clave="coordinadores" soloLectura={soloLectura} />}
        {actual === "administracion" && <Personal clave="administracion" soloLectura={soloLectura} />}
        {actual === "facturacion" && <Tablero clave="facturacion" />}
        {actual === "acuerdos" && <Tablero clave="acuerdos" />}
        {actual === "organigrama" && <OrganigramaOperacional soloLectura={soloLectura} />}
      </main>

      <Jarvis
        pestanas={visibles}
        actual={actual}
        onNavegar={setActiva}
        tema={tema}
        onTema={fijarTema}
        onLateral={setLateral}
        onCerrarSesion={salir}
        puedeIA={puedeVerTodo}
      />
    </div>
  );
}
