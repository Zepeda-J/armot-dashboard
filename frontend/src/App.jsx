import { Suspense, lazy, useEffect, useState } from "react";
import Login from "./pages/Login";
import AIAssistant from "./components/AIAssistant";
import Jarvis from "./components/Jarvis";
const ResumenGlobal = lazy(() => import("./tabs/ResumenGlobal"));
const Contratos = lazy(() => import("./tabs/Contratos"));
const Personal = lazy(() => import("./tabs/Personal"));
const Tablero = lazy(() => import("./tabs/Tablero"));
const OrganigramaOperacional = lazy(() => import("./tabs/OrganigramaOperacional"));
const PanelUsuarios = lazy(() => import("./tabs/PanelUsuarios"));
const MapaUnidades = lazy(() => import("./tabs/MapaUnidades"));
import ErrorBoundary from "./components/ErrorBoundary";
import PerfilModal from "./components/PerfilModal";
import { api, obtenerSesion, cerrarSesion } from "./api";
import { aplicarTema, temaInicial } from "./lib/tema";
import "./styles-extra.css";

// Las pestañas visibles salen de los permisos que asigna el administrador a cada usuario (ver Usuarios y permisos).
const TODAS = [
  { id: "resumen", etiqueta: "Resumen Global" },
  { id: "contratos", etiqueta: "Contratos" },
  { id: "coordinadores", etiqueta: "Coordinadores" },
  { id: "administracion", etiqueta: "Administración" },
  { id: "facturacion", etiqueta: "Seguimiento de facturación" },
  { id: "acuerdos", etiqueta: "Acuerdos" },
  { id: "organigrama", etiqueta: "Organigrama Operacional" },
  { id: "unidades", etiqueta: "Mapa de unidades" },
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
const ICONOS_SECCION = {
  resumen: <svg {...SVG}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  contratos: <svg {...SVG}><path d="M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6" /></svg>,
  coordinadores: <svg {...SVG}><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0M16 4a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 6" /></svg>,
  administracion: <svg {...SVG}><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V4h6v3M3 13h18" /></svg>,
  facturacion: <svg {...SVG}><path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" /></svg>,
  acuerdos: <svg {...SVG}><path d="M8 12l3 3 5-6M4 4h16v16H4z" /></svg>,
  unidades: <svg {...SVG}><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>,
  usuarios: <svg {...SVG}><path d="M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z" /><path d="M9 12l2 2 4-4" /></svg>,
  organigrama: <svg {...SVG}><rect x="9" y="3" width="6" height="5" rx="1" /><rect x="3" y="16" width="6" height="5" rx="1" /><rect x="15" y="16" width="6" height="5" rx="1" /><path d="M12 8v4M6 16v-4h12v4" /></svg>,
};
// Pestaña solo para administradores (no depende de los permisos por pestaña).
const PESTANA_ADMIN = { id: "usuarios", etiqueta: "Usuarios y permisos" };

export default function App() {
  const [sesion, setSesion] = useState(obtenerSesion());
  const [tema, setTema] = useState(temaInicial());
  const [lateral, setLateral] = useState(true);
  const [activa, setActiva] = useState(null);
  const [iaAbierta, setIaAbierta] = useState(false);
  const [jarvis, setJarvis] = useState("apagado");
  const [esMovil, setEsMovil] = useState(() => window.matchMedia("(max-width: 900px)").matches);
  const [menuMovil, setMenuMovil] = useState(false);
  const [perfil, setPerfil] = useState(sesion?.perfil || null);
  const [perfilAbierto, setPerfilAbierto] = useState(false);

  // Perfil y permisos vigentes (se piden al entrar y al recargar para reflejar cambios del administrador).
  useEffect(() => {
    if (!sesion) return;
    api.me().then(setPerfil).catch(() => {});
  }, [sesion?.usuario]); // eslint-disable-line react-hooks/exhaustive-deps

  // En pantallas chicas el menú lateral es un cajón que se abre con ☰ y se cierra solo al elegir algo.
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 900px)");
    const cambio = () => { setEsMovil(mq.matches); setMenuMovil(false); };
    mq.addEventListener("change", cambio);
    return () => mq.removeEventListener("change", cambio);
  }, []);
  useEffect(() => {
    if (!menuMovil) return undefined;
    const tecla = (e) => e.key === "Escape" && setMenuMovil(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [menuMovil]);
  // Con el cajón abierto, la página de atrás no debe desplazarse.
  useEffect(() => {
    if (!menuMovil) return undefined;
    const previo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previo; };
  }, [menuMovil]);

  // Estado de la IA y de Jarvis para marcar sus entradas del menú.
  useEffect(() => {
    const ia = (e) => setIaAbierta(!!e.detail?.abierto);
    const jv = (e) => setJarvis(e.detail?.estado || "apagado");
    window.addEventListener("armot:ia-estado", ia);
    window.addEventListener("armot:jarvis-estado", jv);
    return () => { window.removeEventListener("armot:ia-estado", ia); window.removeEventListener("armot:jarvis-estado", jv); };
  }, []);

  if (!sesion) return <Login onLogin={(x) => { setPerfil(x.perfil || null); setSesion(x); }} />;

  if (!perfil) return <div className="aviso" style={{ margin: 40 }}>Cargando tu perfil…</div>;

  const permisos = perfil.permisos || {};
  const esAdmin = sesion.rol === "admin";
  const visibles = [...TODAS.filter((t) => permisos[t.id] && permisos[t.id].nivel !== "ninguno"), ...(esAdmin ? [PESTANA_ADMIN] : [])];
  if (!visibles.length) {
    return (
      <div className="aviso" style={{ margin: 40 }}>
        Tu usuario aún no tiene pestañas habilitadas. Pide al administrador que te asigne acceso.
        <div style={{ marginTop: 12 }}><button className="btn" onClick={salir}>Cerrar sesión</button></div>
      </div>
    );
  }
  const actual = activa && visibles.some((t) => t.id === activa) ? activa : visibles[0].id;
  const soloLecturaEn = (id) => permisos[id]?.nivel !== "editar";
  const puedeVerTodo = sesion.rol !== "personal";

  function fijarTema(valor) {
    aplicarTema(valor);
    setTema(valor);
  }

  const alternarMenu = () => (esMovil ? setMenuMovil((v) => !v) : setLateral((v) => !v));
  const ir = (id) => { setActiva(id); setMenuMovil(false); };
  const etiquetaActual = visibles.find((t) => t.id === actual)?.etiqueta;

  function salir() {
    cerrarSesion();
    setPerfil(null);
    setSesion(null);
  }

  return (
    <div className="app">
      {esMovil && menuMovil && <div className="side-fondo" onClick={() => setMenuMovil(false)} aria-hidden="true" />}
      <aside className={`sidebar ${esMovil ? (menuMovil ? "abierto" : "") : (lateral ? "" : "rail")}`} aria-label="Menú lateral" aria-hidden={esMovil && !menuMovil ? true : undefined}>
        <div className="brand"><span className="brand-logo">📊</span><span className="side-txt">Armot · Dashboard</span></div>
        <button type="button" className="user-box" title="Mi perfil: correo y contraseña" onClick={() => { setPerfilAbierto(true); setMenuMovil(false); }}>
          <span className="user-av" aria-hidden="true">{(sesion.usuario || "?").slice(0, 1).toUpperCase()}</span>
          <span className="side-txt"><b>{sesion.usuario}</b><small>{sesion.rol === "admin" ? "Administrador" : sesion.rol === "personal" ? "Personal" : "Usuario"}</small></span>
        </button>

        <div className="side-sec"><span className="side-txt">Secciones</span></div>
        <nav className="side-menu side-nav" aria-label="Secciones">
          {visibles.map((t) => (
            <button key={t.id} type="button" className={`side-it side-sec-it${actual === t.id ? " activa" : ""}`} aria-current={actual === t.id ? "page" : undefined} title={t.etiqueta} onClick={() => ir(t.id)}>
              <span className="side-ic">{ICONOS_SECCION[t.id]}</span>
              <span className="side-txt">{t.etiqueta}</span>
              <span className="side-tip">{t.etiqueta}</span>
            </button>
          ))}
        </nav>

        <div className="side-sec"><span className="side-txt">Asistentes</span></div>
        <nav className="side-menu" aria-label="Asistentes">
          {puedeVerTodo && (
            <button type="button" className="side-it side-ia" title="Asistente de IA" aria-pressed={iaAbierta} onClick={() => { setMenuMovil(false); window.dispatchEvent(new CustomEvent("armot:ia", { detail: { accion: "alternar" } })); }}>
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
          <button className="btn btn-icon" onClick={alternarMenu} aria-label="Mostrar u ocultar el menú" aria-expanded={esMovil ? menuMovil : lateral}>☰</button>
          <h1 className="app-title">Corporativo de Limpieza<span className="app-sec">{etiquetaActual}</span></h1>
          <span style={{ width: 38 }} />
        </div>

        <ErrorBoundary clave={actual}>
          <Suspense fallback={<div className="aviso" style={{ margin: 24 }}>Cargando…</div>}>
          {actual === "resumen" && <ResumenGlobal esAdmin={sesion.rol === "admin"} />}
          {actual === "contratos" && <Contratos />}
          {actual === "coordinadores" && <Personal clave="coordinadores" soloLectura={soloLecturaEn("coordinadores")} />}
          {actual === "administracion" && <Personal clave="administracion" soloLectura={soloLecturaEn("administracion")} />}
          {actual === "facturacion" && <Tablero clave="facturacion" />}
          {actual === "acuerdos" && <Tablero clave="acuerdos" />}
          {actual === "organigrama" && <OrganigramaOperacional soloLectura={soloLecturaEn("organigrama")} />}
          {actual === "unidades" && <MapaUnidades esAdmin={esAdmin} />}
          {actual === "usuarios" && esAdmin && <PanelUsuarios yo={sesion.usuario} />}
          </Suspense>
        </ErrorBoundary>
      </main>

      {(perfilAbierto || perfil.debeCambiarPassword) && (
        <PerfilModal
          perfil={perfil}
          obligatorio={perfil.debeCambiarPassword}
          onCerrar={() => setPerfilAbierto(false)}
          onActualizado={(cambios) => setPerfil((p) => ({ ...p, ...cambios }))}
        />
      )}

      <Jarvis
        pestanas={visibles}
        actual={actual}
        onNavegar={ir}
        tema={tema}
        onTema={fijarTema}
        onLateral={(v) => (esMovil ? setMenuMovil(!!v) : setLateral(v))}
        onCerrarSesion={salir}
        puedeIA={puedeVerTodo}
      />
    </div>
  );
}
