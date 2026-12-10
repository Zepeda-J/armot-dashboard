import { useMemo, useState } from "react";
import { entero } from "../../lib/resumen";

function Barra({ valor, max }) {
  return (
    <div className="pbar">
      <span style={{ width: `${max ? (valor / max) * 100 : 0}%` }} />
      <b>{entero(valor)}</b>
    </div>
  );
}

const COLUMNAS = [
  { k: "contratos", n: "Contratos" },
  { k: "unidades", n: "Unidades" },
  { k: "operarios", n: "Operarios" },
];

function Flecha({ dir }) {
  return (
    <svg className={`th-flecha ${dir ? "on" : ""}`} width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dir === "asc" ? <path d="M6 15l6-6 6 6" /> : dir === "desc" ? <path d="M6 9l6 6 6-6" /> : <path d="M8 9l4-4 4 4M8 15l4 4 4-4" />}
    </svg>
  );
}

/** Tabla de detalle con orden por columna (clic en el encabezado: descendente → ascendente → original). */
export default function Detalle({ datos, alto }) {
  const { titulo, filas } = datos;
  const [orden, setOrden] = useState({ k: null, dir: null });
  const alternar = (k) => setOrden((o) => (o.k !== k ? { k, dir: "desc" } : o.dir === "desc" ? { k, dir: "asc" } : { k: null, dir: null }));
  const lista = useMemo(() => {
    if (!orden.k) return filas;
    const f = orden.dir === "asc" ? 1 : -1;
    return [...filas].sort((a, b) => (a[orden.k] - b[orden.k]) * f);
  }, [filas, orden]);
  if (!filas.length) return <div className="aviso">No hay columnas para armar el detalle.</div>;
  const mx = (k) => Math.max(1, ...filas.map((f) => f[k]));
  return (
    <div className="tbl-wrap" style={{ "--alto": `${alto}px` }}>
      <table className="tbl">
        <thead>
          <tr>
            <th scope="col">{titulo}</th>
            {COLUMNAS.map((c) => (
              <th key={c.k} scope="col" aria-sort={orden.k === c.k ? (orden.dir === "asc" ? "ascending" : "descending") : "none"} className={orden.k === c.k ? "ord" : ""}>
                <button type="button" className="th-btn" onClick={() => alternar(c.k)} title={`Ordenar por ${c.n.toLowerCase()}`}>
                  {c.n}<Flecha dir={orden.k === c.k ? orden.dir : null} />
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lista.map((f) => (
            <tr key={f.nombre}>
              <th scope="row" className="rowh">{f.nombre}</th>
              {COLUMNAS.map((c) => <td key={c.k}><Barra valor={f[c.k]} max={mx(c.k)} /></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
