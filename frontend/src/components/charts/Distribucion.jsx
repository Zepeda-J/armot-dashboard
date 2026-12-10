import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from "recharts";
import { cuboDe } from "../../lib/resumen";

const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 10, color: "var(--text)" };

/** Histograma de montos por contrato (millones) con la media y la mediana marcadas. */
export default function Distribucion({ cubos, media, mediana, alto }) {
  if (!cubos.length) return <div className="aviso">Sin contratos para mostrar la distribución.</div>;
  const cMedia = cuboDe(cubos, media);
  const cMed = cuboDe(cubos, mediana);
  return (
    <div style={{ width: "100%", height: alto }}>
      <ResponsiveContainer>
        <BarChart data={cubos} margin={{ top: 22, right: 14, bottom: 22, left: 0 }} barCategoryGap="6%">
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis dataKey="etiqueta" tick={{ fontSize: 10.5, fill: "currentColor" }} label={{ value: "Monto máx. c/IVA por contrato (millones de $)", position: "insideBottom", offset: -14, fontSize: 11, fill: "currentColor" }} />
          <YAxis allowDecimals={false} width={34} tick={{ fontSize: 11, fill: "currentColor" }} />
          <Tooltip cursor={{ fill: "rgba(128,128,128,0.1)" }} contentStyle={tip} formatter={(v) => [`${v} contrato(s)`, "Frecuencia"]} labelFormatter={(l) => `$${l} M`} />
          <Bar dataKey="n" name="Contratos" fill="#0ea5e9" radius={[6, 6, 0, 0]} isAnimationActive animationDuration={800} />
          {cMedia && <ReferenceLine x={cMedia} stroke="#f59e0b" strokeWidth={2} label={{ value: "Media", position: "top", fill: "#f59e0b", fontSize: 11 }} />}
          {cMed && <ReferenceLine x={cMed} stroke="#8b5cf6" strokeWidth={2} strokeDasharray="5 3" label={{ value: cMed === cMedia ? "" : "Mediana", position: "insideTop", fill: "#8b5cf6", fontSize: 11 }} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
