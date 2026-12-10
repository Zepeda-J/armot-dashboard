import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from "recharts";
import { cuboDe } from "../../lib/resumen";
import { MORADO, NARANJA, TICK, LINEA_EJE, REJILLA, CURSOR_BARRA, TooltipPlotly } from "../../lib/graficas";

/** Histograma de montos por contrato (millones) con la media y la mediana marcadas. */
export default function Distribucion({ cubos, media, mediana, alto }) {
  if (!cubos.length) return <div className="aviso">Sin contratos para mostrar la distribución.</div>;
  const cMedia = cuboDe(cubos, media);
  const cMed = cuboDe(cubos, mediana);
  return (
    <div style={{ width: "100%", height: alto }}>
      <ResponsiveContainer>
        <BarChart data={cubos} margin={{ top: 22, right: 14, bottom: 22, left: 0 }} barCategoryGap="3%">
          <CartesianGrid {...REJILLA} />
          <XAxis dataKey="etiqueta" tick={TICK} axisLine={LINEA_EJE} tickLine={false} label={{ value: "Monto máx. c/IVA por contrato (millones de $)", position: "insideBottom", offset: -14, fontSize: 11, fill: "var(--muted)" }} />
          <YAxis allowDecimals={false} width={34} tick={TICK} axisLine={false} tickLine={false} />
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={(v) => [`${v} contrato(s)`, "Frecuencia"]} titulo={(l) => `$${l} M`} />} />
          <Bar dataKey="n" name="Contratos" fill={MORADO} radius={[2, 2, 0, 0]} isAnimationActive animationDuration={800} />
          {cMedia && <ReferenceLine x={cMedia} stroke={NARANJA} strokeWidth={2} strokeDasharray="6 4" label={{ value: "Media", position: "top", fill: "var(--text)", fontSize: 11, fontWeight: 700 }} />}
          {cMed && <ReferenceLine x={cMed} stroke="var(--text)" strokeWidth={2} label={{ value: cMed === cMedia ? "" : "Mediana", position: "insideTop", fill: "var(--text)", fontSize: 11, fontWeight: 700 }} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
