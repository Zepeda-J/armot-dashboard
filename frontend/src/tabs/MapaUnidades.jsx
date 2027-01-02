import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import Banner from "../components/Banner";
import Modal from "../components/Modal";
import { conDomicilios } from "../lib/domicilios";
import Visitas from "../components/Visitas";
import ModoCampo from "../components/ModoCampo";
import RutaMunicipios from "../components/RutaMunicipios";
import MapaOSM from "../components/MapaOSM";
import MultiSelect from "../components/MultiSelect";
import ResumenMunicipios, { contarPorMunicipio } from "../components/ResumenMunicipios";
import { cargarLimites, ubicar } from "../lib/municipios";
import MapasEstados from "../components/MapasEstados";
import { compararPlanes } from "../lib/planEquipos";
import { calcularRuta, conDistancia, enlaceGoogleRuta, fmtKm, fmtTiempo, horario, leerArchivoUnidades, optimizarOrden, textoRuta } from "../lib/unidades";
import "./mapa-unidades.css";

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const POR_PAGINA = 60;

function descargarCsv(nombre, filas) {
  // Un texto que empieza con = + - @ se anteponía como fórmula en Excel: se neutraliza con una comilla.
  const esc = (v) => { let t = String(v ?? ""); if (/^[=+\-@\t\r]/.test(t) && !/^-?\d+(\.\d+)?$/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  const csv = "﻿" + filas.map((f) => f.map(esc).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

// Rectángulo aproximado de México: fuera de él casi siempre hay un error de captura (latitud/longitud invertidas o sin signo).
const enMexico = (u) => u.latitud >= 14 && u.latitud <= 33 && u.longitud >= -119 && u.longitud <= -86;

function bajarPlantilla() {
  descargarCsv("plantilla_servicio.csv", [
    ["CLUES", "NOMBRE Y/O DENOMINACIÓN DE LA UNIDAD", "Estado", "Municipio", "Operarios", "Latitud", "Longitud", "Hora de apertura", "Hora de Cierre"],
    ["MCIMB000016", "CSU ACAMBAY", "Estado de Mexico", "ACAMBAY DE RUIZ CASTAÑEDA", 4, 19.9547483, -99.8429803, "08:00", "22:00"],
  ]);
}

function CargaUnidades({ onCerrar, onListo }) {
  const [lecturas, setLecturas] = useState([]);
  const [modo, setModo] = useState("agregar");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function elegir(e) {
    const archivos = [...(e.target.files || [])];
    e.target.value = "";
    setError("");
    for (const f of archivos) {
      try {
        const r = await leerArchivoUnidades(f);
        if (r.error) { setError(`${f.name}: ${r.error}`); continue; }
        const servicio = f.name.replace(/\.(xlsx|csv)$/i, "").replace(/_/g, " ").trim();
        setLecturas((l) => [...l.filter((x) => x.nombre !== f.name), { ...r, nombre: f.name, servicio }]);
      } catch (x) { setError(`${f.name}: ${x.message}`); }
    }
  }
  const filas = lecturas.flatMap((l) => l.unidades.map((u) => ({ ...u, servicio: l.servicio.trim() })));
  async function subir() {
    setEnviando(true); setError("");
    try {
      const r = await api.importarUnidades(filas, modo);
      onListo(`${r.guardadas} unidad(es) guardadas${r.descartadas ? `, ${r.descartadas} descartada(s)` : ""}.${r.totalFueraDeMexico ? ` ⚠️ ${r.totalFueraDeMexico} quedaron con coordenadas fuera de México; revísalas.` : ""}`);
      onCerrar();
    } catch (x) { setError(x.message); setEnviando(false); }
  }
  return (
    <Modal titulo="⬆️ Cargar unidades" onClose={onCerrar}>
      <div className="form-modal">
        <p className="nota" style={{ margin: 0 }}>
          Uno o varios archivos Excel (.xlsx) o CSV; cada archivo es un <b>servicio</b> y se leen todas sus hojas. Columnas:
          <b> CLUES, NOMBRE Y/O DENOMINACIÓN DE LA UNIDAD, Estado, Municipio, Operarios, Latitud, Longitud, Hora de apertura, Hora de Cierre</b>.
        </p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <input className="input" style={{ flex: 1, minWidth: 200 }} type="file" multiple accept=".xlsx,.csv,text/csv" onChange={elegir} />
          <button type="button" className="btn" onClick={bajarPlantilla}>⬇ Plantilla CSV</button>
        </div>
        {lecturas.map((l, i) => (
          <div key={l.nombre} className="nota">
            <label className="field"><span className="field-label">Nombre del servicio ({l.nombre})</span>
              <input className="input" maxLength={120} value={l.servicio} onChange={(e) => setLecturas((x) => x.map((y, j) => (j === i ? { ...y, servicio: e.target.value } : y)))} /></label>
            {l.unidades.length} unidades: {l.hojas.join(", ")}.
            {l.descartadas ? ` ${l.descartadas} fila(s) sin coordenadas o clave se omitirán.` : ""}
            {l.omitidas.length ? ` Hojas no leídas: ${l.omitidas.join(", ")}.` : ""}
            {l.unidades.some((u) => !enMexico(u)) ? ` ⚠️ Fuera de México: ${l.unidades.filter((u) => !enMexico(u)).slice(0, 5).map((u) => u.clave).join(", ")}.` : ""}
          </div>
        ))}
        {lecturas.length > 0 && (
          <label className="field"><span className="field-label">¿Qué hacer con las unidades que ya existen?</span>
            <select className="select" value={modo} onChange={(e) => setModo(e.target.value)}>
              <option value="agregar">Agregar y actualizar (conserva los demás servicios)</option>
              <option value="reemplazar">Borrar todo y dejar solo estos archivos</option>
            </select></label>
        )}
        {error && <div className="error-msg">{error}</div>}
        <div className="form-actions">
          <button className="btn" onClick={onCerrar} disabled={enviando}>Cancelar</button>
          <button className="btn btn-primary" onClick={subir} disabled={!filas.length || lecturas.some((l) => !l.servicio.trim()) || enviando}>{enviando ? "Guardando…" : "💾 Guardar unidades"}</button>
        </div>
      </div>
    </Modal>
  );
}

const RUTAS_KEY = "armot_rutas_unidades";
const leerRutasGuardadas = () => { try { return JSON.parse(localStorage.getItem(RUTAS_KEY) || "[]"); } catch { return []; } };

function EditarUnidad({ unidad, onCerrar, onGuardado, onEliminado }) {
  const [v, setV] = useState({ denominacion: unidad.denominacion, region: unidad.region, latitud: String(unidad.latitud), longitud: String(unidad.longitud), enlace: unidad.enlace || "", esHospital: unidad.esHospital });
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const set = (k, x) => setV((p) => ({ ...p, [k]: x }));
  async function guardar() {
    setOcupado(true); setError("");
    try { const r = await api.actualizarUnidad(unidad.clave, { ...v, latitud: Number(v.latitud), longitud: Number(v.longitud) }); onGuardado(r); onCerrar(); }
    catch (e) { setError(e.message); setOcupado(false); }
  }
  async function eliminar() {
    if (!window.confirm(`¿Eliminar la unidad ${unidad.clave}? No se puede deshacer.`)) return;
    setOcupado(true);
    try { await api.eliminarUnidad(unidad.clave); onEliminado(); onCerrar(); } catch (e) { setError(e.message); setOcupado(false); }
  }
  return (
    <Modal titulo={`✏️ Editar ${unidad.clave}`} onClose={onCerrar}>
      <div className="form-modal">
        <div className="form-grid">
          <label className="field" style={{ gridColumn: "1 / -1" }}><span className="field-label">Denominación *</span><input className="input" value={v.denominacion} onChange={(e) => set("denominacion", e.target.value)} /></label>
          <label className="field"><span className="field-label">Región</span><input className="input" value={v.region} onChange={(e) => set("region", e.target.value)} /></label>
          <label className="field"><span className="field-label">¿Es hospital?</span><select className="select" value={v.esHospital ? "si" : "no"} onChange={(e) => set("esHospital", e.target.value === "si")}><option value="si">Sí</option><option value="no">No</option></select></label>
          <label className="field"><span className="field-label">Latitud</span><input className="input" inputMode="decimal" value={v.latitud} onChange={(e) => set("latitud", e.target.value)} /></label>
          <label className="field"><span className="field-label">Longitud</span><input className="input" inputMode="decimal" value={v.longitud} onChange={(e) => set("longitud", e.target.value)} /></label>
          <label className="field" style={{ gridColumn: "1 / -1" }}><span className="field-label">Enlace de Google Maps</span><input className="input" value={v.enlace} onChange={(e) => set("enlace", e.target.value)} /></label>
        </div>
        {error && <div className="error-msg">{error}</div>}
        <div className="form-actions">
          <button className="btn" style={{ color: "var(--red)", marginRight: "auto" }} onClick={eliminar} disabled={ocupado}>🗑️ Eliminar</button>
          <button className="btn" onClick={onCerrar} disabled={ocupado}>Cancelar</button>
          <button className="btn btn-primary" onClick={guardar} disabled={ocupado}>💾 Guardar</button>
        </div>
      </div>
    </Modal>
  );
}

function hojaDeRuta(w, paradas, ruta, hor, enlace, nombre) {
  const e = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const filas = paradas.map((p, i) => `<tr><td>${i + 1}</td><td><b>${e(p.denominacion)}</b><br><small>${e(p.clave)} · ${e(p.region)}</small></td><td>${e(p.domicilio || "—")}${p.aproximado ? "<br><small>(aproximado)</small>" : ""}</td><td>${p.esUbicacion ? "" : e(p.operarios ?? "—")}</td><td>${hor ? e(hor.llegadas[i]) : ""}</td><td>${i && ruta?.tramos?.[i - 1] ? `${fmtKm(ruta.tramos[i - 1].km)}<br><small>${fmtTiempo(ruta.tramos[i - 1].seg)}</small>` : ""}</td><td class="ck">☐</td></tr>`).join("");
  w.document.write(`<!doctype html><meta charset="utf-8"><title>Hoja de ruta</title><style>body{font:14px Segoe UI,Arial,sans-serif;margin:24px;color:#1f2a44}h1{font-size:20px;margin:0 0 4px}table{border-collapse:collapse;width:100%;margin-top:14px}th,td{border:1px solid #c9d2e3;padding:8px;text-align:left;vertical-align:top}th{background:#eef1fb}.ck{text-align:center;font-size:20px;width:40px}small{color:#667}@media print{a{color:#000}}</style>
  <h1>${e(nombre || "Hoja de ruta")}</h1><div>${paradas.length} paradas · ${paradas.reduce((s, p) => s + (p.operarios || 0), 0)} operarios registrados${ruta ? ` · ${fmtKm(ruta.km)} · ${fmtTiempo(ruta.seg)} de manejo` : ""}${hor ? ` · fin estimado ${e(hor.fin)}` : ""}</div>
  <table><thead><tr><th>#</th><th>Unidad</th><th>Domicilio</th><th>Operarios</th><th>Llegada</th><th>Tramo</th><th>Visitada</th></tr></thead><tbody>${filas}</tbody></table>
  ${enlace ? `<p>Navegación: <a href="${e(enlace)}">${e(enlace)}</a></p>` : ""}<script>onload=()=>setTimeout(()=>print(),300)</script>`);
  w.document.close();
}

export default function MapaUnidades({ esAdmin }) {
  const [estado, setEstado] = useState({ cargando: true, error: "", unidades: [] });
  const [busqueda, setBusqueda] = useState("");
  const [municipios, setMunicipios] = useState([]);
  const [estados, setEstados] = useState([]);
  const [limites, setLimites] = useState([]);
  const [soloHosp, setSoloHosp] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [sel, setSel] = useState(null);
  const [campo, setCampo] = useState(false);
  const [paradas, setParadas] = useState([]);
  const [regresar, setRegresar] = useState(false);
  const [ruta, setRuta] = useState(null);
  const [calculando, setCalculando] = useState(false);
  const [carga, setCarga] = useState(false);
  const [aviso, setAviso] = useState("");
  const [ajuste, setAjuste] = useState(0);
  const turno = useRef(0);
  const [capa, setCapa] = useState("calles");
  const [centro, setCentro] = useState(null); // { latitud, longitud, nombre } para «cerca de…»
  const [radio, setRadio] = useState(10);
  const [yo, setYo] = useState(null);
  const [salirDeAqui, setSalirDeAqui] = useState(false);
  const [salida, setSalida] = useState("08:00");
  const [minParada, setMinParada] = useState(30);
  const [guardadas, setGuardadas] = useState(leerRutasGuardadas);
  const [nombreRuta, setNombreRuta] = useState("");
  const [editando, setEditando] = useState(null);
  const [geoMsg, setGeoMsg] = useState("");
  const [plan, setPlan] = useState({ alcance: "filtradas", maxPers: 6, dias: 1, jornadaH: 8, resultado: null, elegido: null, calculando: false });

  const cargar = () => {
    setEstado((s) => ({ ...s, cargando: true }));
    api.unidades()
      .then((d) => { setEstado({ cargando: false, error: "", unidades: d.unidades }); setAjuste((n) => n + 1); })
      .catch((e) => setEstado({ cargando: false, error: e.message, unidades: [] }));
  };
  useEffect(cargar, []);

  useEffect(() => {
    if (!estado.unidades.length) return undefined;
    let vigente = true; // evita actualizar el estado si la lista cambió o se salió de la pestaña mientras cargaba
    cargarLimites(estado.unidades).then((l) => vigente && setLimites(l)).catch((e) => vigente && setAviso(e.message));
    return () => { vigente = false; };
  }, [estado.unidades]);
  // El municipio sale de las coordenadas; si caen fuera de todo límite, se usa el capturado en el Excel.
  const [servicios, setServicios] = useState([]);
  const opcionesServ = useMemo(() => [...new Set(estado.unidades.flatMap((u) => Object.keys(u.servicios || {})))].sort(), [estado.unidades]);
  // Con servicios elegidos solo quedan sus unidades, y los operarios son la suma de esos servicios.
  const porServicio = useMemo(() => estado.unidades.flatMap((u) => {
    const todos = Object.keys(u.servicios || {});
    if (!todos.length) return servicios.length ? [] : [u];
    const usados = servicios.length ? todos.filter((s) => servicios.includes(s)) : todos;
    if (!usados.length) return [];
    const con = usados.filter((s) => u.servicios[s] != null);
    return [{ ...u, operarios: con.length ? con.reduce((n, s) => n + u.servicios[s], 0) : u.operarios }];
  }), [estado.unidades, servicios]);
  const unidades = useMemo(() => porServicio.map((u) => {
    const m = ubicar(limites, u);
    return { ...u, municipio: m?.n || u.region || "Sin municipio", estadoGeo: m?.estado || "" };
  }), [porServicio, limites]);
  const opcionesEdo = useMemo(() => [...new Set(unidades.map((u) => u.estadoGeo || "Sin estado"))].sort((a, b) => a.localeCompare(b, "es")), [unidades]);
  // Los municipios que se ofrecen son solo los de los estados elegidos.
  const opcionesMun = useMemo(() => [...new Set(unidades.filter((u) => !estados.length || estados.includes(u.estadoGeo || "Sin estado")).map((u) => u.municipio))]
    .sort((a, b) => a.localeCompare(b, "es")), [unidades, estados]);
  useEffect(() => {
    if (limites.length) setMunicipios((m) => (m.every((x) => opcionesMun.includes(x)) ? m : m.filter((x) => opcionesMun.includes(x))));
  }, [opcionesMun, limites.length]);
  const filtradas = useMemo(() => {
    const q = norm(busqueda);
    const palabras = q.split(/\s+/).filter(Boolean);
    let l = unidades.filter((u) => {
      if (estados.length && !estados.includes(u.estadoGeo || "Sin estado")) return false;
      if (municipios.length && !municipios.includes(u.municipio)) return false;
      if (soloHosp && !u.esHospital) return false;
      const t = norm(`${u.clave} ${u.denominacion} ${u.estadoGeo} ${u.municipio} ${u.region} ${u.domicilio || ""}`);
      return palabras.every((p) => t.includes(p));
    });
    if (centro) l = conDistancia(centro, l).filter((u) => u.km <= radio).sort((a, b) => a.km - b.km);
    return l;
  }, [unidades, busqueda, estados, municipios, soloHosp, centro, radio]);
  useEffect(() => { setPagina(1); setAjuste((n) => n + 1); }, [busqueda, servicios, estados, municipios, soloHosp, centro, radio]);

  const paraRuteo = useMemo(() => unidades.filter((u) => (!estados.length || estados.includes(u.estadoGeo || "Sin estado")) && (!soloHosp || u.esHospital)), [unidades, estados, soloHosp]);

  function cercaDeMi() {
    setGeoMsg("");
    if (!navigator.geolocation) return setGeoMsg("Tu navegador no permite obtener la ubicación.");
    navigator.geolocation.getCurrentPosition(
      (pos) => { const p = { latitud: pos.coords.latitude, longitud: pos.coords.longitude }; setYo(p); setCentro({ ...p, nombre: "mi ubicación" }); },
      () => setGeoMsg("No se pudo obtener tu ubicación. Revisa el permiso de ubicación del navegador."),
      { enableHighAccuracy: true, timeout: 12000 });
  }

  // En el mapa siempre se ven las paradas, aunque el filtro las oculte de la lista.
  const puntosMapa = useMemo(() => {
    const claves = new Set(filtradas.map((u) => u.clave));
    return [...filtradas, ...paradas.filter((p) => !claves.has(p.clave))];
  }, [filtradas, paradas]);

  // Paradas efectivas: si sales desde tu ubicación, ese punto es la primera parada.
  const punto = useMemo(() => (yo ? { clave: "__yo", denominacion: "Mi ubicación", region: "", latitud: yo.latitud, longitud: yo.longitud, esUbicacion: true } : null), [yo]);
  const efectivas = useMemo(() => (salirDeAqui && punto ? [punto, ...paradas] : paradas), [salirDeAqui, punto, paradas]);

  // Recalcula la ruta al cambiar las paradas (con una pequeña espera para no saturar el servicio).
  useEffect(() => {
    if (efectivas.length < 2) { setRuta(null); setCalculando(false); return undefined; }
    const mio = ++turno.current;
    setCalculando(true);
    const t = setTimeout(async () => {
      const r = await calcularRuta(efectivas, { regresar });
      if (mio !== turno.current) return;
      setRuta(r); setCalculando(false); setAjuste((n) => n + 1);
    }, 350);
    return () => clearTimeout(t);
  }, [efectivas, regresar]);
  const hor = useMemo(() => horario(efectivas, ruta, { salida, minutosParada: Number(minParada) || 0, regresar }), [efectivas, ruta, salida, minParada, regresar]);

  const enRuta = (u) => paradas.some((p) => p.clave === u.clave);
  const alternar = (u) => setParadas((ps) => (ps.some((p) => p.clave === u.clave) ? ps.filter((p) => p.clave !== u.clave) : [...ps, u]));
  const subir = (i, d) => setParadas((ps) => { const n = [...ps]; const j = i + d; if (j < 0 || j >= n.length) return ps; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const planOpc = { minParada: Number(minParada) || 0, jornadaH: Number(plan.jornadaH) || 8, velocidad: 35, dias: Math.max(1, Number(plan.dias) || 1) };
  async function calcularPlan() {
    const base = plan.alcance === "todas" ? estado.unidades : filtradas;
    if (!base.length) return setAviso("No hay unidades en el alcance elegido.");
    if (base.length > 2000 && !window.confirm(`Son ${base.length} unidades; el cálculo puede tardar un poco (verás el avance). ¿Continuar?`)) return;
    setPlan((p) => ({ ...p, calculando: true, avance: 0 }));
    try {
      const r = await compararPlanes(base, Number(plan.maxPers) || 1, planOpc, (hecho, total) => setPlan((p) => ({ ...p, avance: Math.round((hecho / total) * 100) })));
      setPlan((p) => ({ ...p, calculando: false, resultado: { ...r, total: base.length }, elegido: r.sugerido || r.planes.length }));
    } catch (e) {
      setPlan((p) => ({ ...p, calculando: false, resultado: null, elegido: null }));
      setAviso(`No se pudo calcular el plan: ${e.message}`);
    }
  }
  const planElegido = plan.resultado?.planes.find((x) => x.personas === plan.elegido) || null;
  const equiposMapa = useMemo(() => {
    if (!planElegido) return null;
    const mapa = new Map();
    planElegido.equipos.forEach((e) => e.orden.forEach((u, i) => mapa.set(u.clave, { color: e.color, n: i + 1 })));
    return { mapa, lineas: planElegido.equipos.map((e) => ({ color: e.color, pts: e.orden })) };
  }, [planElegido]);
  function cargarEquipo(e) {
    setParadas(e.orden); setSalirDeAqui(false); setAjuste((n) => n + 1);
    setAviso(`Persona ${e.id} cargada como ruta (${e.orden.length} unidades). Puedes optimizarla con rutas reales.`);
  }
  function csvPlan() {
    if (!planElegido) return;
    const filas = [["Persona", "Orden", "Clave", "Unidad", "Región", "Hospital", "Latitud", "Longitud"]];
    planElegido.equipos.forEach((e) => e.orden.forEach((u, i) => filas.push([`Persona ${e.id}`, i + 1, u.clave, u.denominacion, u.region, u.esHospital ? "SI" : "NO", u.latitud, u.longitud])));
    descargarCsv(`plan-${planElegido.personas}-personas.csv`, filas);
  }
  const enlace = enlaceGoogleRuta(efectivas, { regresar });
  const demasiadas = efectivas.length + (regresar ? 1 : 0) > 11;
  const MAX_LOTE = 25;
  function agregarVisibles() {
    const nuevas = filtradas.filter((u) => !enRuta(u));
    const lote = nuevas.slice(0, MAX_LOTE);
    if (nuevas.length > MAX_LOTE && !window.confirm(`Hay ${nuevas.length} unidades visibles. Se agregarán las primeras ${MAX_LOTE}${centro ? " (las más cercanas)" : ""}. ¿Continuar?`)) return;
    setParadas((ps) => [...ps, ...lote]);
  }
  function guardarRuta() {
    const nombre = nombreRuta.trim();
    if (!nombre || !paradas.length) return;
    const lista = [{ nombre, claves: paradas.map((p) => p.clave), regresar, salida, minParada: Number(minParada) || 0 }, ...guardadas.filter((r) => r.nombre !== nombre)].slice(0, 30);
    setGuardadas(lista); setNombreRuta("");
    try { localStorage.setItem(RUTAS_KEY, JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
    setAviso(`Ruta «${nombre}» guardada en este navegador.`);
  }
  function cargarRuta(nombre) {
    const r = guardadas.find((x) => x.nombre === nombre);
    if (!r) return;
    const porClave = new Map(estado.unidades.map((u) => [u.clave, u]));
    const lista = r.claves.map((c) => porClave.get(c)).filter(Boolean);
    setParadas(lista); setRegresar(!!r.regresar); setSalida(r.salida || "08:00"); setMinParada(r.minParada ?? 30);
    if (lista.length < r.claves.length) setAviso(`Se omitieron ${r.claves.length - lista.length} unidad(es) que ya no existen.`);
  }
  function borrarRuta(nombre) {
    const lista = guardadas.filter((r) => r.nombre !== nombre);
    setGuardadas(lista);
    try { localStorage.setItem(RUTAS_KEY, JSON.stringify(lista)); } catch { /* sin almacenamiento */ }
  }
  async function copiarTexto() {
    const t = textoRuta(efectivas, ruta, hor, enlace);
    try { await navigator.clipboard.writeText(t); setAviso("Resumen copiado: pégalo en WhatsApp o en un correo."); } catch { window.prompt("Copia el resumen:", t); }
  }

  async function imprimir() {
    // La ventana se abre antes de consultar, para que el navegador no la bloquee.
    const w = window.open("", "_blank");
    if (!w) return setAviso("El navegador bloqueó la ventana. Permite las ventanas emergentes para este sitio.");
    w.document.write("<p>Preparando la hoja de ruta: buscando domicilios…</p>");
    const lista = await conDomicilios(efectivas);
    if (w.closed) return;
    w.document.open();
    hojaDeRuta(w, lista, ruta, hor, enlace, nombreRuta.trim() || "Hoja de ruta");
  }

  async function exportarRuta() {
    setAviso("Buscando domicilios…");
    const lista = await conDomicilios(efectivas);
    setAviso("");
    descargarCsv("ruta-unidades.csv", [
      ["Orden", "Clave", "Denominación", "Región", "Latitud", "Longitud", "Llegada estimada", "Km del tramo anterior", "Min del tramo anterior", "Domicilio", "Operarios"],
      ...lista.map((p, i) => [i + 1, p.clave, p.denominacion, p.region, p.latitud, p.longitud, hor?.llegadas[i] ?? "", i && ruta?.tramos?.[i - 1] ? ruta.tramos[i - 1].km.toFixed(1) : "", i && ruta?.tramos?.[i - 1] ? Math.round(ruta.tramos[i - 1].seg / 60) : "", p.domicilio, p.operarios ?? ""]),
    ]);
  }
  const hosp = filtradas.filter((u) => u.esHospital).length;
  const sinDatos = !estado.cargando && !estado.error && !estado.unidades.length;
  const visibles = filtradas.slice(0, pagina * POR_PAGINA);
  const conteoMun = useMemo(() => contarPorMunicipio(paraRuteo), [paraRuteo]);
  const numMun = useMemo(() => new Map([...conteoMun].map(([k, v]) => [k, v.unidades])), [conteoMun]);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Banner icono="🗺️" titulo="Mapa de unidades y rutas" subtitulo="Ubica cada unidad, busca las más cercanas, arma la ruta del día y compártela"
        pills={[`📍 ${filtradas.length} de ${estado.unidades.length} unidades`, `🏥 ${hosp} hospitales`, `🧭 ${paradas.length} en ruta`]} />

      <div className="toolbar">
        <input className="input" style={{ maxWidth: 260 }} placeholder="Buscar CLUES, unidad o municipio" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar unidad" />
        {opcionesServ.length > 0 && <MultiSelect etiqueta="Servicios" opciones={opcionesServ} seleccion={servicios} onChange={setServicios} vacio="Todos los servicios" />}
        <MultiSelect etiqueta="Estados" opciones={opcionesEdo} seleccion={estados} onChange={setEstados} vacio="Todos los estados" />
        <MultiSelect etiqueta="Municipios" opciones={opcionesMun} seleccion={municipios} onChange={setMunicipios} vacio="Todos los municipios"
          formato={(m) => `${m} (${conteoMun.get(m)?.unidades ?? 0})`} />
        <label className="adm-sw"><input type="checkbox" checked={soloHosp} onChange={(e) => setSoloHosp(e.target.checked)} /> Solo hospitales</label>
        <span className="toolbar-sp" />
        {esAdmin && <button className="btn" onClick={() => setCarga(true)}>⬆️ Cargar unidades</button>}
      </div>

      {aviso && <div className="nota" onClick={() => setAviso("")}>{aviso} <span style={{ opacity: 0.6 }}>(clic para cerrar)</span></div>}
      {estado.cargando && <div className="aviso">Cargando unidades…</div>}
      {estado.error && <div className="aviso" style={{ color: "var(--red)" }}>{estado.error}</div>}
      {sinDatos && (
        <div className="aviso">
          Aún no hay unidades cargadas.{" "}
          {esAdmin ? "Pulsa «Cargar unidades» y sube el Excel o CSV con las coordenadas." : "Pide a un administrador que cargue el archivo de unidades."}
        </div>
      )}

      {!sinDatos && !estado.error && limites.length > 0 && (
        <ResumenMunicipios conteo={conteoMun} seleccion={municipios} onChange={setMunicipios} estados={estados} onAviso={setAviso} />
      )}

      {!sinDatos && !estado.error && (
        <RutaMunicipios unidades={paraRuteo} seleccion={municipios} onChange={setMunicipios} inicio={salirDeAqui ? punto : null}
          onRuta={(orden) => { setParadas(orden); setAjuste((n) => n + 1); setAviso(`Ruta armada con ${orden.length} paradas. La encuentras en la sección de ruta, debajo del mapa.`); }} />
      )}

      {!sinDatos && !estado.error && (
        <div className="mu-grid">
          <aside className="mu-lista" aria-label="Unidades">
            <div className="mu-cerca">
              <div className="mu-cerca-b">
                <button className={`btn${centro?.nombre === "mi ubicación" ? " btn-primary" : ""}`} onClick={cercaDeMi}>🎯 Cerca de mí</button>
                <button className="btn" onClick={() => sel && setCentro({ latitud: sel.latitud, longitud: sel.longitud, nombre: sel.denominacion })} disabled={!sel} title={sel ? "" : "Elige primero una unidad"}>📍 Cerca de la elegida</button>
              </div>
              {geoMsg && <div className="error-msg">{geoMsg}</div>}
              {centro && (
                <div className="mu-radio">
                  <span>Dentro de <b>{radio} km</b> de {centro.nombre}</span>
                  <input type="range" min="1" max="100" value={radio} onChange={(e) => setRadio(Number(e.target.value))} aria-label="Radio en kilómetros" />
                  <button className="fb-link" onClick={() => setCentro(null)}>Quitar filtro de cercanía</button>
                </div>
              )}
            </div>
            <div className="mu-lista-cab">
              <span>{filtradas.length} unidades</span>
              <button className="fb-link" onClick={agregarVisibles} disabled={!filtradas.length}>＋ Agregar visibles a la ruta</button>
            </div>
            <ul>
              {visibles.map((u) => (
                <li key={u.clave} className={`mu-it${sel?.clave === u.clave ? " on" : ""}`}>
                  <button type="button" className="mu-it-b" onClick={() => { setSel(u); }}>
                    <span className="mu-reg">{u.region || "—"}{u.esHospital ? " · 🏥" : ""}{u.km != null ? ` · a ${fmtKm(u.km)}` : ""}</span>
                    <b>{u.denominacion}</b>
                    <small>{u.clave} · {u.municipio}</small>
                  </button>
                  <button type="button" className={`mu-add${enRuta(u) ? " on" : ""}`} onClick={() => alternar(u)} aria-pressed={enRuta(u)} title={enRuta(u) ? "Quitar de la ruta" : "Agregar a la ruta"} aria-label={`${enRuta(u) ? "Quitar de" : "Agregar a"} la ruta: ${u.denominacion}`}>{enRuta(u) ? "✓" : "＋"}</button>
                </li>
              ))}
              {!filtradas.length && <li className="nota">Ninguna unidad coincide con los filtros.</li>}
            </ul>
            {visibles.length < filtradas.length && <button className="btn" onClick={() => setPagina((p) => p + 1)}>Mostrar más ({filtradas.length - visibles.length})</button>}
          </aside>

          <div className="mu-der">
            <div className="mu-mapa">
              <MapaOSM limites={limites} activos={municipios} conteos={numMun} puntos={puntosMapa} paradas={paradas} ruta={ruta} seleccionada={sel?.clave} ajusteClave={ajuste} alto={480} capa={capa}
                circulo={centro ? { latitud: centro.latitud, longitud: centro.longitud, km: radio } : null} yo={yo} equipos={equiposMapa} onElegir={(u) => setSel(u)} />
              <div className="mu-capas" role="group" aria-label="Tipo de mapa">
                <button onClick={() => setCampo(true)}>📱 Modo campo</button>
                <button className={capa === "calles" ? "on" : ""} aria-pressed={capa === "calles"} onClick={() => setCapa("calles")}>Mapa</button>
                <button className={capa === "satelite" ? "on" : ""} aria-pressed={capa === "satelite"} onClick={() => setCapa("satelite")}>Satélite</button>
              </div>
            </div>
            <div className="mu-leyenda"><span><i className="hosp" /> Hospital</span><span><i /> Otra unidad</span><span><i className="p" /> Parada de la ruta</span>{yo && <span><i className="yo" /> Mi ubicación</span>}</div>

            {sel && (
              <div className="mu-det">
                <div>
                  <span className="mu-reg">{sel.region || "—"} · {sel.clave}{sel.esHospital ? " · 🏥 Hospital" : ""}</span>
                  <h3>{sel.denominacion}</h3>
                  <small>{ubicar(limites, sel)?.n || sel.region}{sel.apertura ? ` · ${sel.apertura} a ${sel.cierre}` : ""}{sel.operarios != null ? ` · ${sel.operarios} operarios` : ""} · {sel.latitud.toFixed(5)}, {sel.longitud.toFixed(5)}</small>
                </div>
                <div className="mu-det-acc">
                  <button className={`btn ${enRuta(sel) ? "" : "btn-primary"}`} onClick={() => alternar(sel)}>{enRuta(sel) ? "✓ En la ruta (quitar)" : "＋ Agregar a la ruta"}</button>
                  <a className="btn" href={sel.enlace || `https://www.google.com/maps/search/?api=1&query=${sel.latitud},${sel.longitud}`} target="_blank" rel="noopener noreferrer">Abrir en Google Maps ↗</a>
                  {esAdmin && <button className="btn" onClick={() => setEditando(sel)}>✏️ Editar</button>}
                </div>
                <Visitas key={sel.clave} clave={sel.clave} />
              </div>
            )}

            <section className="mu-ruta" aria-label="Ruta">
              <div className="mu-ruta-cab">
                <h3>🧭 Ruta</h3>
                <span className="toolbar-sp" />
                <button className="btn" onClick={() => setParadas((ps) => optimizarOrden(ps, { cerrada: regresar }))} disabled={paradas.length < 3} title="Busca el orden de visita más corto, dejando fija la primera parada">✨ Optimizar orden</button>
                <button className="btn" onClick={() => setParadas([])} disabled={!paradas.length}>Limpiar</button>
              </div>

              <div className="mu-opc">
                <label className="adm-sw"><input type="checkbox" checked={regresar} onChange={(e) => setRegresar(e.target.checked)} /> Regresar al punto de partida</label>
                <label className="adm-sw"><input type="checkbox" checked={salirDeAqui && !!yo} onChange={(e) => { if (e.target.checked && !yo) { cercaDeMi(); } setSalirDeAqui(e.target.checked); }} /> Salir desde mi ubicación</label>
                <label className="mu-num">Salida <input className="input" type="time" value={salida} onChange={(e) => setSalida(e.target.value)} /></label>
                <label className="mu-num">Atención por unidad <input className="input" type="number" min="0" max="480" step="5" value={minParada} onChange={(e) => setMinParada(e.target.value)} /> min</label>
              </div>

              {!paradas.length && <p className="nota" style={{ margin: 0 }}>Agrega al menos dos unidades con el botón ＋ (en la lista, en el mapa o en la tarjeta de la unidad), o usa «Agregar visibles a la ruta». La primera es el punto de partida.</p>}
              {efectivas.length === 1 && <p className="nota" style={{ margin: 0 }}>Agrega una segunda parada para trazar la ruta.</p>}
              {efectivas.length > 0 && (
                <ol className="mu-paradas">
                  {efectivas.map((p, i) => {
                    const k = salirDeAqui && yo ? i - 1 : i; // índice dentro de `paradas`
                    return (
                      <li key={p.clave}>
                        <span className="mu-n">{p.esUbicacion ? "🎯" : i + 1}</span>
                        <span className="mu-pn"><b>{p.denominacion}</b><small>{p.region}{i > 0 && ruta?.tramos?.[i - 1] ? ` · ${fmtKm(ruta.tramos[i - 1].km)} · ${fmtTiempo(ruta.tramos[i - 1].seg)}` : ""}</small></span>
                        {hor && <span className="mu-hora" title="Llegada estimada">{hor.llegadas[i]}</span>}
                        {!p.esUbicacion && (
                          <>
                            <button className="btn btn-icon" onClick={() => subir(k, -1)} disabled={k === 0} aria-label="Subir parada">▲</button>
                            <button className="btn btn-icon" onClick={() => subir(k, 1)} disabled={k === paradas.length - 1} aria-label="Bajar parada">▼</button>
                            <button className="btn btn-icon" onClick={() => alternar(p)} aria-label="Quitar parada">✕</button>
                          </>
                        )}
                      </li>
                    );
                  })}
                  {regresar && efectivas.length > 1 && <li className="mu-vuelta"><span className="mu-n">↩</span><span className="mu-pn"><b>Regreso a {efectivas[0].denominacion}</b>{ruta?.tramos?.at(-1) ? <small>{fmtKm(ruta.tramos.at(-1).km)} · {fmtTiempo(ruta.tramos.at(-1).seg)}</small> : null}</span>{hor && <span className="mu-hora">{hor.fin}</span>}</li>}
                </ol>
              )}
              {efectivas.length > 1 && (
                <div className="mu-resumen">
                  {calculando && <span className="nota">Calculando la ruta…</span>}
                  {!calculando && ruta && (
                    <>
                      <div className="mu-kpi"><span>Distancia</span><b>{fmtKm(ruta.km)}</b></div>
                      <div className="mu-kpi"><span>Manejo</span><b>{fmtTiempo(ruta.seg)}</b></div>
                      {hor && <div className="mu-kpi"><span>Jornada (con atención)</span><b>{fmtTiempo(hor.totalSeg)}</b></div>}
                      {hor && <div className="mu-kpi"><span>Fin estimado</span><b>{hor.fin}</b></div>}
                    </>
                  )}
                </div>
              )}
              {!calculando && ruta?.estimada && <p className="nota" style={{ margin: 0 }}>No se pudo consultar el servicio de rutas: se muestra una línea recta y una distancia estimada (recta × 1.3).</p>}
              {!calculando && ruta && !ruta.estimada && <p className="nota" style={{ margin: 0 }}>Ruta por calles (OpenStreetMap/OSRM). Los tiempos son estimados y no consideran tráfico.</p>}
              {efectivas.length > 1 && (
                <div className="mu-ruta-acc">
                  <a className="btn btn-primary" href={enlace} target="_blank" rel="noopener noreferrer">Abrir ruta en Google Maps ↗</a>
                  <button className="btn" onClick={copiarTexto}>📋 Copiar resumen</button>
                  <button className="btn" onClick={imprimir}>🖨️ Hoja de ruta</button>
                  <button className="btn" onClick={exportarRuta}>⬇ CSV</button>
                </div>
              )}
              {demasiadas && <p className="nota" style={{ margin: 0 }}>Google Maps acepta hasta 9 paradas intermedias: en el enlace se incluyen las primeras. La ruta de este mapa sí considera todas.</p>}

              <div className="mu-guardar">
                <input className="input" placeholder="Nombre para guardar esta ruta (ej. Lunes zona sur)" value={nombreRuta} onChange={(e) => setNombreRuta(e.target.value)} aria-label="Nombre de la ruta" />
                <button className="btn" onClick={guardarRuta} disabled={!paradas.length || !nombreRuta.trim()}>💾 Guardar</button>
                {guardadas.length > 0 && (
                  <>
                    <select className="select" value="" onChange={(e) => e.target.value && cargarRuta(e.target.value)} aria-label="Rutas guardadas">
                      <option value="">📂 Rutas guardadas ({guardadas.length})</option>
                      {guardadas.map((r) => <option key={r.nombre} value={r.nombre}>{r.nombre} · {r.claves.length} paradas</option>)}
                    </select>
                    <select className="select" value="" onChange={(e) => e.target.value && window.confirm(`¿Borrar la ruta «${e.target.value}»?`) && borrarRuta(e.target.value)} aria-label="Borrar ruta guardada">
                      <option value="">🗑️ Borrar…</option>
                      {guardadas.map((r) => <option key={r.nombre} value={r.nombre}>{r.nombre}</option>)}
                    </select>
                  </>
                )}
              </div>
              <p className="nota" style={{ margin: 0 }}>Las rutas guardadas se quedan en este navegador.</p>
            </section>

            <section className="mu-ruta" aria-label="Plan de equipos">
              <div className="mu-ruta-cab"><h3>👥 Plan de equipos</h3><span className="toolbar-sp" />{planElegido && <button className="btn" onClick={() => setPlan((p) => ({ ...p, resultado: null, elegido: null }))}>Quitar plan</button>}</div>
              <p className="nota" style={{ margin: 0 }}>Calcula cuántas personas necesitas para visitar todas las unidades y cómo repartirlas. Es una estimación (distancia en línea recta × 1.3 a 35 km/h); usa los «min por unidad» de la ruta.</p>
              <div className="mu-opc">
                <label className="mu-num">Unidades
                  <select className="select" value={plan.alcance} onChange={(e) => setPlan((p) => ({ ...p, alcance: e.target.value }))} aria-label="Alcance del plan">
                    <option value="filtradas">Las visibles ({filtradas.length})</option>
                    <option value="todas">Todas ({estado.unidades.length})</option>
                  </select></label>
                <label className="mu-num">Hasta <input className="input" type="number" min="1" max="12" value={plan.maxPers} onChange={(e) => setPlan((p) => ({ ...p, maxPers: e.target.value }))} aria-label="Máximo de personas" /> personas</label>
                <label className="mu-num">En <input className="input" type="number" min="1" max="60" value={plan.dias} onChange={(e) => setPlan((p) => ({ ...p, dias: e.target.value }))} aria-label="Días disponibles" /> día(s)</label>
                <label className="mu-num">Jornada <input className="input" type="number" min="1" max="16" step="0.5" value={plan.jornadaH} onChange={(e) => setPlan((p) => ({ ...p, jornadaH: e.target.value }))} aria-label="Horas por jornada" /> h</label>
                <button className="btn btn-primary" onClick={calcularPlan} disabled={plan.calculando}>{plan.calculando ? `Calculando… ${plan.avance || 0}%` : "Calcular propuesta"}</button>
              </div>
              {plan.resultado && (
                <>
                  <p className="nota" style={{ margin: 0 }}>
                    {plan.resultado.sugerido
                      ? <>Para visitar {plan.resultado.total} unidades en {planOpc.dias} día(s), se sugiere <b>{plan.resultado.sugerido} {plan.resultado.sugerido === 1 ? "persona" : "personas"}</b>.</>
                      : <>Con hasta {plan.resultado.planes.length} personas no se terminan las {plan.resultado.total} unidades en {planOpc.dias} día(s): sube el máximo de personas o los días.</>}
                  </p>
                  <div className="mu-tabla-w"><table className="mu-tabla">
                    <thead><tr><th>Personas</th><th>Unid. c/u</th><th>Jornada más larga</th><th>Días</th><th>Km totales</th><th /></tr></thead>
                    <tbody>
                      {plan.resultado.planes.map((x) => (
                        <tr key={x.personas} className={`${plan.elegido === x.personas ? "on" : ""}${x.dias <= planOpc.dias ? " ok" : ""}`} onClick={() => setPlan((p) => ({ ...p, elegido: x.personas }))}>
                          <td><b>{x.personas}</b>{plan.resultado.sugerido === x.personas ? " ⭐" : ""}</td>
                          <td>{Math.min(...x.equipos.map((e) => e.unidades))}–{Math.max(...x.equipos.map((e) => e.unidades))}</td>
                          <td>{fmtTiempo(x.jornadaMaxMin * 60)}</td><td>{x.dias}</td><td>{fmtKm(x.kmTotal)}</td>
                          <td>{x.dias <= planOpc.dias ? "✓ cumple" : ""}</td>
                        </tr>
                      ))}
                    </tbody></table></div>
                </>
              )}
              {planElegido && (
                <div className="mu-equipos">
                  {planElegido.equipos.map((e) => (
                    <div key={e.id} className="mu-equipo" style={{ borderLeftColor: e.color }}>
                      <div className="mu-equipo-cab"><i style={{ background: e.color }} /><b>Persona {e.id}</b><span>{e.unidades} unidades · {fmtKm(e.km)} · manejo {fmtTiempo(e.manejoMin * 60)} · atención {fmtTiempo(e.atencionMin * 60)}</span></div>
                      <div className="mu-equipo-b"><span><b>{fmtTiempo(e.totalMin * 60)}</b> en total{e.dias > 1 ? ` · ${e.dias} días` : ""}</span><span className="toolbar-sp" />
                        <button className="btn" onClick={() => cargarEquipo(e)}>Cargar como ruta</button></div>
                    </div>
                  ))}
                  <div className="mu-ruta-acc"><button className="btn" onClick={csvPlan}>⬇ CSV del plan</button></div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {estado.unidades.length > 0 && <MapasEstados unidades={estado.unidades} />}

      {campo && <ModoCampo unidades={estado.unidades} onCerrar={() => setCampo(false)} />}
      {carga && <CargaUnidades onCerrar={() => setCarga(false)} onListo={(m) => { setAviso(m); cargar(); }} />}
      {editando && <EditarUnidad unidad={editando} onCerrar={() => setEditando(null)} onGuardado={(r) => { setAviso(r?.fueraDeMexico ? "Unidad actualizada, pero sus coordenadas quedaron fuera de México: revísalas." : "Unidad actualizada."); setSel(null); cargar(); }} onEliminado={() => { setAviso("Unidad eliminada."); setSel(null); setParadas((ps) => ps.filter((p) => p.clave !== editando.clave)); cargar(); }} />}
    </div>
  );
}
