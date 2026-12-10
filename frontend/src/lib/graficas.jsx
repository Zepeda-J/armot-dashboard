// Tema común de las gráficas (estilo Plotly): paleta, ejes, rejilla y tooltip.
// Todas las gráficas importan de aquí para verse y comportarse igual.

/** Paleta "Plotly" por defecto. El orden importa: la primera es el color principal. */
export const COLORWAY = ["#636EFA", "#EF553B", "#00CC96", "#AB63FA", "#FFA15A", "#19D3F3", "#FF6692", "#B6E880", "#FF97FF", "#FECB52"];
export const AZUL = COLORWAY[0];
export const ROJO = COLORWAY[1];
export const VERDE = COLORWAY[2];
export const MORADO = COLORWAY[3];
export const NARANJA = COLORWAY[4];
export const CIAN = COLORWAY[5];
export const APAGADO = "rgba(99,110,250,0.28)"; // marcas fuera de foco

/** Props reutilizables de ejes y rejilla (colores salen de las variables del tema, así funcionan en claro y oscuro). */
export const TICK = { fontSize: 11, fill: "var(--muted)" };
export const LINEA_EJE = { stroke: "var(--axis)" };
export const REJILLA = { stroke: "var(--grid)", vertical: false };
export const REJILLA_XY = { stroke: "var(--grid)" };
export const CURSOR_BARRA = { fill: "var(--tint)" };
export const CURSOR_LINEA = { stroke: "var(--axis)", strokeDasharray: "4 3" };

/**
 * Tooltip estilo Plotly: caja blanca con borde del color de la serie, título y una fila por serie
 * (cuadro de color · nombre · valor). `formato(valor, nombre, entrada)` devuelve [valorTexto, nombreTexto].
 */
export function TooltipPlotly({ active, payload, label, formato, titulo }) {
  if (!active || !payload || !payload.length) return null;
  const filas = payload.filter((p) => p.value != null);
  if (!filas.length) return null;
  const colorDe = (p) => p.color || p.payload?.fill || p.fill || AZUL;
  const cabecera = titulo ? titulo(label, payload) : label ?? payload[0]?.payload?.nombre ?? payload[0]?.payload?.name;
  return (
    <div className="tip-plotly" style={{ "--tc": colorDe(filas[0]) }}>
      {cabecera != null && cabecera !== "" && <div className="tip-t">{cabecera}</div>}
      {filas.map((p, i) => {
        const [v, n] = formato ? formato(p.value, p.name, p) : [p.value, p.name];
        return (
          <div className="tip-r" key={i}>
            <i style={{ background: colorDe(p) }} />
            <span>{n}</span>
            <b>{v}</b>
          </div>
        );
      })}
    </div>
  );
}
