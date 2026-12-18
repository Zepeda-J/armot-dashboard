import { useMemo, useState } from "react";
import { ESTADOS, ESTADO_POR_ID, idEstado } from "../lib/estadosMx";
import { GEO, VIEWBOX } from "../lib/estadosGeo";
import { COLOR_ESTATUS, ORDEN_ESTATUS, estatusVigencia, parseFecha, esVacio, mdp, entero } from "../lib/resumen";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const METS = {
  Monto: { f: (a) => a.monto, t: (v) => mdp(v) },
  Operarios: { f: (a) => a.operarios, t: (v) => entero(v) },
  Servicios: { f: (a) => a.servicios, t: (v) => entero(v) },
  "Por vencer": { f: (a) => a.vig["Por vencer"], t: (v) => entero(v) },
};
const [VW, VH] = VIEWBOX;
const IDS = Object.keys(GEO);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const colorBarra = (i, n) => `hsl(${Math.round(235 - 215 * (n > 1 ? i / (n - 1) : 0))}, 72%, 55%)`;

/** Mapa coroplético de México: cada estado se colorea por la métrica; clic = zoom al estado + detalle. rows = filas ya filtradas. */
export default function MapaMexico({ rows, onFiltrarEstado }) {
  const [met, setMet] = useState("Monto");
  const [sel, setSel] = useState(null);
  const [hover, setHover] = useState(null);
  const [meses, setMeses] = useState([]); // claves AAAAMM elegidas en la gráfica de vencimientos

  // Contratos que terminan cada mes (siempre sobre todas las filas, para que la gráfica no cambie al filtrar)
  const barras = useMemo(() => {
    const cuenta = new Map();
    for (const r of rows) {
      const f = parseFecha(r.fecha_termino);
      if (!f) continue;
      const k = f.getFullYear() * 100 + f.getMonth() + 1;
      cuenta.set(k, (cuenta.get(k) || 0) + 1);
    }
    if (!cuenta.size) return [];
    const ks = [...cuenta.keys()].sort((a, b) => a - b);
    const out = [];
    let y = Math.floor(ks[0] / 100), m = ks[0] % 100;
    const fin = ks[ks.length - 1];
    while (y * 100 + m <= fin && out.length < 48) {
      const k = y * 100 + m;
      out.push({ k, n: cuenta.get(k) || 0, etiqueta: `${MESES[m - 1]} ${String(y).slice(2)}` });
      m += 1; if (m > 12) { m = 1; y += 1; }
    }
    return out;
  }, [rows]);
  const filas = useMemo(() => {
    if (!meses.length) return rows;
    return rows.filter((r) => {
      const f = parseFecha(r.fecha_termino);
      return f && meses.includes(f.getFullYear() * 100 + f.getMonth() + 1);
    });
  }, [rows, meses]);
  const alternarMes = (k) => setMeses((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));

  const { por, sinEstado } = useMemo(() => {
    const por = {};
    let sinEstado = 0;
    for (const r of filas) {
      const id = idEstado(r.estado);
      if (!id) { sinEstado += 1; continue; }
      const a = (por[id] ||= { id, crudo: String(r.estado).trim(), servicios: 0, operarios: 0, monto: 0, vig: Object.fromEntries(ORDEN_ESTATUS.map((e) => [e, 0])), deps: {}, contratos: [] });
      a.servicios += num(r.unidades) || 1;
      a.operarios += num(r.operarios_max);
      a.monto += num(r.monto_max_con_iva);
      const est = estatusVigencia(parseFecha(r.fecha_termino));
      a.vig[est] += 1;
      const d = esVacio(r.dependencia) ? "—" : String(r.dependencia).trim();
      a.deps[d] = (a.deps[d] || 0) + 1;
      a.contratos.push({ no: esVacio(r.no_contrato) ? "s/n" : r.no_contrato, dep: d, emp: r.empresa, fin: r.fecha_termino, monto: num(r.monto_max_con_iva), est });
    }
    return { por, sinEstado };
  }, [filas]);

  const M = METS[met];
  const max = Math.max(1, ...Object.values(por).map(M.f));
  const tot = useMemo(() => Object.values(por).reduce((t, a) => ({ servicios: t.servicios + a.servicios, operarios: t.operarios + a.operarios, monto: t.monto + a.monto, estados: t.estados + 1 }), { servicios: 0, operarios: 0, monto: 0, estados: 0 }), [por]);

  // Zoom: encuadra el estado elegido dentro del lienzo
  let tf = "translate(0px,0px) scale(1)", z = 1;
  if (sel && GEO[sel]) {
    const [x0, y0, x1, y1] = GEO[sel].b;
    z = Math.max(1.4, Math.min(7, Math.min(VW / ((x1 - x0) * 1.9), VH / ((y1 - y0) * 1.9))));
    tf = `translate(${(VW / 2 - z * (x0 + x1) / 2).toFixed(1)}px,${(VH / 2 - z * (y0 + y1) / 2).toFixed(1)}px) scale(${z.toFixed(2)})`;
  }
  const lider = useMemo(() => Object.values(por).sort((a, b) => b.monto - a.monto)[0], [por]);
  const nTotal = rows.length || 1;
  const GW = 460;
  const maxBarra = Math.max(1, ...barras.map((b) => b.n));
  const promBarra = barras.length ? barras.reduce((a, b) => a + b.n, 0) / barras.length : 0;
  const alternar = (id) => setSel((s) => (s === id ? null : id));
  const det = sel ? por[sel] : null;
  const maxDep = det ? Math.max(...Object.values(det.deps)) : 1;
  const vigTot = det ? Object.values(det.vig).reduce((a, b) => a + b, 0) || 1 : 1;
  const base = sel ? (det || { servicios: 0, operarios: 0, monto: 0 }) : tot;
  const h = hover && GEO[hover] ? hover : null;
  const hv = h && por[h] ? M.f(por[h]) : null;

  return (
    <div className="mx">
      <div className="mx-top mx-filtros">
        <div className="field"><span className="field-label">Vista del mapa</span>
          <div className="seg" role="group" aria-label="Métrica del mapa">
            {Object.keys(METS).map((n) => <button key={n} type="button" className={met === n ? "on" : ""} onClick={() => setMet(n)}>{n}</button>)}
          </div>
        </div>
        <label className="field"><span className="field-label">Ir a un estado</span>
          <select className="select" value={sel || ""} onChange={(e) => setSel(e.target.value || null)} aria-label="Ir a un estado">
            <option value="">Todo el país</option>
            {ESTADOS.filter((e) => por[e.id]).map((e) => <option key={e.id} value={e.id}>{e.nombre}</option>)}
          </select>
        </label>
        <div className="field"><span className="field-label">Meses de vencimiento</span>
          <span className="mx-nota">{meses.length ? `${meses.length} elegido${meses.length > 1 ? "s" : ""}` : "Todos · haz clic en las barras"}</span>
        </div>
        <button type="button" className="btn" disabled={!meses.length} onClick={() => setMeses([])}>Borrar meses</button>
      </div>
      <div className="mx-kpis">
        <div><small>Servicios en vista</small><b>{entero(tot.servicios)}</b><em>{Math.round((filas.length / nTotal) * 100)}% de los contratos</em></div>
        <div><small>Operarios (máx.)</small><b>{entero(tot.operarios)}</b><em>{tot.estados} de 32 estados</em></div>
        <div><small>Monto máx. c/IVA</small><b>{mdp(tot.monto)}</b><em>{sinEstado ? `${sinEstado} filas sin estado reconocido` : "todas con estado"}</em></div>
        <div><small>Estado con más monto</small><b>{lider ? ESTADO_POR_ID[lider.id].nombre : "—"}</b><em>{lider ? mdp(lider.monto) : "sin datos"}</em></div>
      </div>
      <div className="mx-cols">
        <div className="mx-marco">
          <svg viewBox={`-16 -16 ${VW + 32} ${VH + 32}`} role="group" aria-label="Mapa de México coloreado por estado">
            <g className="mx-zg" style={{ transform: tf }}>
              {IDS.map((id) => {
                const a = por[id];
                const t = a ? Math.sqrt(M.f(a) / max) : 0;
                const activo = id === sel;
                return (
                  <path key={id} d={GEO[id].d} vectorEffect="non-scaling-stroke"
                    className={`mx-edo${a ? "" : " vacio"}${activo ? " sel" : ""}${sel && !activo ? " tenue" : ""}`}
                    style={a ? { fill: `color-mix(in srgb, var(--mx-hi) ${Math.round(8 + t * 92)}%, var(--mx-lo))` } : undefined}
                    tabIndex={a ? 0 : -1} role="button" aria-pressed={activo}
                    aria-label={`${GEO[id].n}: ${a ? `${met} ${M.t(M.f(a))}` : "sin contratos"}`}
                    onClick={() => alternar(id)}
                    onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), alternar(id))}
                    onMouseEnter={() => setHover(id)} onMouseLeave={() => setHover(null)}
                    onFocus={() => setHover(id)} onBlur={() => setHover(null)} />
                );
              })}
              {sel && GEO[sel] && <path d={GEO[sel].d} className="mx-borde" vectorEffect="non-scaling-stroke" />}
            </g>
          </svg>
          {h && (
            <div className="mx-tip" role="status"><b>{GEO[h].n}</b>{hv != null ? <span>{met}: {M.t(hv)}</span> : <span>Sin contratos</span>}</div>
          )}
          <div className="mx-escala" aria-hidden="true"><span>0</span><i /><span>{M.t(max)}</span></div>
          {sel && <button type="button" className="btn mx-rst" onClick={() => setSel(null)}>Ver todo el país</button>}
        </div>

        <div className="mx-der">
        <div className="mx-graf">
          <div className="mx-gt"><b>Contratos por mes de vencimiento</b><span className="mx-nota">Clic en una barra para filtrar el mapa</span></div>
          <svg viewBox={`0 0 ${GW} 190`} role="group" aria-label="Contratos por mes de vencimiento">
            {barras.map((b, i) => {
              const w = (GW - 20) / barras.length, h = (b.n / maxBarra) * 140, x = 10 + i * w, on = !meses.length || meses.includes(b.k);
              return (
                <g key={b.k} className="mx-barra" tabIndex={0} role="button" aria-pressed={meses.includes(b.k)} aria-label={`${b.etiqueta}: ${b.n} contratos`}
                  onClick={() => alternarMes(b.k)} onKeyDown={(ev) => (ev.key === "Enter" || ev.key === " ") && (ev.preventDefault(), alternarMes(b.k))}>
                  <title>{`${b.etiqueta}: ${b.n} contratos`}</title>
                  <rect x={x + 1} y={160 - h} width={Math.max(2, w - 2)} height={Math.max(h, 1)} rx="2" fill={colorBarra(i, barras.length)} opacity={on ? 1 : 0.22} />
                  <rect x={x} y="10" width={w} height="150" fill="transparent" />
                  {(barras.length <= 14 || i % Math.ceil(barras.length / 12) === 0) && <text x={x + w / 2} y="178" textAnchor="middle">{b.etiqueta}</text>}
                </g>
              );
            })}
            {barras.length > 0 && <line x1="10" x2={GW - 10} y1={160 - (promBarra / maxBarra) * 140} y2={160 - (promBarra / maxBarra) * 140} className="mx-prom" />}
          </svg>
          <span className="mx-nota">Línea punteada: promedio mensual ({promBarra.toFixed(1)})</span>
        </div>
        <aside className="mx-panel" aria-live="polite">
          <div className="mx-ph">
            <div><small>{sel ? "Estado" : "Todo el país"}</small><h3>{sel ? ESTADO_POR_ID[sel].nombre : "Selecciona un estado"}</h3></div>
            <span className="mx-pill">{entero(base.servicios)} servicios</span>
          </div>
          <div className="mx-k3">
            <div><small>Operarios (máx.)</small><b>{entero(base.operarios)}</b></div>
            <div><small>Monto máx. c/IVA</small><b>{mdp(base.monto)}</b></div>
            <div><small>Dependencias</small><b>{det ? Object.keys(det.deps).length : "—"}</b></div>
          </div>
          {sel && !det && <p className="mx-nota">Este estado no tiene contratos con los filtros actuales.</p>}
          {det ? (
            <>
              <h4>Vigencia</h4>
              <div className="sem">{ORDEN_ESTATUS.filter((n) => det.vig[n]).map((n) => <span key={n} style={{ width: `${(det.vig[n] / vigTot) * 100}%`, background: COLOR_ESTATUS[n] }} />)}</div>
              <div className="sem-leg">{ORDEN_ESTATUS.filter((n) => det.vig[n]).map((n) => <span key={n}><i style={{ background: COLOR_ESTATUS[n] }} />{det.vig[n]} {n.toLowerCase()}</span>)}</div>
              <h4>Servicios por dependencia</h4>
              {Object.entries(det.deps).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, v]) => (
                <div key={n} className="mx-dr"><span title={n}>{n}</span><i><s style={{ width: `${Math.max(4, (v / maxDep) * 100)}%` }} /></i><b>{v}</b></div>
              ))}
              <h4>Contratos de mayor monto</h4>
              <div className="mx-ct">
                {[...det.contratos].sort((a, b) => b.monto - a.monto).slice(0, 5).map((c, i) => (
                  <div key={i} className="mx-cr"><i style={{ background: COLOR_ESTATUS[c.est] }} /><div><b>{c.no}</b><small>{c.dep}{c.emp ? ` · ${c.emp}` : ""}</small></div><div className="r"><b>{mdp(c.monto)}</b><small>{c.fin ? `hasta ${String(c.fin).slice(0, 10)}` : "sin fecha"}</small></div></div>
                ))}
              </div>
              {onFiltrarEstado && <button type="button" className="btn" onClick={() => onFiltrarEstado(det.crudo)}>Filtrar todo el tablero por este estado</button>}
            </>
          ) : !sel && <p className="mx-nota">Haz clic en un estado para acercar el mapa y ver sus servicios, operarios, montos y vigencias.</p>}
        </aside>
        </div>
      </div>
    </div>
  );
}
