/** Tarjetas KPI estilo "indicador". items: { etiqueta, color, valor, detalle, porcentaje (0-100 | null), titulo }
 *  (el campo `icono` se conserva por compatibilidad pero ya no se dibuja: el color de la serie hace de marca). */
import { useEffect, useRef } from "react";
import { animarNumeroTexto, entradaEscalonada } from "../lib/movimiento";

function Valor({ texto }) {
  const ref = useRef(null);
  const previo = useRef(0);
  useEffect(() => {
    animarNumeroTexto(ref.current, String(texto), previo.current);
    const m = String(texto).match(/-?\d[\d,]*(?:\.\d+)?/g);
    previo.current = m && m.length === 1 ? parseFloat(m[0].replace(/,/g, "")) : 0;
  }, [texto]);
  return <div className="kpi-val" ref={ref}>{texto}</div>;
}

export default function Kpis({ items }) {
  const raiz = useRef(null);
  useEffect(() => { entradaEscalonada(raiz.current?.querySelectorAll(".kpi"), { paso: 80 }); }, []);
  return (
    <div className="kpis" ref={raiz} style={{ "--cols": items.length > 4 ? Math.min(items.length, 6) : items.length }}>
      {items.map((k, i) => (
        <div className="kpi" key={k.etiqueta} style={{ "--ac": k.color, "--i": i }} title={k.titulo}>
          <div className="kpi-top">
            <i className="kpi-dot" aria-hidden="true" />
            <span className="kpi-lbl">{k.etiqueta}</span>
          </div>
          <Valor texto={k.valor} />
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
