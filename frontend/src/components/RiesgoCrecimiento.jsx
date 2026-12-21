import { useMemo, useState } from "react";
import { PALETA, ORDEN_ESTATUS, estatusVigencia, parseFecha, esVacio, mdp, entero } from "../lib/resumen";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const W = 640, H = 300, M = { l: 52, r: 16, t: 14, b: 28 };

/** Tabla de riesgo por dependencia + gráfica de crecimiento acumulado del monto contratado. rows = filas ya filtradas. */
export default function RiesgoCrecimiento({ rows }) {
  const [foco, setFoco] = useState(null);

  const { deps, serie, meses, total, maxY } = useMemo(() => {
    const por = {};
    for (const r of rows) {
      const d = esVacio(r.dependencia) ? "—" : String(r.dependencia).trim();
      const a = (por[d] ||= { dep: d, n: 0, monto: 0, operarios: 0, porVencer: 0, vencidos: 0, plazos: [], mayor: 0, mensual: {} });
      const monto = num(r.monto_max_con_iva);
      a.n += 1; a.monto += monto; a.operarios += num(r.operarios_max); a.mayor = Math.max(a.mayor, monto);
      const ini = parseFecha(r.fecha_inicio), fin = parseFecha(r.fecha_termino);
      const est = estatusVigencia(fin);
      if (est === "Por vencer") a.porVencer += 1;
      if (est === "Vencido") a.vencidos += 1;
      if (ini && fin) a.plazos.push((fin - ini) / 2629800000);
      if (ini) { const k = ini.getFullYear() * 12 + ini.getMonth(); a.mensual[k] = (a.mensual[k] || 0) + monto; }
    }
    const deps = Object.values(por).sort((a, b) => b.monto - a.monto);
    const claves = deps.flatMap((d) => Object.keys(d.mensual).map(Number));
    const meses = [];
    if (claves.length) for (let k = Math.min(...claves); k <= Math.max(...claves); k += 1) meses.push(k);
    const acum = (fn) => { let s = 0; return meses.map((k) => (s += fn(k))); };
    const serie = deps.map((d, i) => ({ dep: d.dep, color: PALETA[i % PALETA.length], y: acum((k) => d.mensual[k] || 0) }));
    const total = acum((k) => deps.reduce((t, d) => t + (d.mensual[k] || 0), 0));
    return { deps, serie, meses, total, maxY: Math.max(1, ...total) };
  }, [rows]);

  const montoTotal = deps.reduce((t, d) => t + d.monto, 0) || 1;
  const pctMax = Math.max(1, ...deps.map((d) => (d.monto / montoTotal) * 100));
  const px = (i) => M.l + (meses.length > 1 ? (i / (meses.length - 1)) * (W - M.l - M.r) : 0);
  const py = (v) => H - M.b - (v / maxY) * (H - M.t - M.b);
  const ruta = (ys) => ys.map((v, i) => `${i ? "L" : "M"}${px(i).toFixed(1)},${py(v).toFixed(1)}`).join("");
  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((f) => f * maxY);
  const ticksX = meses.map((k, i) => ({ k, i })).filter(({ k }) => k % 12 === 0 || meses.length < 14);
  const sinDatos = !deps.length;

  return (
    <div className="rc">
      <div className="rc-tabla">
        <div className="rc-tit"><b>Riesgo y concentración por dependencia</b><span className="mx-nota">Clic en una fila para resaltarla en la gráfica</span></div>
        <div className="rc-scroll">
          <table>
            <thead><tr><th>Dependencia</th><th className="n">Monto c/IVA</th><th className="n">% del total</th><th className="n">Contratos</th><th className="n">Operarios</th><th className="n">Por vencer</th><th className="n">Vencidos</th><th className="n">Plazo</th></tr></thead>
            <tbody>
              {deps.map((d, i) => {
                const pl = d.plazos.length ? d.plazos.reduce((a, b) => a + b, 0) / d.plazos.length : null;
                const pct = (d.monto / montoTotal) * 100;
                const alto = pct >= 30 || (d.n && d.porVencer / d.n >= 0.3);
                return (
                  <tr key={d.dep} className={foco === d.dep ? "on" : ""} tabIndex={0} aria-selected={foco === d.dep}
                    onClick={() => setFoco(foco === d.dep ? null : d.dep)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setFoco(foco === d.dep ? null : d.dep))}>
                    <td><i style={{ background: PALETA[i % PALETA.length] }} />{d.dep}</td>
                    <td className="n">{mdp(d.monto)}</td>
                    <td className="n"><span className="rc-barra"><s style={{ width: `${(pct / pctMax) * 100}%` }} /></span>{pct.toFixed(1)}%{alto && <em title="Concentración alta o muchos contratos por vencer">⚠</em>}</td>
                    <td className="n">{entero(d.n)}</td>
                    <td className="n">{entero(d.operarios)}</td>
                    <td className={`n${d.porVencer ? " warn" : ""}`}>{d.porVencer}</td>
                    <td className={`n${d.vencidos ? " mal" : ""}`}>{d.vencidos}</td>
                    <td className="n">{pl == null ? "—" : `${pl.toFixed(1)} m`}</td>
                  </tr>
                );
              })}
              {sinDatos && <tr><td colSpan="8" className="mx-nota">Sin contratos con los filtros actuales.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rc-graf">
        <div className="rc-tit"><b>Crecimiento acumulado del monto contratado</b><span className="mx-nota">por fecha de inicio</span></div>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monto acumulado contratado por dependencia">
          {ticksY.map((v, i) => (<g key={i}><line x1={M.l} x2={W - M.r} y1={py(v)} y2={py(v)} className="rc-rejilla" /><text x={M.l - 8} y={py(v) + 3} textAnchor="end">{mdp(v)}</text></g>))}
          {ticksX.map(({ k, i }) => <text key={k} x={px(i)} y={H - 8} textAnchor="middle">{k % 12 === 0 || meses.length < 14 ? `${MESES[k % 12]} ${String(Math.floor(k / 12)).slice(2)}` : ""}</text>)}
          {serie.map((s) => (
            <path key={s.dep} d={ruta(s.y)} fill="none" stroke={s.color} strokeWidth={foco === s.dep ? 3 : 1.6} opacity={foco && foco !== s.dep ? 0.15 : 0.95} strokeLinejoin="round" className="rc-linea" />
          ))}
          {meses.length > 0 && <path d={ruta(total)} fill="none" className="rc-total" strokeWidth="2" strokeDasharray="5 4" />}
        </svg>
        <div className="rc-leyenda">
          {serie.slice(0, 8).map((s) => (
            <button key={s.dep} type="button" className={foco === s.dep ? "on" : ""} onClick={() => setFoco(foco === s.dep ? null : s.dep)}><i style={{ background: s.color }} />{s.dep}</button>
          ))}
          <span><i className="rc-ptotal" />Total</span>
        </div>
      </div>
    </div>
  );
}
