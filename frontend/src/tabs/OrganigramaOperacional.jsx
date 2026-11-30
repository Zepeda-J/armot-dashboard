import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Banner from "../components/Banner";
import Kpis from "../components/Kpis";
import Modal from "../components/Modal";
import { colorDe, construirOrganigrama, formatoTel, iniciales, normalizar, textoBusqueda, waLink } from "../lib/organigramaOperacional";

function Avatar({ nombre, tam = 36 }) {
  return (
    <span className="oavatar" style={{ width: tam, height: tam, fontSize: tam * 0.38, background: colorDe(nombre) }} aria-hidden="true">
      {iniciales(nombre)}
    </span>
  );
}

function Chip({ p, i, q, coincide, onAbrir }) {
  const clase = `ochip ${q ? (coincide ? "hit" : "dim") : ""}`;
  return (
    <button className={clase} style={{ "--i": i }} onClick={() => onAbrir(p)} title={`${p.nombre} · ${p.puesto}`}>
      <Avatar nombre={p.nombre} tam={28} />
      <span className="ochip-t">
        <b>{p.nombre}</b>
        <small>{p.puesto}</small>
      </span>
    </button>
  );
}

/** Tarjeta de un nodo del árbol. */
function Nodo({ nodo, abierto, expandible, onClick, q, coincide }) {
  const p = nodo.persona;
  const raiz = nodo.tipo === "dir";
  return (
    <button
      type="button"
      className={`onode ${raiz ? "root" : ""} ${expandible ? "exp" : ""} ${abierto ? "open" : ""} ${q ? (coincide ? "hit" : "dim") : ""}`}
      style={{ "--ac": nodo.color }}
      onClick={onClick}
      aria-expanded={expandible ? abierto : undefined}
    >
      <span className="onode-et">{nodo.etiqueta}</span>
      <span className="onode-main">
        {p ? <Avatar nombre={p.nombre} tam={raiz ? 46 : 38} /> : <span className="oavatar oicon" style={{ width: 38, height: 38 }}>{nodo.icono}</span>}
        <span className="onode-t">
          <b>{p ? p.nombre : nodo.titulo}</b>
          <small>{p ? (nodo.tipo === "ger" || raiz ? nodo.titulo : p.puesto) : nodo.subtitulo}</small>
          {p && nodo.tipo === "ger" && <small className="onode-puesto">{p.puesto}</small>}
        </span>
      </span>
      {nodo.total != null && !raiz && <span className="onode-n">{nodo.total}</span>}
      {expandible && <span className="onode-chev" aria-hidden="true">▾</span>}
    </button>
  );
}

function GrupoLista({ grupo, abierto, onToggle, q, coincideP, onAbrir }) {
  const hay = q && grupo.personas.some(coincideP);
  return (
    <>
      <button
        type="button"
        className={`ogrp ${abierto ? "open" : ""} ${q ? (hay ? "hit" : "dim") : ""}`}
        style={{ "--ac": grupo.color }}
        onClick={onToggle}
        aria-expanded={abierto}
      >
        <span aria-hidden="true">{grupo.icono}</span>
        <b>{grupo.titulo}</b>
        <span className="onode-n">{grupo.total ?? grupo.personas.length}</span>
        <span className="onode-chev" aria-hidden="true">▾</span>
      </button>
      {abierto && (
        <div className="olist" style={{ "--ac": grupo.color }}>
          {grupo.personas.map((p, i) => <Chip key={p.id} p={p} i={i} q={q} coincide={coincideP(p)} onAbrir={onAbrir} />)}
        </div>
      )}
    </>
  );
}

export default function OrganigramaOperacional() {
  const { raiz, stats } = useMemo(() => construirOrganigrama(), []);
  const [abiertos, setAbiertos] = useState(() => new Set());
  const [busqueda, setBusqueda] = useState("");
  const [zoom, setZoom] = useState(1);
  const [ficha, setFicha] = useState(null);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [replay, setReplay] = useState(0);
  const scrollRef = useRef(null);
  const innerRef = useRef(null);
  const arrastre = useRef(null);

  const q = normalizar(busqueda);
  const coincideP = useCallback((p) => !!q && textoBusqueda(p).includes(q), [q]);

  // Con una búsqueda activa se abren solas las ramas que contienen coincidencias.
  const forzados = useMemo(() => {
    const s = new Set();
    if (!q) return s;
    raiz.hijos.forEach((h) => {
      if (h.personas?.some(coincideP)) s.add(h.id);
      h.grupos?.forEach((g) => {
        if (g.personas.some(coincideP)) { s.add(h.id); s.add(g.id); }
      });
    });
    return s;
  }, [q, raiz, coincideP]);

  const estaAbierto = (id) => abiertos.has(id) || forzados.has(id);
  const alternar = (id) => setAbiertos((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });

  const todosIds = useMemo(() => {
    const ids = [];
    raiz.hijos.forEach((h) => { if (h.personas) ids.push(h.id); h.grupos?.forEach((g) => { ids.push(h.id); ids.push(g.id); }); });
    return ids;
  }, [raiz]);

  const totalCoincidencias = useMemo(() => {
    if (!q) return 0;
    const vistos = new Set();
    raiz.persona && coincideP(raiz.persona) && vistos.add(raiz.persona.id);
    raiz.hijos.forEach((h) => {
      h.persona && coincideP(h.persona) && vistos.add(h.persona.id);
      h.personas?.forEach((p) => coincideP(p) && vistos.add(p.id));
      h.grupos?.forEach((g) => g.personas.forEach((p) => coincideP(p) && vistos.add(p.id)));
    });
    return vistos.size;
  }, [q, raiz, coincideP]);

  // Tamaño real del árbol (sin zoom) para que el contenedor se ajuste al escalarlo.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return undefined;
    const medir = () => setTam({ w: el.offsetWidth, h: el.offsetHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ajustar = useCallback(() => {
    const cont = scrollRef.current;
    if (!cont || !tam.w) return;
    setZoom(Math.max(0.35, Math.min(1, (cont.clientWidth - 24) / tam.w)));
    cont.scrollTo({ left: 0, behavior: "smooth" });
  }, [tam.w]);

  // Primer ajuste automático cuando ya se midió el árbol.
  const ajustado = useRef(false);
  useEffect(() => {
    if (!ajustado.current && tam.w) { ajustado.current = true; ajustar(); }
  }, [tam.w, ajustar]);

  // Arrastrar para desplazar el lienzo.
  function bajar(e) {
    if (e.target.closest("button")) return;
    const c = scrollRef.current;
    arrastre.current = { x: e.clientX, y: e.clientY, l: c.scrollLeft, t: c.scrollTop };
    c.classList.add("grabbing");
  }
  function mover(e) {
    const a = arrastre.current;
    if (!a) return;
    scrollRef.current.scrollLeft = a.l - (e.clientX - a.x);
    scrollRef.current.scrollTop = a.t - (e.clientY - a.y);
  }
  function soltar() {
    arrastre.current = null;
    scrollRef.current?.classList.remove("grabbing");
  }

  const kpis = [
    { etiqueta: "Personal operativo", icono: "👥", color: "#2563eb", valor: String(stats.total), detalle: "personas en el organigrama", porcentaje: null },
    { etiqueta: "Gerencias", icono: "🏢", color: "#8b5cf6", valor: String(stats.gerencias), detalle: "Foráneos, CDMX, Toluca y Valle de México", porcentaje: null },
    { etiqueta: "Subdirecciones", icono: "🧑‍💼", color: "#0d9488", valor: String(stats.subdirecciones), detalle: "bajo la Dirección General", porcentaje: null },
    { etiqueta: "Coordinadores", icono: "🧭", color: "#f59e0b", valor: String(stats.coordinadores), detalle: `${((stats.coordinadores / stats.total) * 100).toFixed(0)}% del personal`, porcentaje: (stats.coordinadores / stats.total) * 100 },
    { etiqueta: "Ubicaciones", icono: "📍", color: "#10b981", valor: String(stats.ubicaciones), detalle: "CDMX, Edo. Méx., Toluca y estados", porcentaje: null },
  ];

  const hijosVisibles = raiz.hijos;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Banner
        icono="🏛️" titulo="Organigrama Operacional"
        subtitulo="Dirección General de Operaciones: subdirecciones, gerencias y coordinaciones. Haz clic en un nodo para desplegarlo"
        pills={[`👥 ${stats.total} personas`, `🗓️ ${new Date().toLocaleDateString("es-MX")}`, "👁️ Solo lectura"]}
      />
      <Kpis items={kpis} />

      <div className="toolbar">
        <input className="input" style={{ maxWidth: 300 }} placeholder="🔎 Buscar persona, puesto o ubicación…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        {q && <span className="resumen-txt"><b>{totalCoincidencias}</b> coincidencia(s)</span>}
        <div className="seg">
          <button onClick={() => setAbiertos(new Set(todosIds))}>⤢ Expandir todo</button>
          <button onClick={() => setAbiertos(new Set())}>⤡ Contraer todo</button>
          <button onClick={() => setReplay((n) => n + 1)} title="Repite la animación de entrada">▶ Reproducir</button>
        </div>
        <span className="toolbar-sp" />
        <div className="seg" aria-label="Zoom">
          <button onClick={() => setZoom((z) => Math.max(0.35, +(z - 0.1).toFixed(2)))} aria-label="Alejar">−</button>
          <button onClick={ajustar} title="Ajustar al ancho">{Math.round(zoom * 100)}%</button>
          <button onClick={() => setZoom((z) => Math.min(1.5, +(z + 0.1).toFixed(2)))} aria-label="Acercar">＋</button>
        </div>
      </div>

      <div className="olegend">
        <span><i style={{ background: "#2563eb" }} /> Dirección General</span>
        <span><i style={{ background: "#0d9488" }} /> Subdirecciones</span>
        <span><i style={{ background: "#64748b" }} /> Equipo de apoyo</span>
        <span><i style={{ background: "linear-gradient(90deg,#8b5cf6,#f59e0b,#10b981,#ef4444)" }} /> Gerencias</span>
        <span className="olegend-hint">Arrastra el lienzo para moverte · clic en una persona para ver su ficha</span>
      </div>

      <div className="oscroll" ref={scrollRef} onMouseDown={bajar} onMouseMove={mover} onMouseUp={soltar} onMouseLeave={soltar}>
        <div className="ozoom" style={{ width: tam.w * zoom, height: tam.h * zoom }}>
          <div className="otree" key={replay} ref={innerRef} style={{ transform: `scale(${zoom})` }}>
            <ul>
              <li className="o-root">
                <Nodo nodo={raiz} abierto expandible={false} onClick={() => raiz.persona && setFicha({ p: raiz.persona, nodo: raiz })} q={q} coincide={raiz.persona && coincideP(raiz.persona)} />
                <ul>
                  {hijosVisibles.map((h, idx) => {
                    const expandible = !!(h.grupos || h.personas);
                    const abierto = estaAbierto(h.id);
                    const coincide = h.persona ? coincideP(h.persona) : false;
                    const hayHijos = !!q && ((h.personas || []).some(coincideP) || (h.grupos || []).some((g) => g.personas.some(coincideP)));
                    return (
                      <li key={h.id} style={{ "--d": `${0.35 + idx * 0.08}s`, "--ac": h.color }}>
                        <Nodo
                          nodo={h} abierto={abierto} expandible={expandible}
                          q={q} coincide={coincide || hayHijos}
                          onClick={() => (expandible ? alternar(h.id) : setFicha({ p: h.persona, nodo: h }))}
                        />
                        {expandible && abierto && (
                          h.grupos ? (
                            <ul className="o-sub">
                              {h.persona && (
                                <li className="o-gerente-chip">
                                  <button className="ofich" style={{ "--ac": h.color }} onClick={() => setFicha({ p: h.persona, nodo: h })}>Ver ficha de la gerencia</button>
                                </li>
                              )}
                              {h.grupos.map((g) => (
                                <li key={g.id} style={{ "--ac": g.color }}>
                                  <GrupoLista grupo={g} abierto={estaAbierto(g.id)} onToggle={() => alternar(g.id)} q={q} coincideP={coincideP} onAbrir={(p) => setFicha({ p, nodo: h })} />
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <ul className="o-sub o-solo">
                              <li style={{ "--ac": h.color }}>
                                <div className="olist" style={{ "--ac": h.color }}>
                                  {h.personas.map((p, i) => <Chip key={p.id} p={p} i={i} q={q} coincide={coincideP(p)} onAbrir={(x) => setFicha({ p: x, nodo: h })} />)}
                                </div>
                              </li>
                            </ul>
                          )
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {ficha && (
        <Modal titulo="Ficha de personal" onClose={() => setFicha(null)}>
          <FichaPersona p={ficha.p} nodo={ficha.nodo} raiz={raiz} />
        </Modal>
      )}
    </div>
  );
}

function FichaPersona({ p, nodo, raiz }) {
  const wa = waLink(p.telefono);
  const tel = formatoTel(p.telefono);
  const dir = p.id === raiz.persona?.id;
  const reporta = dir ? null : nodo?.persona && nodo.persona.id !== p.id && nodo.tipo === "ger" ? `${nodo.persona.nombre} (${nodo.titulo})` : raiz.persona?.nombre ? `${raiz.persona.nombre} (Director)` : null;
  return (
    <div className="ficha">
      <div className="ficha-top">
        <Avatar nombre={p.nombre} tam={72} />
        <div>
          <div className="ficha-n">{p.nombre}</div>
          <div className="ficha-p">{p.puesto}</div>
        </div>
      </div>
      <div className="ficha-g">
        <div><span className="field-label">Área</span><div>🏢 {p.area}</div></div>
        <div><span className="field-label">Ubicación</span><div>📍 {p.ubicacion || "—"}</div></div>
        <div><span className="field-label">Teléfono</span><div>📞 {tel ? <a href={`tel:${p.telefono}`}>{tel}</a> : "—"}</div></div>
        <div><span className="field-label">Reporta a</span><div>👤 {reporta || "—"}</div></div>
      </div>
      {wa && <a className="btn btn-primary" href={wa} target="_blank" rel="noreferrer" style={{ justifySelf: "start" }}>💬 Escribir por WhatsApp</a>}
    </div>
  );
}
