import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine, Cell } from "recharts";
import { fmtValor } from "../../lib/resumen";
import { esMonto } from "../../lib/resumen";

const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)" };

/** Pareto: barras ordenadas + línea de porcentaje acumulado y marca del 80 %. Clic en una barra = enfocar. */
export default function Pareto({ datos, metNombre, foco, onSelect, alto }) {
  if (!datos.length) return <div className="aviso">Sin datos para el Pareto.</div>;
  const esc = esMonto(metNombre) ? 1e6 : 1;
  const filas = datos.map((d) => ({ ...d, valor: d.valor / esc }));
  return (
    <div style={{ width: "100%", height: alto }}>
      <ResponsiveContainer>
        <ComposedChart data={filas} margin={{ top: 14, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="nombre" interval={0} angle={-28} textAnchor="end" height={78} tick={{ fontSize: 10.5, fill: "currentColor" }} tickFormatter={(t) => (t.length > 16 ? `${t.slice(0, 15)}…` : t)} />
          <YAxis yAxisId="v" tick={{ fontSize: 11, fill: "currentColor" }} width={52} tickFormatter={(v) => (esMonto(metNombre) ? `$${v.toFixed(0)}M` : v.toLocaleString("es-MX"))} />
          <YAxis yAxisId="p" orientation="right" domain={[0, 100]} tickFormatter={(v) => `${v}%`} tick={{ fontSize: 11, fill: "currentColor" }} width={42} />
          <Tooltip
            contentStyle={tip}
            formatter={(v, n) => (n === "Acumulado" ? [`${Number(v).toFixed(1)} %`, n] : [fmtValor(metNombre, v), metNombre])}
          />
          <ReferenceLine yAxisId="p" y={80} stroke="#ef4444" strokeDasharray="5 4" label={{ value: "80 %", position: "insideTopRight", fill: "#ef4444", fontSize: 11 }} />
          <Bar yAxisId="v" dataKey="valor" name={metNombre} radius={[6, 6, 0, 0]} isAnimationActive animationDuration={800} onClick={(d) => onSelect?.(d.nombre)} cursor="pointer">
            {filas.map((f) => <Cell key={f.nombre} fill={foco === "Todos" || f.nombre === foco ? "#2563eb" : "rgba(148,163,184,0.5)"} />)}
          </Bar>
          <Line yAxisId="p" type="monotone" dataKey="acum" name="Acumulado" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3.5, fill: "#f59e0b" }} isAnimationActive animationDuration={1100} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
