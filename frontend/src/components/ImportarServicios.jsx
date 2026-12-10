import { useState } from "react";
import { api } from "../api";
import Modal from "./Modal";
import { leerArchivoServicios } from "../lib/importarServicios";

const ETIQ = {
  dependencia: "Dependencia", estado: "Estado", empresa: "Empresa", unidades: "Unidades", operarios_min: "Operarios mín.", operarios_max: "Operarios máx.",
  monto_min_sin_iva: "Monto mín. sin IVA", monto_max_sin_iva: "Monto máx. sin IVA", monto_min_con_iva: "Monto mín. con IVA", monto_max_con_iva: "Monto máx. con IVA",
  fecha_inicio: "Fecha inicio", fecha_termino: "Fecha término", no_contrato: "No. contrato", ejercicio_fiscal: "Ejercicio fiscal", estatus: "Estatus",
};

/** Carga un Excel (.xlsx) o CSV a la tabla "servicios" de Supabase (solo admin). */
export default function ImportarServicios({ onCerrar, onListo }) {
  const [lectura, setLectura] = useState(null);
  const [nombre, setNombre] = useState("");
  const [modo, setModo] = useState("reemplazar");
  const [err, setErr] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function elegir(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr(""); setLectura(null); setNombre(f.name);
    try {
      const r = await leerArchivoServicios(f);
      if (r.error) setErr(r.error);
      setLectura(r);
    } catch (x) {
      setErr(x.message || "No se pudo leer el archivo.");
    }
  }

  async function enviar() {
    if (modo === "reemplazar" && !window.confirm(`Se borrarán TODOS los registros actuales de "servicios" y se cargarán ${lectura.filas.length} del archivo. ¿Continuar?`)) return;
    setEnviando(true); setErr("");
    try {
      const r = await api.importarServicios(lectura.filas, modo);
      onListo(r.insertadas);
    } catch (x) {
      setErr(x.message);
      setEnviando(false);
    }
  }

  return (
    <Modal titulo="⬆️ Cargar datos a Supabase" onClose={onCerrar}>
      <div className="form-modal">
        <p style={{ margin: 0, color: "var(--muted)", fontSize: ".88rem" }}>
          Sube tu Excel (.xlsx) o CSV. Reconozco los encabezados por su nombre (Dependencia, Estado, Empresa, Unidades, Operarios mín./máx., Montos con y sin IVA, Fechas, No. contrato, Ejercicio fiscal, Estatus), en cualquier orden.
        </p>
        <input className="input" type="file" accept=".xlsx,.csv,text/csv" onChange={elegir} />
        {lectura && !lectura.error && (
          <div className="imp-ok">
            <b>{lectura.filas.length}</b> filas listas de <b>{nombre}</b>{lectura.hoja && lectura.hoja !== "CSV" ? ` (hoja "${lectura.hoja}")` : ""}.
            <div className="imp-cols">
              {lectura.reconocidas.map((c) => <span key={c} className="ph-chip">✓ {ETIQ[c]}</span>)}
              {(lectura.calculadas || []).map((c) => <span key={c} className="ph-chip" title="No venía en el archivo: se calcula con IVA 16 %">≈ {ETIQ[c]} (calculado)</span>)}
              {lectura.faltantes.map((c) => <span key={c} className="ph-chip imp-falta">— {ETIQ[c]}</span>)}
            </div>
            {lectura.faltantes.length > 0 && <small style={{ color: "var(--muted)" }}>Las columnas con «—» no venían en el archivo y quedarán vacías (o en 0).</small>}
          </div>
        )}
        <div className="seg" style={{ justifySelf: "start" }}>
          <button className={modo === "reemplazar" ? "on" : ""} onClick={() => setModo("reemplazar")}>Reemplazar todo</button>
          <button className={modo === "agregar" ? "on" : ""} onClick={() => setModo("agregar")}>Agregar a lo existente</button>
        </div>
        {err && <div className="error-msg">{err}</div>}
        <div className="form-actions">
          <button className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn btn-primary" disabled={!lectura || !!lectura.error || !lectura.filas.length || enviando} onClick={enviar}>
            {enviando ? "Cargando…" : `💾 Cargar ${lectura?.filas.length || ""} filas`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
