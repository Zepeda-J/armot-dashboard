import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import Banner from "../components/Banner";
import Kpis from "../components/Kpis";
import Modal from "../components/Modal";
import {
  COLORES, actualizar, agregarHijo, agregarNivelSuperior, buscar, buscarCoincidencias, colorDe, construirOrganigramaInicial, contarPersonas, esGrupo, esHoja,
  estadisticas, formatoTel, hijosEnLista, iniciales, mover, nombreNodo, normalizar, normalizarDoc, nuevoId, opcionesPadre, padreDe, quitar, quitarNivelSuperior, waLink,
} from "../lib/organigramaOperacional";

const LS = "armot_organigrama_operacional_v1";

/* ---------------------------------------------------------------- utilidades */
function procesarFoto(archivo) {
  return new Promise((ok, fallo) => {
    if (!/^image\//.test(archivo.type)) return fallo(new Error("Elige una imagen (JPG o PNG)."));
    const url = URL.createObjectURL(archivo);
    const img = new Image();
    img.onload = () => {
      const L = 224;
      const lado = Math.min(img.width, img.height);
      const c = document.createElement("canvas");
      c.width = L; c.height = L;
      c.getContext("2d").drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, L, L);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fallo(new Error("No se pudo leer la imagen.")); };
    img.src = url;
  });
}

function descargar(nombre, texto) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Avatar({ nombre, foto, tam = 36 }) {
  const estilo = { width: tam, height: tam, fontSize: tam * 0.38 };
  if (foto) return <img className="oavatar" src={foto} alt={nombre} style={estilo} />;
  return <span className="oavatar" style={{ ...estilo, background: colorDe(nombre) }} aria-hidden="true">{iniciales(nombre)}</span>;
}

/* ------------------------------------------------------------------ piezas */
function Chip({ p, i, estado, onAbrir }) {
  return (
    <button className={`ochip ${estado}`} style={{ "--i": i }} onClick={() => onAbrir(p.id)} title={`${p.nombre} · ${p.puesto}`}>
      <Avatar nombre={p.nombre} foto={p.foto} tam={28} />
      <span className="ochip-t"><b>{p.nombre}</b><small>{p.puesto}</small></span>
    </button>
  );
}

function Acciones({ edicion, onFicha, onEditar, onAgregar }) {
  return (
    <span className="onode-act">
      <button type="button" title="Ver ficha" aria-label="Ver ficha" onClick={onFicha}>ⓘ</button>
      {edicion && <button type="button" title="Editar" aria-label="Editar" onClick={onEditar}>✏️</button>}
      {edicion && <button type="button" title="Agregar integrante o grupo" aria-label="Agregar" onClick={onAgregar}>＋</button>}
    </span>
  );
}

/** Tarjeta de un nodo (persona o grupo). */
function Nodo({ nodo, color, abierto, expandible, onClick, estado, edicion, acciones, raiz }) {
  const grupo = esGrupo(nodo);
  const total = contarPersonas(nodo);
  const cls = estado === "hit" ? "hit" : estado === "dim" ? "dim" : "";
  if (grupo) {
    return (
      <div className={`onode-w ${cls}`} style={{ "--ac": color }}>
        <button type="button" className={`ogrp ${abierto ? "open" : ""}`} onClick={onClick} aria-expanded={expandible ? abierto : undefined}>
          <span aria-hidden="true">{nodo.icono || "📁"}</span>
          <b>{nodo.titulo}</b>
          <span className="onode-n">{total}</span>
          {expandible && <span className="onode-chev" aria-hidden="true">▾</span>}
        </button>
        <Acciones edicion={edicion} {...acciones} />
      </div>
    );
  }
  const r = raiz;
  return (
    <div className={`onode-w ${r ? "root" : ""} ${cls}`} style={{ "--ac": color }}>
      <button type="button" className={`onode ${r ? "root" : ""} ${expandible ? "exp" : ""} ${abierto ? "open" : ""} ${estado === "hit" ? "hit" : ""}`} onClick={onClick} aria-expanded={expandible ? abierto : undefined}>
        <span className="onode-et">
          {nodo.etiqueta || (expandible ? "Responsable" : "Integrante")}
          {expandible && !r && <span className="onode-n" title="Integrantes en su equipo">{total}</span>}
        </span>
        <span className="onode-main">
          <Avatar nombre={nodo.nombre} foto={nodo.foto} tam={r ? 46 : 38} />
          <span className="onode-t">
            <b>{nodo.nombre}</b>
            <small>{nodo.titulo || nodo.puesto}</small>
            {nodo.titulo && nodo.puesto && <small className="onode-puesto">{nodo.puesto}</small>}
          </span>
        </span>
        {expandible && <span className="onode-chev" aria-hidden="true">▾</span>}
      </button>
      <Acciones edicion={edicion} {...acciones} />
    </div>
  );
}

/** Una rama del árbol: su tarjeta y, si está abierta, sus hijos (como lista compacta o como sub‑árbol). */
function Rama({ nodo, colorPadre, idx, ctx }) {
  const color = nodo.color || colorPadre;
  const expandible = nodo.hijos.length > 0;
  const abierto = ctx.abierto(nodo.id);
  const estado = ctx.estado(nodo.id);
  return (
    <li style={{ "--d": `${0.3 + idx * 0.07}s`, "--ac": color }}>
      <Nodo
        nodo={nodo} color={color} abierto={abierto} expandible={expandible} estado={estado} edicion={ctx.edicion}
        onClick={() => (expandible ? ctx.alternar(nodo.id) : ctx.abrirFicha(nodo.id))}
        acciones={{ onFicha: () => ctx.abrirFicha(nodo.id), onEditar: () => ctx.editar(nodo.id), onAgregar: () => ctx.agregar(nodo.id) }}
      />
      {expandible && abierto && (
        hijosEnLista(nodo) ? (
          <div className="olist" style={{ "--ac": color }}>
            {nodo.hijos.map((h, i) => <Chip key={h.id} p={h} i={i} estado={ctx.q ? (ctx.golpes.has(h.id) ? "hit" : "dim") : ""} onAbrir={ctx.abrirFicha} />)}
          </div>
        ) : (
          <ul className="o-sub">
            {nodo.hijos.map((h, i) => <Rama key={h.id} nodo={h} colorPadre={color} idx={i} ctx={ctx} />)}
          </ul>
        )
      )}
    </li>
  );
}

/* ------------------------------------------------------------------ formularios */
function FormNodo({ raiz, modo, nodo, padreInicial, onGuardar, onCancelar }) {
  const nuevo = modo === "nuevo";
  const padre = nuevo ? buscar(raiz, padreInicial) : null;
  const esRaiz = !nuevo && nodo.id === raiz.id;
  const [v, setV] = useState(() => nuevo
    ? { kind: "persona", nombre: "", puesto: "", titulo: "", etiqueta: "", ubicacion: padre && !esGrupo(padre) ? padre.ubicacion || "" : "", telefono: "", foto: "", color: "", icono: "📁", padreId: padreInicial }
    : { kind: nodo.kind, nombre: nodo.nombre || "", puesto: nodo.puesto || "", titulo: nodo.titulo || "", etiqueta: nodo.etiqueta || "", ubicacion: nodo.ubicacion || "", telefono: nodo.telefono || "", foto: nodo.foto || "", color: nodo.color || "", icono: nodo.icono || "📁", padreId: padreDe(raiz, nodo.id)?.id || "" });
  const [err, setErr] = useState("");
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));
  const grupo = v.kind === "grupo";
  const padres = useMemo(() => opcionesPadre(raiz, nuevo ? null : nodo.id), [raiz, nuevo, nodo]);

  async function subirFoto(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr("");
    try { set("foto", await procesarFoto(f)); } catch (x) { setErr(x.message); }
    e.target.value = "";
  }

  function enviar() {
    if (grupo ? !v.titulo.trim() : !v.nombre.trim()) return setErr(grupo ? "Escribe el nombre del grupo." : "Escribe el nombre de la persona.");
    onGuardar({ ...v, nombre: v.nombre.trim(), titulo: v.titulo.trim(), etiqueta: (v.etiqueta || "").trim(), puesto: v.puesto.trim(), ubicacion: v.ubicacion.trim(), telefono: v.telefono.replace(/\D/g, "") });
  }

  return (
    <div className="form-modal">
      {nuevo && (
        <div className="seg" style={{ justifySelf: "start", marginBottom: 12 }}>
          <button className={!grupo ? "on" : ""} onClick={() => set("kind", "persona")}>👤 Persona</button>
          <button className={grupo ? "on" : ""} onClick={() => set("kind", "grupo")}>📁 Grupo (equipo / ubicación)</button>
        </div>
      )}
      <div className="form-grid">
        {grupo ? (
          <>
            <label className="field"><span className="field-label">Nombre del grupo *</span><input className="input" value={v.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej. Puebla" /></label>
            <label className="field"><span className="field-label">Ícono (emoji)</span><input className="input" value={v.icono} onChange={(e) => set("icono", e.target.value)} maxLength={4} /></label>
          </>
        ) : (
          <>
            <label className="field"><span className="field-label">Nombre completo *</span><input className="input" value={v.nombre} onChange={(e) => set("nombre", e.target.value)} /></label>
            <label className="field"><span className="field-label">Puesto</span><input className="input" value={v.puesto} onChange={(e) => set("puesto", e.target.value)} /></label>
            <label className="field"><span className="field-label">Unidad que dirige (opcional)</span><input className="input" value={v.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej. Gerencia CDMX" /></label>
            <label className="field"><span className="field-label">Etiqueta sobre la tarjeta (opcional)</span><input className="input" value={v.etiqueta} onChange={(e) => set("etiqueta", e.target.value)} placeholder="Ej. Dirección General" /></label>
            <label className="field"><span className="field-label">Ubicación</span><input className="input" value={v.ubicacion} onChange={(e) => set("ubicacion", e.target.value)} /></label>
            <label className="field"><span className="field-label">Teléfono (10 dígitos)</span><input className="input" value={v.telefono} onChange={(e) => set("telefono", e.target.value)} inputMode="tel" /></label>
          </>
        )}
        {!esRaiz && (
          <label className="field"><span className="field-label">Reporta a</span>
            <select className="select" value={v.padreId} onChange={(e) => set("padreId", e.target.value)}>
              {padres.map((o) => <option key={o.id} value={o.id}>{o.etiqueta}</option>)}
            </select></label>
        )}
        <label className="field"><span className="field-label">Color de la rama</span>
          <select className="select" value={v.color} onChange={(e) => set("color", e.target.value)}>
            <option value="">Heredar del superior</option>
            {COLORES.map((c) => <option key={c.valor} value={c.valor}>{c.nombre}</option>)}
          </select></label>
        {!grupo && (
          <div className="field" style={{ gridColumn: "1 / -1" }}>
            <span className="field-label">Foto · se recorta cuadrada y se reduce automáticamente</span>
            <div className="ofoto-fila">
              <Avatar nombre={v.nombre || "?"} foto={v.foto} tam={56} />
              <input className="input" type="file" accept="image/*" onChange={subirFoto} />
              {v.foto && <button type="button" className="btn" onClick={() => set("foto", "")}>Quitar foto</button>}
            </div>
          </div>
        )}
      </div>
      {err && <div className="error-msg">{err}</div>}
      <div className="form-actions">
        <button className="btn" onClick={onCancelar}>Cancelar</button>
        <button className="btn btn-primary" onClick={enviar}>💾 {nuevo ? "Agregar" : "Guardar"}</button>
      </div>
    </div>
  );
}

/** Alta de un nivel por encima de lo que hay hoy (más ramas al mismo nivel que la raíz actual). */
function FormSuperior({ raiz, onGuardar, onCancelar }) {
  const [v, setV] = useState({ nombre: "", puesto: "", titulo: "", etiqueta: "", ramas: "" });
  const [err, setErr] = useState("");
  const set = (k, val) => setV((p) => ({ ...p, [k]: val }));
  function enviar() {
    if (!v.nombre.trim()) return setErr("Escribe el nombre de la persona (o «Por asignar» si aún no se define).");
    onGuardar({ nombre: v.nombre.trim(), puesto: v.puesto.trim(), titulo: v.titulo.trim(), etiqueta: v.etiqueta.trim(), ramas: v.ramas.split("\n").map((r) => r.trim()).filter(Boolean) });
  }
  return (
    <div className="form-modal">
      <p className="nota" style={{ margin: "0 0 12px" }}>
        Se agrega un nivel por encima de <b>{nombreNodo(raiz)}</b>. Después puedes sumar más ramas con ＋ en la tarjeta nueva.
      </p>
      <div className="form-grid">
        <label className="field"><span className="field-label">Nombre completo *</span><input className="input" value={v.nombre} onChange={(e) => set("nombre", e.target.value)} placeholder="Ej. Por asignar" autoFocus /></label>
        <label className="field"><span className="field-label">Puesto</span><input className="input" value={v.puesto} onChange={(e) => set("puesto", e.target.value)} placeholder="Ej. Director General" /></label>
        <label className="field"><span className="field-label">Unidad que dirige (opcional)</span><input className="input" value={v.titulo} onChange={(e) => set("titulo", e.target.value)} placeholder="Ej. Dirección Corporativa" /></label>
        <label className="field"><span className="field-label">Etiqueta sobre la tarjeta (opcional)</span><input className="input" value={v.etiqueta} onChange={(e) => set("etiqueta", e.target.value)} placeholder="Ej. Dirección General" /></label>
        <label className="field" style={{ gridColumn: "1 / -1" }}>
          <span className="field-label">Otras ramas al mismo nivel que {nombreNodo(raiz)} (una por línea, opcional)</span>
          <textarea className="input" rows={4} style={{ resize: "vertical", fontFamily: "inherit" }} value={v.ramas} onChange={(e) => set("ramas", e.target.value)} placeholder={"Ej.\nAdministración y Finanzas\nJurídico"} />
        </label>
      </div>
      {err && <div className="error-msg">{err}</div>}
      <div className="form-actions">
        <button className="btn" onClick={onCancelar}>Cancelar</button>
        <button className="btn btn-primary" onClick={enviar}>💾 Agregar nivel</button>
      </div>
    </div>
  );
}

function Ficha({ raiz, nodo, edicion, onEditar, onAgregar, onEliminar, onQuitarNivel }) {
  const grupo = esGrupo(nodo);
  const padre = padreDe(raiz, nodo.id);
  const wa = waLink(nodo.telefono);
  const tel = formatoTel(nodo.telefono);
  const equipo = contarPersonas(nodo);
  return (
    <div className="ficha">
      <div className="ficha-top">
        {grupo ? <span className="oavatar oicon" style={{ width: 72, height: 72, fontSize: 30 }}>{nodo.icono || "📁"}</span> : <Avatar nombre={nodo.nombre} foto={nodo.foto} tam={72} />}
        <div>
          <div className="ficha-n">{nombreNodo(nodo)}</div>
          <div className="ficha-p">{grupo ? "Grupo" : nodo.puesto}{!grupo && nodo.titulo ? ` · ${nodo.titulo}` : ""}</div>
        </div>
      </div>
      <div className="ficha-g">
        {!grupo && <div><span className="field-label">Área</span><div>🏢 {nodo.area || "—"}</div></div>}
        {!grupo && <div><span className="field-label">Ubicación</span><div>📍 {nodo.ubicacion || "—"}</div></div>}
        {!grupo && <div><span className="field-label">Teléfono</span><div>📞 {tel ? <a href={`tel:${nodo.telefono}`}>{tel}</a> : "—"}</div></div>}
        <div><span className="field-label">Reporta a</span><div>👤 {padre ? nombreNodo(padre) : "—"}</div></div>
        <div><span className="field-label">Personas en su equipo</span><div>👥 {equipo}</div></div>
      </div>
      <div className="form-actions" style={{ justifyContent: "flex-start", flexWrap: "wrap" }}>
        {wa && <a className="btn btn-primary" href={wa} target="_blank" rel="noreferrer">💬 WhatsApp</a>}
        {edicion && <button className="btn" onClick={onEditar}>✏️ Editar</button>}
        {edicion && <button className="btn" onClick={onAgregar}>＋ Agregar a su equipo</button>}
        {edicion && nodo.id !== raiz.id && <button className="btn" style={{ color: "var(--red)" }} onClick={onEliminar}>🗑️ Eliminar</button>}
        {edicion && nodo.id === raiz.id && raiz.hijos.length === 1 && <button className="btn" onClick={onQuitarNivel} title="La única rama pasa a ser el nivel más alto">⬇ Quitar este nivel</button>}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ pestaña */
export default function OrganigramaOperacional({ soloLectura }) {
  const [raiz, setRaiz] = useState(null);
  const [guardado, setGuardado] = useState("inicial"); // inicial | nube | local | guardando
  const [aviso, setAviso] = useState("");
  const [sucio, setSucio] = useState(false);
  const [edicion, setEdicion] = useState(false);
  const [modal, setModal] = useState(null); // { tipo: "ficha"|"form", id, modo, padreId }
  const [abiertos, setAbiertos] = useState(() => new Set());
  const [busqueda, setBusqueda] = useState("");
  const [zoom, setZoom] = useState(1);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const [replay, setReplay] = useState(0);
  const [pantalla, setPantalla] = useState(false);
  const contRef = useRef(null);
  const scrollRef = useRef(null);
  const innerRef = useRef(null);
  const arrastre = useRef(null);
  const importRef = useRef(null);
  const cargado = !!raiz;
  const puedeEditar = !soloLectura;

  /* ---- carga: nube → navegador → organigrama inicial ---- */
  useEffect(() => {
    let vivo = true;
    (async () => {
      let doc = null;
      let origen = "inicial";
      try {
        const r = await api.organigrama();
        if (r.doc?.raiz) { doc = normalizarDoc(r.doc.raiz); origen = "nube"; }
      } catch { /* sin backend o sin Supabase: se usa el navegador */ }
      if (!doc) {
        try {
          const l = JSON.parse(localStorage.getItem(LS) || "null");
          if (l?.raiz) { doc = normalizarDoc(l.raiz); origen = "local"; }
        } catch { /* sin almacenamiento */ }
      }
      if (!doc) doc = construirOrganigramaInicial();
      if (vivo) { setRaiz(doc); setGuardado(origen); }
    })();
    return () => { vivo = false; };
  }, []);

  /* ---- guardado automático (con pausa) tras cada cambio ---- */
  useEffect(() => {
    if (!sucio || !raiz) return undefined;
    setGuardado("guardando");
    const t = setTimeout(async () => {
      try { localStorage.setItem(LS, JSON.stringify({ raiz })); } catch { /* cuota llena */ }
      try {
        await api.guardarOrganigrama({ raiz });
        setGuardado("nube"); setAviso("");
      } catch (e) {
        setGuardado("local");
        setAviso(`No se pudo guardar en la nube (${e.message}). Quedó guardado solo en este navegador.`);
      }
      setSucio(false);
    }, 900);
    return () => clearTimeout(t);
  }, [raiz, sucio]);

  const cambiar = useCallback((fn) => { setRaiz((r) => fn(r)); setSucio(true); }, []);

  /* ---- búsqueda y apertura de ramas ---- */
  const q = normalizar(busqueda);
  const { golpes, abrir } = useMemo(() => (raiz ? buscarCoincidencias(raiz, q) : { golpes: new Set(), abrir: new Set() }), [raiz, q]);
  const estaAbierto = useCallback((id) => abiertos.has(id) || abrir.has(id), [abiertos, abrir]);
  const alternar = useCallback((id) => setAbiertos((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }), []);
  const idsExpandibles = useMemo(() => {
    const ids = [];
    (function rec(n) { if (n.hijos.length) ids.push(n.id); n.hijos.forEach(rec); })(raiz || { hijos: [] });
    return ids;
  }, [raiz]);

  const stats = useMemo(() => (raiz ? estadisticas(raiz) : null), [raiz]);

  /* ---- zoom, ajuste y arrastre ---- */
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el) return undefined;
    const medir = () => setTam({ w: el.offsetWidth, h: el.offsetHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cargado, replay]);

  const ajustar = useCallback(() => {
    const c = scrollRef.current;
    if (!c || !tam.w) return;
    const anchoOk = (c.clientWidth - 32) / tam.w;
    const altoOk = (c.clientHeight - 32) / tam.h;
    const z = pantalla ? Math.min(anchoOk, altoOk, 1.8) : Math.min(anchoOk, 1);
    setZoom(Math.max(0.3, +z.toFixed(2)));
    c.scrollTo({ left: 0, top: 0, behavior: "smooth" });
  }, [tam.w, tam.h, pantalla]);

  const ajustarRef = useRef(null);
  ajustarRef.current = ajustar;
  const ajustado = useRef(false);
  useEffect(() => {
    if (!ajustado.current && tam.w) { ajustado.current = true; ajustar(); }
  }, [tam.w, ajustar]);

  function bajar(e) {
    if (e.target.closest("button, a, input, select")) return;
    const c = scrollRef.current;
    arrastre.current = { x: e.clientX, y: e.clientY, l: c.scrollLeft, t: c.scrollTop };
    c.classList.add("grabbing");
  }
  function mover_(e) {
    const a = arrastre.current;
    if (!a) return;
    scrollRef.current.scrollLeft = a.l - (e.clientX - a.x);
    scrollRef.current.scrollTop = a.t - (e.clientY - a.y);
  }
  function soltar() { arrastre.current = null; scrollRef.current?.classList.remove("grabbing"); }

  /* ---- pantalla completa (real si el navegador lo permite; si no, a pantalla del navegador) ---- */
  function salirPantalla() {
    setPantalla(false);
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  }
  function alternarPantalla() {
    if (pantalla) return salirPantalla();
    setPantalla(true);
    contRef.current?.requestFullscreen?.().catch(() => {});
  }
  useEffect(() => {
    const cambio = () => { if (!document.fullscreenElement) setPantalla(false); };
    document.addEventListener("fullscreenchange", cambio);
    return () => document.removeEventListener("fullscreenchange", cambio);
  }, []);
  useEffect(() => {
    if (!pantalla || modal) return undefined;
    const tecla = (e) => e.key === "Escape" && salirPantalla();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [pantalla, modal]);
  useEffect(() => {
    const t = setTimeout(ajustar, 400); // espera a que el navegador termine de cambiar el tamaño
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pantalla]);

  /* ---- acciones de edición ---- */
  const abrirFicha = useCallback((id) => setModal({ tipo: "ficha", id }), []);
  const editar = useCallback((id) => setModal({ tipo: "form", modo: "editar", id }), []);
  const agregar = useCallback((id) => setModal({ tipo: "form", modo: "nuevo", padreId: id }), []);

  function guardarForm(v) {
    const campos = v.kind === "grupo"
      ? { titulo: v.titulo, icono: v.icono || "📁", color: v.color }
      : { nombre: v.nombre, puesto: v.puesto, titulo: v.titulo, etiqueta: v.etiqueta, ubicacion: v.ubicacion, telefono: v.telefono, foto: v.foto, color: v.color };
    if (modal.modo === "nuevo") {
      const padre = buscar(raiz, v.padreId);
      const nodo = { id: nuevoId(), kind: v.kind, etiqueta: "", area: padre?.area || raiz.area || "", hijos: [], ...campos };
      cambiar((r) => agregarHijo(r, v.padreId, nodo));
      setAbiertos((p) => new Set(p).add(v.padreId));
    } else {
      const actual = padreDe(raiz, modal.id);
      cambiar((r) => {
        let n = actualizar(r, modal.id, (x) => ({ ...x, ...campos }));
        if (actual && v.padreId && v.padreId !== actual.id) n = mover(n, modal.id, v.padreId);
        return n;
      });
      if (v.padreId) setAbiertos((p) => new Set(p).add(v.padreId));
    }
    setModal(null);
  }

  function guardarSuperior(v) {
    const anteriorId = raiz.id;
    cambiar((r) => agregarNivelSuperior(r, v, v.ramas));
    setAbiertos((p) => new Set(p).add(anteriorId));
    setModal(null);
    setTimeout(() => ajustarRef.current?.(), 600); // el árbol creció: se vuelve a ajustar a la pantalla
  }

  function quitarNivel() {
    if (raiz.hijos.length !== 1) return;
    if (!window.confirm(`¿Quitar el nivel "${nombreNodo(raiz)}"?\n\n${nombreNodo(raiz.hijos[0])} pasará a ser el nivel más alto.`)) return;
    cambiar((r) => quitarNivelSuperior(r));
    setModal(null);
  }

  function eliminar(id) {
    const n = buscar(raiz, id);
    if (!n || id === raiz.id) return;
    const equipo = contarPersonas(n);
    const msg = `¿Eliminar a "${nombreNodo(n)}" del organigrama?` + (equipo ? `\n\nTambién se quitarán las ${equipo} persona(s) que dependen de ahí. Si solo quieres cambiarlas de lugar, usa "Editar → Reporta a".` : "");
    if (!window.confirm(msg)) return;
    cambiar((r) => quitar(r, id));
    setModal(null);
  }

  function exportar() {
    descargar(`organigrama-operacional-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ version: 1, raiz }, null, 2));
  }
  async function importar(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const doc = normalizarDoc(JSON.parse(await f.text()).raiz);
      if (!doc) throw new Error("formato inválido");
      if (!window.confirm("Se reemplazará el organigrama actual por el del archivo. ¿Continuar?")) return;
      cambiar(() => doc);
      setAbiertos(new Set());
    } catch (x) {
      setAviso(`No se pudo importar el archivo: ${x.message}.`);
    }
  }
  function restablecer() {
    if (!window.confirm("Se descartarán todos los cambios y fotos y se volverá al organigrama inicial. ¿Continuar?")) return;
    cambiar(() => construirOrganigramaInicial());
    setAbiertos(new Set());
  }

  /* ---- render ---- */
  if (!cargado) {
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <Banner icono="🏛️" titulo="Organigrama Operacional" subtitulo="Cargando organigrama…" />
        <div className="aviso">Cargando información…</div>
      </div>
    );
  }

  const ctx = {
    q, golpes, edicion, alternar, abrirFicha, editar, agregar,
    abierto: estaAbierto,
    estado: (id) => (!q ? "" : golpes.has(id) ? "hit" : abrir.has(id) ? "" : "dim"),
  };

  const kpis = [
    { etiqueta: "Personal operativo", icono: "👥", color: "#2563eb", valor: String(stats.total), detalle: "personas en el organigrama", porcentaje: null },
    { etiqueta: "Gerencias", icono: "🏢", color: "#8b5cf6", valor: String(stats.gerencias), detalle: "con equipo a su cargo", porcentaje: null },
    { etiqueta: "Subdirecciones", icono: "🧑‍💼", color: "#0d9488", valor: String(stats.subdirecciones), detalle: "bajo la Dirección General", porcentaje: null },
    { etiqueta: "Coordinadores", icono: "🧭", color: "#f59e0b", valor: String(stats.coordinadores), detalle: `${stats.total ? ((stats.coordinadores / stats.total) * 100).toFixed(0) : 0}% del personal`, porcentaje: stats.total ? (stats.coordinadores / stats.total) * 100 : 0 },
    { etiqueta: "Ubicaciones", icono: "📍", color: "#10b981", valor: String(stats.ubicaciones), detalle: "sedes distintas", porcentaje: null },
  ];
  const ESTADO = { inicial: "📄 Versión inicial", nube: "☁️ Guardado en la nube", local: "💾 Solo en este navegador", guardando: "⏳ Guardando…" };
  const modalNodo = modal?.id ? buscar(raiz, modal.id) : null;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Banner
        icono="🏛️" titulo="Organigrama Operacional"
        subtitulo={raiz.id === "dir" ? "Dirección General de Operaciones: subdirecciones, gerencias y equipos. Haz clic en un nodo para desplegarlo" : "Niveles superiores, Dirección General de Operaciones, subdirecciones, gerencias y equipos. Haz clic en un nodo para desplegarlo"}
        pills={[`👥 ${stats.total} personas`, `🗓️ ${new Date().toLocaleDateString("es-MX")}`, ESTADO[guardado], ...(soloLectura ? ["👁️ Solo lectura"] : [])]}
      />
      <Kpis items={kpis} />
      {aviso && <div className="nota" onClick={() => setAviso("")}>{aviso} <span style={{ opacity: 0.6 }}>(clic para cerrar)</span></div>}

      <div ref={contRef} className={`ocont ${pantalla ? "opres" : ""}`}>
        {pantalla && (
          <div className="opres-head">
            <b>🏛️ Organigrama Operacional</b>
            <span>{stats.total} personas · {ESTADO[guardado]}</span>
          </div>
        )}
        <div className="toolbar">
          <input className="input" style={{ maxWidth: 280 }} placeholder="🔎 Buscar persona, puesto o ubicación…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
          {q && <span className="resumen-txt"><b>{golpes.size}</b> coincidencia(s)</span>}
          <div className="seg">
            <button onClick={() => setAbiertos(new Set(idsExpandibles))}>⤢ Expandir todo</button>
            <button onClick={() => setAbiertos(new Set())}>⤡ Contraer todo</button>
            <button onClick={() => setReplay((n) => n + 1)} title="Repite la animación de entrada">▶ Reproducir</button>
          </div>
          {puedeEditar && (
            <div className="seg">
              <button className={edicion ? "on" : ""} onClick={() => setEdicion((v) => !v)}>✏️ {edicion ? "Terminar edición" : "Editar organigrama"}</button>
            </div>
          )}
          {puedeEditar && edicion && (
            <div className="seg">
              <button onClick={() => setModal({ tipo: "superior" })} title="Agrega un nivel por encima de lo que hay hoy">⬆ Agregar nivel superior</button>
              <button onClick={exportar} title="Descarga una copia del organigrama (con fotos)">⬇️ Exportar</button>
              <button onClick={() => importRef.current?.click()}>⬆️ Importar</button>
              <button onClick={restablecer} style={{ color: "var(--red)" }}>↺ Restablecer</button>
              <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={importar} />
            </div>
          )}
          <span className="toolbar-sp" />
          <div className="seg" aria-label="Zoom">
            <button onClick={() => setZoom((z) => Math.max(0.3, +(z - 0.1).toFixed(2)))} aria-label="Alejar">−</button>
            <button onClick={ajustar} title="Ajustar a la pantalla">{Math.round(zoom * 100)}%</button>
            <button onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.1).toFixed(2)))} aria-label="Acercar">＋</button>
          </div>
          <button className="btn btn-primary" onClick={alternarPantalla}>{pantalla ? "✕ Salir de pantalla completa" : "⛶ Pantalla completa"}</button>
        </div>

        <div className="olegend">
          <span><i style={{ background: "#2563eb" }} /> Dirección General</span>
          <span><i style={{ background: "#0d9488" }} /> Subdirecciones</span>
          <span><i style={{ background: "#64748b" }} /> Equipo de apoyo</span>
          <span><i style={{ background: "linear-gradient(90deg,#8b5cf6,#f59e0b,#10b981,#ef4444)" }} /> Gerencias</span>
          {edicion && <span className="olegend-edit">✏️ Modo edición: usa ✏️ para editar y ＋ para agregar en cada tarjeta</span>}
          <span className="olegend-hint">Arrastra el lienzo para moverte · ⓘ abre la ficha</span>
        </div>

        <div className="oscroll" ref={scrollRef} onMouseDown={bajar} onMouseMove={mover_} onMouseUp={soltar} onMouseLeave={soltar}>
          <div className="ozoom" style={{ width: tam.w * zoom, height: tam.h * zoom }}>
            <div className="otree" key={replay} ref={innerRef} style={{ transform: `scale(${zoom})` }}>
              <ul>
                <li className="o-root">
                  <Nodo
                    nodo={raiz} color={raiz.color || "#2563eb"} abierto expandible={false} raiz edicion={edicion}
                    estado={ctx.estado(raiz.id)} onClick={() => abrirFicha(raiz.id)}
                    acciones={{ onFicha: () => abrirFicha(raiz.id), onEditar: () => editar(raiz.id), onAgregar: () => agregar(raiz.id) }}
                  />
                  {raiz.hijos.length > 0 && (
                    <ul>
                      {raiz.hijos.map((h, i) => <Rama key={h.id} nodo={h} colorPadre={raiz.color || "#2563eb"} idx={i} ctx={ctx} />)}
                    </ul>
                  )}
                </li>
              </ul>
            </div>
          </div>
        </div>

        {modal?.tipo === "ficha" && modalNodo && (
          <Modal titulo={esGrupo(modalNodo) ? "Ficha del grupo" : "Ficha de personal"} onClose={() => setModal(null)}>
            <Ficha
              raiz={raiz} nodo={modalNodo} edicion={edicion && puedeEditar}
              onEditar={() => editar(modalNodo.id)} onAgregar={() => agregar(modalNodo.id)} onEliminar={() => eliminar(modalNodo.id)} onQuitarNivel={quitarNivel}
            />
          </Modal>
        )}
        {modal?.tipo === "superior" && (
          <Modal titulo="⬆ Agregar nivel superior" onClose={() => setModal(null)}>
            <FormSuperior raiz={raiz} onGuardar={guardarSuperior} onCancelar={() => setModal(null)} />
          </Modal>
        )}
        {modal?.tipo === "form" && (modal.modo === "nuevo" || modalNodo) && (
          <Modal titulo={modal.modo === "nuevo" ? "➕ Agregar al organigrama" : "✏️ Editar"} onClose={() => setModal(null)}>
            <FormNodo raiz={raiz} modo={modal.modo} nodo={modalNodo} padreInicial={modal.padreId} onGuardar={guardarForm} onCancelar={() => setModal(null)} />
            {modal.modo === "editar" && modalNodo?.id !== raiz.id && (
              <div style={{ marginTop: 12 }}>
                <button className="btn" style={{ color: "var(--red)" }} onClick={() => eliminar(modalNodo.id)}>🗑️ Eliminar del organigrama</button>
              </div>
            )}
          </Modal>
        )}
      </div>
    </div>
  );
}
