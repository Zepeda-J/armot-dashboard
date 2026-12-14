import { useEffect, useRef } from "react";
import { revelarAlEntrar, transicionVista } from "../lib/movimiento";

const ICONO = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true };

/** Convierte el <svg> de recharts del contenedor en un PNG (resuelve las variables CSS del tema) y lo descarga. */
function descargarPng(contenedor, nombre) {
  const svg = contenedor?.querySelector("svg.recharts-surface");
  if (!svg) return;
  const caja = svg.getBoundingClientRect();
  const w = Math.max(1, Math.round(caja.width));
  const h = Math.max(1, Math.round(caja.height));
  const clon = svg.cloneNode(true);
  clon.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clon.setAttribute("width", w);
  clon.setAttribute("height", h);
  clon.setAttribute("font-family", getComputedStyle(contenedor).fontFamily);
  const raiz = getComputedStyle(document.documentElement);
  const texto = getComputedStyle(contenedor).color;
  const xml = new XMLSerializer()
    .serializeToString(clon)
    .replace(/var\((--[\w-]+)\)/g, (_, n) => raiz.getPropertyValue(n).trim() || "#2a3f5f")
    .replace(/currentColor/g, texto);
  const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
  const img = new Image();
  img.onload = () => {
    const esc = 2;
    const lienzo = document.createElement("canvas");
    lienzo.width = w * esc;
    lienzo.height = h * esc;
    const ctx = lienzo.getContext("2d");
    ctx.fillStyle = raiz.getPropertyValue("--card").trim() || "#ffffff";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    ctx.scale(esc, esc);
    ctx.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(url);
    lienzo.toBlob((b) => {
      if (!b) return;
      const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(b), download: `${nombre}.png` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1500);
    });
  };
  img.src = url;
}

const slug = (t) => String(t || "grafica").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w]+/g, "_").replace(/^_|_$/g, "").slice(0, 50) || "grafica";

/**
 * Tarjeta de gráfica con barra de herramientas estilo Plotly (modebar).
 * - titulo / subtitulo: encabezado.
 * - onReiniciar: si se pasa, muestra "Restablecer" (por ejemplo quitar el foco).
 * - png: false cuando el contenido no es un SVG de recharts (tablas, Gantt).
 * - acciones: botones extra (nodos .modebar-btn).
 */
export default function CajaGrafica({ titulo, subtitulo, onReiniciar, png = true, acciones, className = "", clave, children }) {
  const cuerpo = useRef(null);
  const tarjeta = useRef(null);
  const primera = useRef(true);
  useEffect(() => revelarAlEntrar(tarjeta.current), []);
  useEffect(() => {
    if (primera.current) { primera.current = false; return; }
    transicionVista(cuerpo.current);
  }, [clave]);
  return (
    <section ref={tarjeta} className={`cg ${className}`}>
      <header className="cg-head">
        <div style={{ minWidth: 0 }}>
          {titulo && <h3 className="cg-tit">{titulo}</h3>}
          {subtitulo && <p className="cg-sub">{subtitulo}</p>}
        </div>
        {(png || onReiniciar || acciones) && (
        <div className="modebar" role="toolbar" aria-label="Herramientas de la gráfica">
          {acciones}
          {onReiniciar && (
            <button type="button" className="modebar-btn" onClick={onReiniciar} title="Restablecer (quitar foco)" aria-label="Restablecer la gráfica">
              <svg width="16" height="16" viewBox="0 0 24 24" {...ICONO}><path d="M4 11l8-7 8 7M6 10v10h12V10" /></svg>
            </button>
          )}
          {png && (
            <button type="button" className="modebar-btn" onClick={() => descargarPng(cuerpo.current, slug(titulo))} title="Descargar como imagen PNG" aria-label="Descargar gráfica como imagen PNG">
              <svg width="16" height="16" viewBox="0 0 24 24" {...ICONO}><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
            </button>
          )}
        </div>
        )}
      </header>
      <div ref={cuerpo} className="cg-body">{children}</div>
    </section>
  );
}
