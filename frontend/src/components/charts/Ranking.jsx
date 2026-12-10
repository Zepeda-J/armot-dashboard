import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, LabelList } from "recharts";
import { fmtValor, esMonto, topConOtros } from "../../lib/resumen";
import { AZUL, APAGADO, TICK, CURSOR_BARRA, TooltipPlotly } from "../../lib/graficas";

export default function Ranking({ datos, metNombre, foco, grande, alto, onSelect }) {
  if (!datos.length) return <div className="aviso">Sin datos para este desglose.</div>;
  const esc = esMonto(metNombre) ? 1e6 : 1;
  const base = grande ? datos : topConOtros(datos, foco);
  const filas = base.map((d) => ({ nombre: d.nombre, valor: d.valor / esc }));
  const max = Math.max(...filas.map((f) => f.valor), 0.0001);
  const altoReal = grande ? Math.max(alto, filas.length * 34 + 30) : Math.max(alto, filas.length * 30 + 20);

  return (
    <div style={{ width: "100%", height: altoReal }}>
      <ResponsiveContainer>
        <BarChart data={filas} layout="vertical" margin={{ top: 4, right: 84, bottom: 4, left: 4 }} barCategoryGap="28%">
          <XAxis type="number" hide domain={[0, max * 1.05]} />
          <YAxis type="category" dataKey="nombre" width={grande ? 190 : 120} tick={{ ...TICK, fontSize: grande ? 12 : 11 }} axisLine={false} tickLine={false} />
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={(v) => [fmtValor(metNombre, v), metNombre]} />} />
          <Bar dataKey="valor" radius={[0, 3, 3, 0]} isAnimationActive animationDuration={650} cursor={onSelect ? "pointer" : undefined} onClick={(d) => onSelect && !/^Otros \(/.test(d.nombre) && onSelect(d.nombre)}>
            {filas.map((f) => (
              <Cell key={f.nombre} fill={foco === "Todos" || f.nombre === foco ? AZUL : APAGADO} stroke={f.nombre === foco ? "var(--text)" : "none"} strokeWidth={2} />
            ))}
            <LabelList dataKey="valor" position="right" formatter={(v) => fmtValor(metNombre, v)} style={{ fontSize: grande ? 12 : 11, fill: "var(--text)", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
