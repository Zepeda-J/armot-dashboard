import { ScatterChart, Scatter, XAxis, YAxis, ZAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { PALETA, entero } from "../../lib/resumen";
import { TICK, LINEA_EJE, REJILLA_XY, CURSOR_LINEA, TooltipPlotly } from "../../lib/graficas";

export default function Dispersion({ datos, alto, grande }) {
  if (!datos.length) return <div className="aviso">No hay datos para la gráfica de dispersión.</div>;
  const formato = (v, n) => (n === "Monto" ? [`$${Number(v).toLocaleString("es-MX", { maximumFractionDigits: 2 })} M`, n] : [entero(v), n]);
  return (
    <div style={{ width: "100%", height: alto }}>
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 10, right: 16, bottom: 18, left: 4 }}>
          <CartesianGrid {...REJILLA_XY} />
          <XAxis type="number" dataKey="unidades" name="Unidades" tick={TICK} axisLine={LINEA_EJE} tickLine={false} label={{ value: "Número de unidades", position: "insideBottom", offset: -10, fontSize: 11, fill: "var(--muted)" }} />
          <YAxis type="number" dataKey="monto" name="Monto" tickFormatter={(v) => `$${v.toFixed(0)} M`} tick={TICK} axisLine={false} tickLine={false} width={64} />
          <ZAxis type="number" dataKey="operarios" range={grande ? [120, 1400] : [60, 600]} name="Operarios máx." />
          <Tooltip cursor={CURSOR_LINEA} content={<TooltipPlotly formato={formato} titulo={(_, p) => p?.[0]?.payload?.nombre} />} />
          {grande && <Legend wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />}
          {datos.map((d, i) => (
            <Scatter key={d.nombre} name={d.nombre} data={[d]} fill={PALETA[i % PALETA.length]} fillOpacity={0.8} stroke="var(--card)" />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
