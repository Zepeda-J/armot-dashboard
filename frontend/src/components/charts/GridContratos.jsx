import { useEffect, useRef } from "react";
import { COLOR_ESTATUS, ORDEN_ESTATUS } from "../../lib/resumen";
import { ondaCuadricula, pulsoAleatorio, sacudir, resorte, reducirMovimiento } from "../../lib/movimiento";

/** Cada cuadro es un contrato, coloreado por vigencia. datos = vigenciaDatos(...).filas */
export default function GridContratos({ datos, foco, onSelect, columnas = 24 }) {
  const raiz = useRef(null);
  const filas = [...datos.filas].sort((a, b) => ORDEN_ESTATUS.indexOf(a.estatus) - ORDEN_ESTATUS.indexOf(b.estatus));

  useEffect(() => {
    const celdas = raiz.current?.querySelectorAll(".gc-celda");
    if (!celdas?.length) return undefined;
    ondaCuadricula(celdas, columnas);
    const porVencer = raiz.current.querySelectorAll('.gc-celda[data-e="Por vencer"]');
    const vencidos = raiz.current.querySelectorAll('.gc-celda[data-e="Vencido"]');
    const t = setTimeout(() => { pulsoAleatorio(porVencer); vencidos.forEach((v, i) => i < 6 && sacudir(v)); }, 1200);
    return () => clearTimeout(t);
  }, [datos, columnas]);

  if (!filas.length) return <div className="aviso">No hay fechas válidas para mostrar los contratos.</div>;
  const presentes = ORDEN_ESTATUS.filter((e) => filas.some((f) => f.estatus === e));
  return (
    <div>
      <div className="legend">
        {presentes.map((e) => <span key={e}><i style={{ background: COLOR_ESTATUS[e] }} />{e} · {filas.filter((f) => f.estatus === e).length}</span>)}
      </div>
      <div ref={raiz} className="gc" style={{ "--cols": columnas }} role="list" aria-label="Contratos por vigencia">
        {filas.map((f, i) => (
          <button
            key={i} type="button" role="listitem" data-e={f.estatus}
            className={`gc-celda${foco && foco !== "Todos" && f.nombre !== foco ? " gc-tenue" : ""}`}
            style={{ background: COLOR_ESTATUS[f.estatus] }}
            title={`${f.nombre} · ${f.contrato || "s/n"} · ${f.estatus}`}
            aria-label={`${f.nombre}, ${f.estatus}`}
            onClick={() => onSelect?.(f.nombre)}
            onMouseEnter={(e) => !reducirMovimiento() && resorte(e.currentTarget, 1.7)}
            onMouseLeave={(e) => !reducirMovimiento() && resorte(e.currentTarget, 1)}
          />
        ))}
      </div>
    </div>
  );
}
