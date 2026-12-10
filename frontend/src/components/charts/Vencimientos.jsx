import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell } from "recharts";
import { COLOR_ESTATUS } from "../../lib/resumen";

const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)" };

/** Calendario de vencimientos: contratos que terminan cada mes (color por urgencia) y su monto. */
export default function Vencimientos({ datos, alto }) {
  if (!datos.length || datos.every((d) => !d.contratos)) return <div className="aviso">No hay fechas de término para armar el calendario.</div>;
  return (
    <div style={{ width: "100%", height: alto }}>
      <div className="legend" style={{ marginBottom: 4 }}>
        {["Vencido", "Por vencer", "Vigente"].map((e) => <span key={e}><i style={{ background: COLOR_ESTATUS[e] }} />{e}</span>)}
        <span><i style={{ background: "#2563eb", borderRadius: 2, height: 3, marginTop: 5 }} />Monto ($ M)</span>
      </div>
      <ResponsiveContainer>
        <ComposedChart data={datos} margin={{ top: 8, right: 10, bottom: 4, left: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 10.5, fill: "currentColor" }} interval={0} angle={-35} textAnchor="end" height={48} />
          <YAxis yAxisId="c" allowDecimals={false} width={30} tick={{ fontSize: 11, fill: "currentColor" }} />
          <YAxis yAxisId="m" orientation="right" width={48} tick={{ fontSize: 11, fill: "currentColor" }} tickFormatter={(v) => `$${v.toFixed(0)}M`} />
          <Tooltip contentStyle={tip} formatter={(v, n) => (n === "Monto" ? [`$${Number(v).toLocaleString("es-MX", { maximumFractionDigits: 1 })} M`, n] : [v, n])} />
          <Bar yAxisId="c" dataKey="contratos" name="Contratos que vencen" radius={[6, 6, 0, 0]} isAnimationActive animationDuration={800}>
            {datos.map((d) => <Cell key={d.clave} fill={COLOR_ESTATUS[d.estatus]} />)}
          </Bar>
          <Line yAxisId="m" type="monotone" dataKey="monto" name="Monto" stroke="#2563eb" strokeWidth={2.2} dot={false} isAnimationActive animationDuration={1100} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
