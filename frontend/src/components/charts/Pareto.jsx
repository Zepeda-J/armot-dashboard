import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Cell, Legend } from "recharts";
import { fmtValor, esMonto } from "../../lib/resumen";
import { AZUL, ROJO, APAGADO, TICK, LINEA_EJE, REJILLA, CURSOR_BARRA, TooltipPlotly } from "../../lib/graficas";

/** Pareto: barras ordenadas + línea de porcentaje acumulado y marca del 80 %. Clic en una barra = enfocar. */
export default function Pareto({ datos, metNombre, foco, onSelect, alto }) {
  if (!datos.length) return <div className="aviso">Sin datos para el Pareto.</div>;
  const esc = esMonto(metNombre) ? 1e6 : 1;
  const filas = datos.map((d) => ({ ...d, valor: d.valor / esc }));
  const formato = (v, n) => (n === "% acumulado" ? [`${Number(v).toFixed(1)} %`, n] : [fmtValor(metNombre, v), metNombre]);
  return (
    <div style={{ width: "100%", height: alto }}>
      <ResponsiveContainer>
        <ComposedChart data={filas} margin={{ top: 8, right: 8, bottom: 4, left: 0 }}>
          <CartesianGrid {...REJILLA} />
          <XAxis dataKey="nombre" interval={0} angle={-28} textAnchor="end" height={78} tick={TICK} axisLine={LINEA_EJE} tickLine={false} tickFormatter={(t) => (t.length > 16 ? `${t.slice(0, 15)}…` : t)} />
          <YAxis yAxisId="v" tick={TICK} axisLine={false} tickLine={false} width={52} tickFormatter={(v) => (esMonto(metNombre) ? `$${v.toFixed(0)}M` : v.toLocaleString("es-MX"))} />
          <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v} %`} tick={TICK} axisLine={false} tickLine={false} width={46} />
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={formato} />} />
          <Legend verticalAlign="top" align="left" height={30} iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />
          <ReferenceLine yAxisId="p" y={80} stroke="var(--muted)" strokeDasharray="5 4" label={{ value: "80 %", position: "insideTopRight", fill: "var(--muted)", fontSize: 11 }} />
          <Bar yAxisId="v" dataKey="valor" name={metNombre} radius={[3, 3, 0, 0]} isAnimationActive animationDuration={800} onClick={(d) => onSelect?.(d.nombre)} cursor="pointer">
            {filas.map((f) => <Cell key={f.nombre} fill={foco === "Todos" || f.nombre === foco ? AZUL : APAGADO} stroke={f.nombre === foco ? "var(--text)" : "none"} strokeWidth={2} />)}
          </Bar>
          <Line yAxisId="p" type="monotone" dataKey="acum" name="% acumulado" stroke={ROJO} strokeWidth={2.5} dot={{ r: 3.5, fill: "var(--card)", stroke: ROJO, strokeWidth: 2 }} activeDot={{ r: 5 }} isAnimationActive animationDuration={1100} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
