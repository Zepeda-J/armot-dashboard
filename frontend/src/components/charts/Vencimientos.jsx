import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, Brush } from "recharts";
import { COLOR_ESTATUS } from "../../lib/resumen";
import { AZUL, TICK, LINEA_EJE, REJILLA, CURSOR_BARRA, TooltipPlotly } from "../../lib/graficas";

/** Calendario de vencimientos: contratos que terminan cada mes (color por urgencia) y su monto. Con control de rango inferior. */
export default function Vencimientos({ datos, alto }) {
  if (!datos.length || datos.every((d) => !d.contratos)) return <div className="aviso">No hay fechas de término para armar el calendario.</div>;
  const formato = (v, n) => (n === "Monto" ? [`$${Number(v).toLocaleString("es-MX", { maximumFractionDigits: 1 })} M`, n] : [v, n]);
  return (
    <div style={{ width: "100%", height: alto }}>
      <div className="legend" style={{ marginBottom: 4 }}>
        {["Vencido", "Por vencer", "Vigente"].map((e) => <span key={e}><i style={{ background: COLOR_ESTATUS[e] }} />{e}</span>)}
        <span><i style={{ background: AZUL, borderRadius: 2, height: 3, marginTop: 5 }} />Monto ($ M)</span>
      </div>
      <ResponsiveContainer>
        <ComposedChart data={datos} margin={{ top: 8, right: 10, bottom: 4, left: 0 }}>
          <CartesianGrid {...REJILLA} />
          <XAxis dataKey="etiqueta" tick={TICK} axisLine={LINEA_EJE} tickLine={false} interval={0} angle={-35} textAnchor="end" height={48} />
          <YAxis yAxisId="c" allowDecimals={false} width={30} tick={TICK} axisLine={false} tickLine={false} />
          <YAxis yAxisId="m" orientation="right" width={48} tick={TICK} axisLine={false} tickLine={false} tickFormatter={(v) => `$${v.toFixed(0)}M`} />
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={formato} />} />
          <Bar yAxisId="c" dataKey="contratos" name="Contratos que vencen" radius={[3, 3, 0, 0]} isAnimationActive animationDuration={800}>
            {datos.map((d) => <Cell key={d.clave} fill={COLOR_ESTATUS[d.estatus]} />)}
          </Bar>
          <Line yAxisId="m" type="monotone" dataKey="monto" name="Monto" stroke={AZUL} strokeWidth={2.2} dot={false} isAnimationActive animationDuration={1100} />
          {datos.length > 8 && <Brush dataKey="etiqueta" height={22} stroke="var(--axis)" fill="var(--card-2)" travellerWidth={8} tickFormatter={() => ""} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
