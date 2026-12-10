import { PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LabelList } from "recharts";
import { moneda, pct, hoyISO, sumarDiasISO } from "./formato";
import { COLORWAY, TICK, CURSOR_BARRA, TooltipPlotly } from "./graficas";
import CajaGrafica from "../components/CajaGrafica";

export const ESTATUS_FACTURA = ["Por facturar", "Facturada", "Pagada", "Cancelada"];
export const ESTATUS_ACUERDO = ["Borrador", "En revisión", "Vigente", "Vencido", "Cancelado"];
export const DIAS_POR_VENCER = 90;

const COL_FACTURA = { "Por facturar": "#9AA9BF", Facturada: "#FFA15A", Pagada: "#00CC96", Cancelada: "#EF553B" };
const COL_ACUERDO = { Borrador: "#9AA9BF", "En revisión": "#AB63FA", Vigente: "#00CC96", Vencido: "#EF553B", Cancelado: "#506784" };
const PALETA = COLORWAY;

const num = (v) => Number(v) || 0;

const vencida = (f) => f["Estatus"] === "Facturada" && f["Vencimiento"] && f["Vencimiento"] < hoyISO();
const porVencer = (f) => f["Estatus"] === "Vigente" && f["Vigencia hasta"] && f["Vigencia hasta"] <= sumarDiasISO(hoyISO(), DIAS_POR_VENCER);

function Caja({ titulo, children }) {
  return <CajaGrafica titulo={titulo}>{children}</CajaGrafica>;
}

function Dona({ datos, colores }) {
  const con = datos.filter((d) => d.value > 0);
  if (!con.length) return <div className="aviso">Sin datos para graficar.</div>;
  return (
    <div style={{ width: "100%", height: 230 }}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={con} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="85%" stroke="var(--card)" strokeWidth={2} isAnimationActive={false}
            label={({ percent }) => `${Math.round(percent * 100)}%`}>
            {con.map((d, i) => <Cell key={d.name} fill={colores[d.name] || PALETA[i % PALETA.length]} />)}
          </Pie>
          <Tooltip content={<TooltipPlotly formato={(v, n) => [typeof v === "number" && v > 999 ? moneda(v) : v, n]} />} />
        </PieChart>
      </ResponsiveContainer>
      <div className="legend" style={{ justifyContent: "center" }}>
        {con.map((d, i) => (
          <span key={d.name}><i className="dot" style={{ background: colores[d.name] || PALETA[i % PALETA.length] }} /> {d.name}</span>
        ))}
      </div>
    </div>
  );
}

function Barras({ datos, color, formato, horizontal }) {
  if (!datos.length) return <div className="aviso">Sin datos para graficar.</div>;
  return (
    <div style={{ width: "100%", height: 230 }}>
      <ResponsiveContainer>
        <BarChart data={datos} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 18, right: horizontal ? 70 : 8, left: 4, bottom: 4 }}>
          {horizontal ? (
            <>
              <XAxis type="number" hide />
              <YAxis type="category" dataKey="name" width={130} tick={TICK} axisLine={false} tickLine={false} />
            </>
          ) : (
            <>
              <XAxis dataKey="name" tick={TICK} axisLine={false} tickLine={false} />
              <YAxis hide />
            </>
          )}
          <Tooltip cursor={CURSOR_BARRA} content={<TooltipPlotly formato={(v) => [formato ? formato(v) : v, "Valor"]} />} />
          <Bar dataKey="value" radius={3} isAnimationActive={false}>
            {datos.map((d) => <Cell key={d.name} fill={d.color || color} />)}
            <LabelList dataKey="value" position={horizontal ? "right" : "top"} formatter={formato} style={{ fontSize: 11, fill: "var(--text)", fontWeight: 600 }} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export const TABLEROS = {
  facturacion: {
    icono: "📑",
    titulo: "Seguimiento de facturación",
    subtitulo: "Facturación, cobranza y facturas vencidas en un solo tablero",
    estatus: ESTATUS_FACTURA,
    colEstatus: "Estatus",
    extras: { "⚠️ Vencidas": vencida },
    vacio: "Aún no hay facturas registradas. Usa ➕ Agregar o importa tu archivo desde ⬆️ Importar para ver aquí los indicadores de cobranza.",
    kpis(filas) {
      const monto = (e) => filas.filter((f) => f["Estatus"] === e).reduce((s, f) => s + num(f["Monto c/IVA"]), 0);
      const n = (e) => filas.filter((f) => f["Estatus"] === e).length;
      const facturado = monto("Facturada") + monto("Pagada");
      const venc = filas.filter(vencida);
      const montoVenc = venc.reduce((s, f) => s + num(f["Monto c/IVA"]), 0);
      return [
        { etiqueta: "Facturado", icono: "🧾", color: "#636EFA", valor: moneda(facturado), detalle: `${n("Facturada") + n("Pagada")} facturas`, porcentaje: null },
        { etiqueta: "Cobrado", icono: "✅", color: "#00CC96", valor: moneda(monto("Pagada")), detalle: `${pct(monto("Pagada"), facturado).toFixed(0)}% de lo facturado`, porcentaje: pct(monto("Pagada"), facturado) },
        { etiqueta: "Por cobrar", icono: "⏳", color: "#FFA15A", valor: moneda(monto("Facturada")), detalle: `${n("Facturada")} facturas abiertas`, porcentaje: pct(monto("Facturada"), facturado) },
        { etiqueta: "Vencido", icono: "⚠️", color: "#EF553B", valor: moneda(montoVenc), detalle: `${venc.length} facturas fuera de plazo`, porcentaje: pct(montoVenc, facturado) },
        { etiqueta: "Por facturar", icono: "📝", color: "#7A8CA5", valor: moneda(monto("Por facturar")), detalle: `${n("Por facturar")} pendientes`, porcentaje: null },
      ];
    },
    visual(filas) {
      const porEstatus = ESTATUS_FACTURA.map((e) => ({ name: e, value: filas.filter((f) => f["Estatus"] === e).reduce((s, f) => s + num(f["Monto c/IVA"]), 0) }));
      const acc = {};
      filas.filter((f) => f["Estatus"] === "Facturada").forEach((f) => {
        const k = f["Dependencia"] || "(sin dependencia)";
        acc[k] = (acc[k] || 0) + num(f["Monto c/IVA"]);
      });
      const porCobrar = Object.entries(acc).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8);
      return (
        <div className="duo" style={{ "--a": 1, "--b": 1.4 }}>
          <Caja titulo="Importe por estatus"><Dona datos={porEstatus} colores={COL_FACTURA} /></Caja>
          <Caja titulo="Por cobrar · top dependencias">
            {porCobrar.length ? <Barras datos={porCobrar} color="#FFA15A" formato={moneda} horizontal /> : <div className="aviso">Sin facturas abiertas por cobrar.</div>}
          </Caja>
        </div>
      );
    },
  },

  acuerdos: {
    icono: "🤝",
    titulo: "Acuerdos y convenios",
    subtitulo: "Convenios con clientes y proveedores: vigencias, estatus y alertas",
    estatus: ESTATUS_ACUERDO,
    colEstatus: "Estatus",
    extras: { "⏳ Por vencer": porVencer },
    vacio: "Aún no hay acuerdos ni convenios registrados. Usa ➕ Agregar o importa tu archivo desde ⬆️ Importar para ver aquí vigencias y alertas.",
    kpis(filas) {
      const n = filas.length;
      const vig = filas.filter((f) => f["Estatus"] === "Vigente");
      const pv = filas.filter(porVencer);
      const tramite = filas.filter((f) => ["Borrador", "En revisión"].includes(f["Estatus"])).length;
      const cli = filas.filter((f) => f["Relación"] === "Cliente").length;
      const prov = filas.filter((f) => f["Relación"] === "Proveedor").length;
      return [
        { etiqueta: "Acuerdos", icono: "🤝", color: "#636EFA", valor: String(n), detalle: `${cli} con clientes · ${prov} con proveedores`, porcentaje: null },
        { etiqueta: "Vigentes", icono: "✅", color: "#00CC96", valor: String(vig.length), detalle: `${pct(vig.length, n).toFixed(0)}% del total`, porcentaje: pct(vig.length, n) },
        { etiqueta: `Por vencer (${DIAS_POR_VENCER} d)`, icono: "⏳", color: "#FFA15A", valor: String(pv.length), detalle: "vigentes que cierran pronto", porcentaje: pct(pv.length, vig.length) },
        { etiqueta: "En trámite", icono: "📝", color: "#AB63FA", valor: String(tramite), detalle: "borradores y en revisión", porcentaje: pct(tramite, n) },
        { etiqueta: "Monto vigente", icono: "💰", color: "#19D3F3", valor: moneda(vig.reduce((s, f) => s + num(f["Monto"]), 0)), detalle: "suma de acuerdos vigentes", porcentaje: null },
      ];
    },
    visual(filas) {
      const porEstatus = ESTATUS_ACUERDO.map((e) => ({ name: e, value: filas.filter((f) => f["Estatus"] === e).length, color: COL_ACUERDO[e] }));
      const rel = ["Cliente", "Proveedor"].map((r) => ({ name: r, value: filas.filter((f) => f["Relación"] === r).length }));
      return (
        <div className="duo" style={{ "--a": 1.4, "--b": 1 }}>
          <Caja titulo="Acuerdos por estatus"><Barras datos={porEstatus} color="#636EFA" /></Caja>
          <Caja titulo="Clientes vs. proveedores">
            {rel.some((r) => r.value) ? <Dona datos={rel} colores={{}} /> : <div className="aviso">Sin relación cliente/proveedor capturada.</div>}
          </Caja>
        </div>
      );
    },
  },
};
