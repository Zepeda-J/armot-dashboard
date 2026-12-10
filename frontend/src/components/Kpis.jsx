/** Tarjetas KPI estilo "indicador". items: { etiqueta, color, valor, detalle, porcentaje (0-100 | null), titulo }
 *  (el campo `icono` se conserva por compatibilidad pero ya no se dibuja: el color de la serie hace de marca). */
export default function Kpis({ items }) {
  return (
    <div className="kpis" style={{ "--cols": items.length > 4 ? Math.min(items.length, 6) : items.length }}>
      {items.map((k, i) => (
        <div className="kpi" key={k.etiqueta} style={{ "--ac": k.color, "--i": i }} title={k.titulo}>
          <div className="kpi-top">
            <i className="kpi-dot" aria-hidden="true" />
            <span className="kpi-lbl">{k.etiqueta}</span>
          </div>
          <div className="kpi-val">{k.valor}</div>
          <div className="kpi-sub">{k.detalle}</div>
          {k.porcentaje != null && (
            <div className="kpi-bar" role="img" aria-label={`${Math.round(Math.max(0, Math.min(100, k.porcentaje)))} %`}>
              <span style={{ width: `${Math.max(0, Math.min(100, k.porcentaje)).toFixed(1)}%` }} />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
