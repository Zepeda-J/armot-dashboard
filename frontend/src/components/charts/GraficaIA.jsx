import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid, LabelList } from "recharts";
import { PALETA, moneda } from "../../lib/resumen";
import { aCSV } from "../../lib/formato";
import { AZUL, TICK, LINEA_EJE, REJILLA, REJILLA_XY, CURSOR_BARRA, TooltipPlotly } from "../../lib/graficas";

const decimales = (v) => Number(v).toLocaleString("es-MX", { maximumFractionDigits: 2 });
const corto = (t, n = 16) => (String(t).length > n ? `${String(t).slice(0, n - 1)}…` : String(t));

function descargarCsv(g) {
  const csv = aCSV([g.dimension, g.metrica], g.datos.map((d) => ({ [g.dimension]: d.nombre, [g.metrica]: d.valor })));
  const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${g.titulo.replace(/[^\w\-]+/g, "_").slice(0, 60) || "grafica"}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}

export default function GraficaIA({ g }) {
  const dinero = g.unidad === "dinero";
  const etiqueta = (v) => (dinero ? `$${(v / 1e6).toLocaleString("es-MX", { maximumFractionDigits: 1 })} M` : decimales(v));
  const tip = (v) => [dinero ? moneda(v) : decimales(v), g.metrica];
  const muchos = g.datos.length > 6 || g.datos.some((d) => d.nombre.length > 12);
  const ejeY = (v) => (dinero ? `$${(v / 1e6).toFixed(1)}M` : decimales(v));

  let grafica;
  if (g.tipo === "pastel") {
    const total = g.datos.reduce((a, d) => a + d.valor, 0);
    grafica = (
      <ResponsiveContainer width="100%" height={300}>
        <PieChart>
          <Pie data={g.datos} dataKey="valor" nameKey="nombre" innerRadius={58} outerRadius={105} paddingAngle={2} label={(e) => `${((e.value / total) * 100).toFixed(0)}%`} labelLine={false}>
            {g.datos.map((d, i) => <Cell key={d.nombre} fill={PALETA[i % PALETA.length]} stroke="var(--card)" />)}
          </Pie>
          <Tooltip content={<TooltipPlotly formato={tip} />} />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    );
  } else if (g.tipo === "linea") {
    grafica = (
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={g.datos} margin={{ top: 16, right: 24, bottom: 4, left: 4 }}>
          <CartesianGrid {...REJILLA_XY} />
          <XAxis dataKey="nombre" tick={TICK} axisLine={LINEA_EJE} tickLine={false} />
          <YAxis tickFormatter={ejeY} tick={TICK} axisLine={LINEA_EJE} tickLine={false} width={64} />
          <Tooltip content={<TooltipPlotly formato={tip} />} />
          <Line type="monotone" dataKey="valor" stroke={AZUL} strokeWidth={3} dot={{ r: 5, fill: "var(--card)", stroke: AZUL, strokeWidth: 2 }}>
            <LabelList dataKey="valor" position="top" formatter={etiqueta} style={{ fontSize: 11, fill: "var(--text)", fontWeight: 600 }} />
          </Line>
        </LineChart>
      </ResponsiveContainer>
    );
  } else if (g.tipo === "barras_horizontales") {
    grafica = (
      <ResponsiveContainer width="100%" height={Math.max(260, g.datos.length * 34 + 30)}>
        <BarChart data={g.datos} layout="vertical" margin={{ top: 4, right: 84, bottom: 4, left: 4 }} barCategoryGap="26%">
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="nombre" width={150} tick={{ ...TICK, fontSize: 12 }} tickFormatter={(t) => corto(t, 22)} axisLine={false} tickLine={false} />
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={tip} />} />
          <Bar dataKey="valor" fill={AZUL} radius={[0, 3, 3, 0]}>
            <LabelList dataKey="valor" position="right" formatter={etiqueta} style={{ fontSize: 12, fill: "var(--text)", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  } else {
    grafica = (
      <ResponsiveContainer width="100%" height={muchos ? 340 : 300}>
        <BarChart data={g.datos} margin={{ top: 22, right: 12, bottom: muchos ? 40 : 4, left: 4 }}>
          <CartesianGrid {...REJILLA} />
          <XAxis dataKey="nombre" tick={TICK} axisLine={LINEA_EJE} tickLine={false} interval={0} angle={muchos ? -30 : 0} textAnchor={muchos ? "end" : "middle"} tickFormatter={(t) => corto(t, muchos ? 14 : 20)} height={muchos ? 60 : 30} />
          <YAxis tickFormatter={ejeY} tick={TICK} axisLine={LINEA_EJE} tickLine={false} width={64} />
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={tip} />} />
          <Bar dataKey="valor" radius={[3, 3, 0, 0]}>
            {g.datos.map((d, i) => <Cell key={d.nombre} fill={PALETA[i % PALETA.length]} />)}
            <LabelList dataKey="valor" position="top" formatter={etiqueta} style={{ fontSize: 11, fill: "var(--text)", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    );
  }

  return (
    <figure className="ia-chart">
      <figcaption>
        <div>
          <div className="ia-chart-tit">{g.titulo}</div>
          <div className="ia-chart-sub">{g.metrica} · por {g.dimension.toLowerCase()} · {g.agregacion}</div>
        </div>
        <button className="btn btn-icon" onClick={() => descargarCsv(g)} title="Descargar datos (CSV)" aria-label="Descargar datos en CSV">⬇️</button>
      </figcaption>
      {grafica}
    </figure>
  );
}
