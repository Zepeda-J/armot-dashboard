import { useEffect, useRef, useState } from "react";

export default function MultiSelect({ etiqueta, opciones, seleccion, onChange, vacio = "Todos", formato }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);
  const [filtro, setFiltro] = useState("");
  const sin = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

  useEffect(() => {
    function cerrar(e) {
      if (ref.current && !ref.current.contains(e.target)) setAbierto(false);
    }
    document.addEventListener("mousedown", cerrar);
    return () => document.removeEventListener("mousedown", cerrar);
  }, []);

  function alternar(valor) {
    onChange(seleccion.includes(valor) ? seleccion.filter((v) => v !== valor) : [...seleccion, valor]);
  }

  const texto = seleccion.length === 0 ? vacio : seleccion.length <= 2 ? seleccion.join(", ") : `${seleccion.length} seleccionados`;

  return (
    <div className="field ms" ref={ref}>
      <span className="field-label">{etiqueta}</span>
      <button type="button" className={`ms-btn ${seleccion.length ? "has" : ""}`} onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}>
        <span className={seleccion.length ? "" : "ph"}>{texto}</span>
        <span aria-hidden="true">▾</span>
      </button>
      {abierto && (
        <div className="ms-pop" role="listbox">
          {opciones.length === 0 && <div className="ms-empty">Sin opciones</div>}
          {opciones.length > 8 && <input className="input" placeholder="Escribe para filtrar" value={filtro} onChange={(e) => setFiltro(e.target.value)} aria-label={`Filtrar ${etiqueta}`} />}
          {seleccion.length > 0 && <button type="button" className="fb-link" onClick={() => onChange([])}>Quitar selección</button>}
          {opciones.filter((o) => sin(o).includes(sin(filtro))).map((o) => (
            <label key={o} className="ms-opt">
              <input type="checkbox" checked={seleccion.includes(o)} onChange={() => alternar(o)} />
              {formato ? formato(o) : o}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
