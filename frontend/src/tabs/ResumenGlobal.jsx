import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import Banner from "../components/Banner";
import Kpis from "../components/Kpis";
import Modal from "../components/Modal";
import MultiSelect from "../components/MultiSelect";
import Ranking from "../components/charts/Ranking";
import Composicion from "../components/charts/Composicion";
import Vigencia from "../components/charts/Vigencia";
import Dispersion from "../components/charts/Dispersion";
import Detalle from "../components/charts/Detalle";
import Pareto from "../components/charts/Pareto";
import Distribucion from "../components/charts/Distribucion";
import Vencimientos from "../components/charts/Vencimientos";
import ImportarServicios from "../components/ImportarServicios";
import GridContratos from "../components/charts/GridContratos";
import MapaMexico from "../components/MapaMexico";
import RiesgoCrecimiento from "../components/RiesgoCrecimiento";
import CajaGrafica from "../components/CajaGrafica";
import {
  DIMENSIONES, METRICAS, VISTAS, COLOR_ESTATUS, ORDEN_ESTATUS, PERIODO_FISCAL_INICIAL,
  aniosDisponibles, filtrarPeriodo, calcularKpis, calcularInsights, ranking, detalle, composicion,
  dispersion, vigenciaDatos, mdp, moneda, entero, pct,
  montosPorContrato, estadisticos, concentracion, pareto, histograma, vencimientosMensuales,
} from "../lib/resumen";

const FILTROS = [
  { clave: "estado", etiqueta: "Estado", vacio: "Todos" },
  { clave: "dependencia", etiqueta: "Dependencia", vacio: "Todas" },
  { clave: "empresa", etiqueta: "Empresa operando", vacio: "Todas" },
  { clave: "gerencia", etiqueta: "Gerencia responsable", vacio: "Todas" },
  { clave: "estatus", etiqueta: "Estatus", vacio: "Todos" },
];
const SIN_FILTROS = { estado: [], dependencia: [], empresa: [], gerencia: [], estatus: [] };

const opciones = (rows, clave) => [...new Set(rows.map((r) => r[clave]).filter((v) => v != null && String(v).trim() !== "").map(String))].sort((a, b) => a.localeCompare(b, "es"));

function descargarCsv(rows) {
  if (!rows.length) return;
  const cols = Object.keys(rows[0]).filter((c) => c !== "id");
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n");
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "resumen_global_filtrado.csv" });
  a.click();
  URL.revokeObjectURL(url);
}

function Segmentado({ opciones: ops, valor, onChange }) {
  return (
    <div className="seg" role="group">
      {ops.map((o) => (
        <button key={o} type="button" className={valor === o ? "on" : ""} onClick={() => onChange(o)}>{o}</button>
      ))}
    </div>
  );
}

const AVANZADOS = ["estado", "dependencia", "empresa", "gerencia"];
const quitarValor = (f, clave, v) => ({ ...f, [clave]: f[clave].filter((x) => x !== v) });

/** Barra compacta: periodo + estatus a la vista; el resto en «Más filtros». */
function FiltrosBarra({ anios, periodo, setPeriodo, filtros, setFiltros, opcionesPor, total, visibles, onActualizar, cargando, onCsv, hayDatos, extra }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => ref.current && !ref.current.contains(e.target) && setAbierto(false);
    const tecla = (e) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    window.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); window.removeEventListener("keydown", tecla); };
  }, [abierto]);

  const avanzados = FILTROS.filter((f) => AVANZADOS.includes(f.clave));
  const nAv = avanzados.reduce((n, f) => n + (filtros[f.clave].length ? 1 : 0), 0);
  const activos = FILTROS.flatMap(({ clave, etiqueta }) => filtros[clave].map((v) => ({ clave, etiqueta: etiqueta.replace(" operando", "").replace(" responsable", ""), v })));
  const estatusOps = opcionesPor("estatus");
  const alternarEstatus = (o) => setFiltros((f) => ({ ...f, estatus: f.estatus.includes(o) ? f.estatus.filter((x) => x !== o) : [...f.estatus, o] }));

  return (
    <div className="fb-wrap">
      <div className="fbar" ref={ref}>
        <div className="field">
          <span className="field-label">Periodo fiscal</span>
          <Segmentado opciones={[...anios.map(String), "Todos"]} valor={periodo ?? "Todos"} onChange={setPeriodo} />
        </div>
        <span className="fb-sep" />
        <div className="field">
          <span className="field-label">Estatus</span>
          <div className="fb-est" role="group" aria-label="Estatus">
            {estatusOps.map((o) => <button key={o} type="button" className={filtros.estatus.includes(o) ? "on" : ""} aria-pressed={filtros.estatus.includes(o)} onClick={() => alternarEstatus(o)}>{o}</button>)}
            {!estatusOps.length && <span className="nota">Sin opciones</span>}
          </div>
        </div>
        <span className="fb-sep" />
        <button type="button" className={`btn fb-mas${nAv ? " on" : ""}`} aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>
          ⚙ Más filtros {nAv > 0 && <span className="fb-badge">{nAv}</span>} <span aria-hidden="true">▾</span>
        </button>
        <span className="fb-esp" />
        <button type="button" className="btn" onClick={onCsv} disabled={!hayDatos} title="Exportar vista (CSV)">⬇ CSV</button>
        <button type="button" className="btn btn-primary" onClick={onActualizar} disabled={cargando} title="Actualizar datos">🔄 {cargando ? "Actualizando…" : "Actualizar"}</button>
        {abierto && (
          <div className="fb-pop" role="dialog" aria-label="Más filtros">
            <div className="fb-g2">
              {avanzados.map(({ clave, etiqueta, vacio }) => (
                <MultiSelect key={clave} etiqueta={etiqueta} vacio={vacio} opciones={opcionesPor(clave)} seleccion={filtros[clave]} onChange={(v) => setFiltros((f) => ({ ...f, [clave]: v }))} />
              ))}
            </div>
            <div className="fb-pie">
              <span className="nota">Las opciones se ajustan a lo que dejan los otros filtros · {entero(visibles)} de {entero(total)} contratos</span>
              <span className="fb-acc">
                {extra}
                <button type="button" className="btn" disabled={!activos.length} onClick={() => setFiltros(SIN_FILTROS)}>Limpiar</button>
                <button type="button" className="btn btn-primary" onClick={() => setAbierto(false)}>Listo</button>
              </span>
            </div>
          </div>
        )}
      </div>
      {activos.length > 0 && (
        <div className="fb-act" aria-label="Filtros activos">
          <span className="field-label" style={{ margin: 0 }}>Activos</span>
          {activos.map(({ clave, etiqueta, v }) => (
            <span key={clave + v} className="fb-chip">{etiqueta}: <b>{v}</b>
              <button type="button" aria-label={`Quitar ${etiqueta} ${v}`} onClick={() => setFiltros((f) => quitarValor(f, clave, v))}>✕</button>
            </span>
          ))}
          <button type="button" className="fb-link" onClick={() => setFiltros(SIN_FILTROS)}>Limpiar todo</button>
        </div>
      )}
    </div>
  );
}

const ANALISIS = ["Pareto", "Distribución", "Vencimientos"];

export default function ResumenGlobal({ esAdmin }) {
  const [rows, setRows] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [actualizaciones, setActualizaciones] = useState(1);
  const [hora, setHora] = useState("");

  const [periodo, setPeriodo] = useState(null); // se fija al cargar: 2026 si existe, si no "Todos"
  const [filtros, setFiltros] = useState(SIN_FILTROS);
  const [dim, setDim] = useState("Dependencia");
  const [met, setMet] = useState("Monto máx. c/IVA");
  const [foco, setFoco] = useState("Todos");
  const [vista, setVista] = useState("Composición");
  const [ampliado, setAmpliado] = useState(false);
  const [analisis, setAnalisis] = useState("Pareto");
  const [importando, setImportando] = useState(false);
  const [fuente, setFuente] = useState("Supabase");
  const [origen, setOrigen] = useState("");
  const [aviso, setAviso] = useState("");
  const [avisoFuente, setAvisoFuente] = useState("");

  const cargar = useCallback(() => {
    setCargando(true);
    setError("");
    api.obtenerServicios()
      .then((d) => {
        setRows(d.filas);
        if (d.fuente) setFuente(d.fuente);
        setOrigen(d.origen || "");
        setAvisoFuente(d.aviso || "");
        setHora(new Date().toLocaleTimeString("es-MX", { hour12: false }));
      })
      .catch((e) => setError(e.message))
      .finally(() => setCargando(false));
  }, []);

  useEffect(cargar, [cargar]);

  const anios = useMemo(() => aniosDisponibles(rows), [rows]);
  useEffect(() => {
    if (periodo === null && rows.length) setPeriodo(anios.includes(PERIODO_FISCAL_INICIAL) ? String(PERIODO_FISCAL_INICIAL) : "Todos");
  }, [rows, anios, periodo]);

  // ---- Filtros en cascada: las opciones de cada filtro salen de lo que dejan los demás ----
  const dfPeriodo = useMemo(() => filtrarPeriodo(rows, periodo ?? "Todos"), [rows, periodo]);
  const aplicar = (base, excepto) =>
    base.filter((r) => FILTROS.every(({ clave }) => clave === excepto || filtros[clave].length === 0 || filtros[clave].includes(String(r[clave]))));
  const opcionesPor = (clave) => opciones(aplicar(dfPeriodo, clave), clave);

  const df = useMemo(() => aplicar(dfPeriodo), [dfPeriodo, filtros]); // eslint-disable-line react-hooks/exhaustive-deps
  const hayFiltros = FILTROS.some(({ clave }) => filtros[clave].length);
  const filtrosTxt = FILTROS.filter(({ clave }) => filtros[clave].length)
    .map(({ etiqueta, clave }) => `${etiqueta.replace(" operando", "")}: ${filtros[clave].slice(0, 2).join(", ")}${filtros[clave].length > 2 ? ` +${filtros[clave].length - 2}` : ""}`)
    .join(" · ");
  const periodoTxt = periodo === "Todos" || periodo === null ? "Todos los periodos" : `Ejercicio fiscal ${periodo}`;

  const kp = useMemo(() => calcularKpis(df), [df]);
  const ins = useMemo(() => calcularInsights(df), [df]);

  // ---- Panel de servicios ----
  const dimKey = DIMENSIONES[dim];
  const metKey = METRICAS[met];
  const serie = useMemo(() => ranking(df, dimKey, metKey), [df, dimKey, metKey]);
  useEffect(() => {
    if (foco !== "Todos" && !serie.some((s) => s.nombre === foco)) setFoco("Todos");
  }, [serie, foco]);
  const dfFoco = useMemo(() => (foco === "Todos" ? df : df.filter((r) => String(r[dimKey]).trim() === foco)), [df, dimKey, foco]);
  const kf = useMemo(() => calcularKpis(dfFoco), [dfFoco]);

  // ---- Análisis estadístico (responde al foco, al desglose y a la métrica) ----
  const alternarFoco = (nombre) => setFoco((f) => (f === nombre ? "Todos" : nombre));
  const contratosFoco = useMemo(() => montosPorContrato(dfFoco), [dfFoco]);
  const est = useMemo(() => estadisticos(contratosFoco.map((c) => c.valor)), [contratosFoco]);
  const conc = useMemo(() => concentracion(serie), [serie]);
  const par = useMemo(() => pareto(serie, foco), [serie, foco]);
  const cubos = useMemo(() => histograma(contratosFoco.map((c) => c.valor / 1e6)), [contratosFoco]);
  const venc = useMemo(() => vencimientosMensuales(dfFoco), [dfFoco]);

  // Se remonta cuando cambian los filtros para repetir la animación de entrada (como anim0/anim1 en Streamlit).
  const firma = `${periodo}|${JSON.stringify(filtros)}`;
  const firmaPanel = `${firma}|${dim}|${met}|${foco}`;

  const hoyTxt = new Date().toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
  const iva = (a, b) => `▲ ${mdp(a - b)} de IVA`;
  const pctMax = (a, b) => (b ? `${((a / b) * 100).toFixed(0)}% del máximo` : "—");
  const tope = Math.max(kp.max_con, kp.max_sin, 1);

  const kpisMontos = [
    { etiqueta: "Mínimo sin IVA", icono: "🪙", color: "#7A8CA5", valor: mdp(kp.min_sin), detalle: pctMax(kp.min_sin, kp.max_sin), porcentaje: (kp.min_sin / tope) * 100, titulo: moneda(kp.min_sin) },
    { etiqueta: "Máximo sin IVA", icono: "💼", color: "#636EFA", valor: mdp(kp.max_sin), detalle: "Base antes de IVA", porcentaje: (kp.max_sin / tope) * 100, titulo: moneda(kp.max_sin) },
    { etiqueta: "Mínimo con IVA", icono: "🧾", color: "#19D3F3", valor: mdp(kp.min_con), detalle: iva(kp.min_con, kp.min_sin), porcentaje: (kp.min_con / tope) * 100, titulo: moneda(kp.min_con) },
    { etiqueta: "Máximo con IVA", icono: "💰", color: "#00CC96", valor: mdp(kp.max_con), detalle: iva(kp.max_con, kp.max_sin), porcentaje: (kp.max_con / tope) * 100, titulo: moneda(kp.max_con) },
  ];
  const kpisFoco = [
    { etiqueta: "Unidades", icono: "🏢", color: "#636EFA", valor: entero(kf.unidades), detalle: `${pct(kf.unidades, kp.unidades).toFixed(0)}% del total`, porcentaje: pct(kf.unidades, kp.unidades) },
    { etiqueta: "Contratos", icono: "📄", color: "#19D3F3", valor: kf.contratos, detalle: `${pct(kf.contratos, kp.contratos).toFixed(0)}% del total`, porcentaje: pct(kf.contratos, kp.contratos) },
    { etiqueta: "Operarios máx.", icono: "👷", color: "#AB63FA", valor: entero(kf.op_max), detalle: `${pct(kf.op_max, kp.op_max).toFixed(0)}% del total`, porcentaje: pct(kf.op_max, kp.op_max) },
    { etiqueta: "Monto máx. c/IVA", icono: "💰", color: "#00CC96", valor: mdp(kf.max_con), detalle: `${pct(kf.max_con, kp.max_con).toFixed(0)}% del total`, porcentaje: pct(kf.max_con, kp.max_con) },
    { etiqueta: "Cobertura", icono: "🗺️", color: "#FFA15A", valor: `${kf.entidades} · ${kf.estados}`, detalle: "dependencias · estados", porcentaje: null },
  ];

  const kpisStats = [
    { etiqueta: "Media por contrato", icono: "📊", color: "#636EFA", valor: mdp(est.media), detalle: `${est.n} contrato(s)`, porcentaje: est.max ? (est.media / est.max) * 100 : null, titulo: moneda(est.media) },
    { etiqueta: "Mediana", icono: "🎯", color: "#AB63FA", valor: mdp(est.mediana), detalle: est.media && est.mediana < est.media ? "Por debajo de la media: pocos contratos grandes" : "Contrato típico", porcentaje: est.max ? (est.mediana / est.max) * 100 : null, titulo: moneda(est.mediana) },
    { etiqueta: "Desviación estándar", icono: "↔️", color: "#19D3F3", valor: mdp(est.desv), detalle: `Variación ${est.cv.toFixed(0)}% de la media`, porcentaje: Math.min(est.cv, 100), titulo: moneda(est.desv) },
    { etiqueta: "Percentil 90", icono: "📈", color: "#FFA15A", valor: mdp(est.p90), detalle: "El 10% de contratos lo supera", porcentaje: est.max ? (est.p90 / est.max) * 100 : null, titulo: moneda(est.p90) },
    { etiqueta: "Índice HHI", icono: "🧮", color: "#EF553B", valor: entero(conc.hhi), detalle: `Concentración ${conc.nivel} (por ${dim.toLowerCase()})`, porcentaje: Math.min(conc.hhi / 100, 100) },
    { etiqueta: "Regla 80/20", icono: "⚖️", color: "#00CC96", valor: `${conc.n80} de ${conc.n}`, detalle: `${dim.toLowerCase()}s suman el 80% de «${met}»`, porcentaje: conc.n ? (conc.n80 / conc.n) * 100 : null },
  ];

  const resumenChips = [
    ["🏛️", kp.entidades, "Entidades"], ["🗺️", kp.estados, "Estados"], ["🏢", entero(kp.unidades), "Unidades"], ["📄", kp.contratos, "Contratos"],
    ["👷", entero(kp.op_min), "Elem. mín."], ["👷", entero(kp.op_max), "Elem. máx."],
  ];

  function renderVista(grande, alto) {
    if (vista === "Composición") return <Composicion datos={composicion(dfFoco, dimKey, metKey, met)} metNombre={met} alto={alto} />;
    if (vista === "Vigencia") return <Vigencia datos={vigenciaDatos(dfFoco, grande)} grande={grande} />;
    if (vista === "Contratos") return <GridContratos datos={vigenciaDatos(dfFoco, true)} foco={foco} onSelect={alternarFoco} columnas={grande ? 36 : 24} />;
    if (vista === "Dispersión") return <Dispersion datos={dispersion(dfFoco)} alto={alto} grande={grande} />;
    return <Detalle datos={detalle(dfFoco, dim)} alto={alto} />;
  }

  const sinDatos = !cargando && df.length === 0;
  const conectado = !error && rows.length > 0;
  const vig = ins.vig;
  const vigTotal = vig ? Object.values(vig).reduce((a, b) => a + b, 0) : 0;

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Banner
        icono="📈"
        titulo="Resumen Global"
        subtitulo={`Servicios y contratos · ${periodoTxt}${filtrosTxt ? " · 🔎 " + filtrosTxt : ""}`}
        pills={[`🗓️ ${hoyTxt}`, <><span className="dot" />Live · filtros en tiempo real</>]}
      />
      {error && <div className="aviso" style={{ color: "var(--red)" }}>{error}</div>}
      {avisoFuente && <div className="aviso" role="alert" style={{ color: "var(--amber)" }}>⚠️ {avisoFuente}</div>}
      {aviso && <div className="nota" onClick={() => setAviso("")}>{aviso}</div>}
      {!cargando && !error && rows.length === 0 && (
        <div className="aviso">La tabla <b>{origen === "universal_contratos" ? "universal_contratos" : "servicios"}</b> de Supabase está vacía.{esAdmin && origen === "servicios" ? " Usa «Cargar Excel/CSV» en «Más filtros» para subir tu información." : " Carga la información en Supabase y pulsa «Actualizar datos»."}</div>
      )}

      <FiltrosBarra
        anios={anios} periodo={periodo} setPeriodo={setPeriodo} filtros={filtros} setFiltros={setFiltros} opcionesPor={opcionesPor}
        total={dfPeriodo.length} visibles={df.length} onActualizar={() => { cargar(); setActualizaciones((n) => n + 1); }} cargando={cargando}
        onCsv={() => descargarCsv(df)} hayDatos={df.length > 0}
        extra={esAdmin && origen === "servicios" ? <button type="button" className="btn" onClick={() => { setImportando(true); }}>⬆ Cargar Excel/CSV</button> : null}
      />
      <div className="fb-resumen" aria-label="Resumen de la vista">
        {resumenChips.map(([i, v, e]) => <span key={e}><span aria-hidden="true">{i}</span> <b>{v}</b> {e}</span>)}
      </div>

      <div className="rg rg-full">
        {/* ============ Tablero ============ */}
        <div className="rg-main">
          <div key={firma} style={{ display: "grid", gap: 16 }}>
            <Kpis items={kpisMontos} />
            <div className="insights">
              <div className="insight" style={{ "--i": 0 }}>
                <div className="eyebrow">🏆 Dependencia líder</div>
                <div className="insight-val" title={ins.dep?.nombre}>{ins.dep ? ins.dep.nombre : "—"}</div>
                <div className="insight-sub">{ins.dep ? `${mdp(ins.dep.monto)} · ${ins.dep.pct.toFixed(1)}% del total` : "Sin datos"}</div>
              </div>
              <div className="insight" style={{ "--i": 1 }}>
                <div className="eyebrow">📍 Estado líder</div>
                <div className="insight-val" title={ins.est?.nombre}>{ins.est ? ins.est.nombre : "—"}</div>
                <div className="insight-sub">{ins.est ? `${mdp(ins.est.monto)} · ${ins.est.pct.toFixed(1)}% del total` : "Sin datos"}</div>
              </div>
              <div className="insight" style={{ "--i": 2 }}>
                <div className="eyebrow">🎯 Concentración</div>
                <div className="insight-val">{ins.top3 ? `${ins.top3.pct.toFixed(1)}%` : "—"}</div>
                <div className="insight-sub">{ins.top3 ? `del monto en las ${ins.top3.n} mayores` : "Sin datos"}</div>
              </div>
              <div className="insight" style={{ "--i": 3 }}>
                <div className="eyebrow">🚦 Vigencia</div>
                {vigTotal > 0 ? (
                  <>
                    <div className="sem">
                      {ORDEN_ESTATUS.filter((n) => vig[n]).map((n) => <span key={n} style={{ width: `${(vig[n] / vigTotal) * 100}%`, background: COLOR_ESTATUS[n] }} />)}
                    </div>
                    <div className="sem-leg">
                      {ORDEN_ESTATUS.filter((n) => vig[n]).map((n) => <span key={n}><i style={{ background: COLOR_ESTATUS[n] }} />{vig[n]} {n.toLowerCase()}</span>)}
                    </div>
                  </>
                ) : (
                  <><div className="insight-val">—</div><div className="insight-sub">Sin fechas válidas</div></>
                )}
              </div>
            </div>
          </div>

          {sinDatos ? (
            <div className="aviso">No hay datos para el panel de servicios con los filtros actuales.</div>
          ) : (
            <section className="servicios">
              <button className="btn btn-icon zoom" onClick={() => setAmpliado(true)} title="Ampliar este panel" aria-label="Ampliar este panel">🔍</button>
              <div className="servicios-ctl">
                <div className="field"><span className="field-label">Desglosar por</span><Segmentado opciones={Object.keys(DIMENSIONES)} valor={dim} onChange={setDim} /></div>
                <div className="field"><span className="field-label">Medir</span><Segmentado opciones={Object.keys(METRICAS)} valor={met} onChange={setMet} /></div>
                <div className="field">
                  <span className="field-label">Enfocar en</span>
                  <select className="select" value={foco} onChange={(e) => setFoco(e.target.value)}>
                    <option value="Todos">Todos</option>
                    {serie.map((s) => <option key={s.nombre} value={s.nombre}>{s.nombre}</option>)}
                  </select>
                </div>
              </div>

              <div className="ph">
                <span className="ph-tit">Servicios · desglose por {dim.toLowerCase()}</span>
                <span className="ph-chip">Foco: {foco}</span>
                <span className="ph-chip">{periodoTxt}</span>
              </div>
              <div key={firmaPanel}><Kpis items={kpisFoco} /></div>

              <div className="servicios-cols">
                <CajaGrafica
                  titulo={`${met} · por ${dim.toLowerCase()}`}
                  subtitulo="Clic en una barra para enfocar"
                  onReiniciar={foco !== "Todos" ? () => setFoco("Todos") : null}
                >
                  <Ranking datos={serie} metNombre={met} foco={foco} grande={false} alto={340} onSelect={alternarFoco} />
                </CajaGrafica>
                <CajaGrafica
                  titulo={`Vista · ${vista.toLowerCase()}`}
                  clave={vista}
                  png={vista === "Composición" || vista === "Dispersión"}
                  onReiniciar={foco !== "Todos" ? () => setFoco("Todos") : null}
                >
                  <div style={{ marginBottom: 10 }}><Segmentado opciones={VISTAS} valor={vista} onChange={setVista} /></div>
                  {renderVista(false, 340)}
                </CajaGrafica>
              </div>
            </section>
          )}

          {!sinDatos && (
            <section className="servicios">
              <div className="ph">
                <span className="ph-tit">Mapa de la República</span>
                <span className="ph-chip">{periodoTxt}</span>
              </div>
              <MapaMexico rows={df} onFiltrarEstado={(nombre) => setFiltros((f) => ({ ...f, estado: [nombre] }))} />
            </section>
          )}

          {!sinDatos && (
            <section className="servicios">
              <div className="ph">
                <span className="ph-tit">Riesgo y crecimiento por dependencia</span>
                <span className="ph-chip">{periodoTxt}</span>
              </div>
              <RiesgoCrecimiento rows={df} />
            </section>
          )}

          {!sinDatos && (
            <section className="servicios analisis">
              <div className="ph">
                <span className="ph-tit">Análisis estadístico</span>
                <span className="ph-chip">Sobre monto máx. c/IVA por contrato</span>
                <span className="ph-chip">Foco: {foco}</span>
              </div>
              <div key={`st-${firmaPanel}`}><Kpis items={kpisStats} /></div>
              <div className="field" style={{ justifySelf: "start" }}>
                <span className="field-label">Gráfica</span>
                <Segmentado opciones={ANALISIS} valor={analisis} onChange={setAnalisis} />
              </div>
              <CajaGrafica
                key={`${analisis}-${firmaPanel}`}
                titulo={analisis === "Pareto" ? `Pareto · ${met} por ${dim.toLowerCase()}` : analisis === "Distribución" ? "Distribución de montos por contrato" : "Calendario de vencimientos"}
                subtitulo={analisis === "Pareto" ? "Clic en una barra para enfocar" : analisis === "Distribución" ? `Media ${mdp(est.media)} · mediana ${mdp(est.mediana)}` : "Contratos que terminan cada mes"}
                onReiniciar={foco !== "Todos" ? () => setFoco("Todos") : null}
              >
                {analisis === "Pareto" && <Pareto datos={par} metNombre={met} foco={foco} onSelect={alternarFoco} alto={360} />}
                {analisis === "Distribución" && <Distribucion cubos={cubos} media={est.media / 1e6} mediana={est.mediana / 1e6} alto={340} />}
                {analisis === "Vencimientos" && <Vencimientos datos={venc} alto={340} />}
              </CajaGrafica>
            </section>
          )}

          <div className="statusbar">
            <span>
              <span className={`dot ${conectado ? "" : "rojo"}`} />
              {conectado ? `Conectado · ${fuente} · ${kp.filas.toLocaleString("es-MX")} filas en vista` : "Sin datos / sin conexión"}
            </span>
            <span>{periodoTxt} · actualización #{actualizaciones} · {hora}</span>
          </div>
        </div>
      </div>

      {importando && (
        <ImportarServicios
          onCerrar={() => setImportando(false)}
          onListo={(n) => { setImportando(false); setAviso(`✅ Se cargaron ${n} registros en Supabase.`); setPeriodo(null); setFiltros(SIN_FILTROS); cargar(); }}
        />
      )}

      {ampliado && (
        <Modal titulo="🔍 Vista ampliada" onClose={() => setAmpliado(false)}>
          <div>
            <div className="sub-tit">Desglose por {dim.toLowerCase()} · {met}</div>
            <Ranking datos={serie} metNombre={met} foco={foco} grande alto={420} onSelect={alternarFoco} />
          </div>
          <div>
            <div style={{ marginBottom: 10 }}><Segmentado opciones={VISTAS} valor={vista} onChange={setVista} /></div>
            {renderVista(true, 520)}
          </div>
        </Modal>
      )}
    </div>
  );
}
