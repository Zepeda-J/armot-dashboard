import { useMemo, useState } from "react";

// Cuenta unidades (y hospitales y operarios) por municipio.
export function contarPorMunicipio(unidades) {
  const m = new Map();
  for (const u of unidades) {
    const k = u.municipio;
    const r = m.get(k) || { municipio: k, estado: u.estadoGeo || "", unidades: 0, hospitales: 0, operarios: 0 };
    r.unidades += 1;
    if (u.esHospital) r.hospitales += 1;
    r.operarios += Number(u.operarios) || 0;
    m.set(k, r);
  }
  return m;
}

export function sumar(filas) {
  return filas.reduce((t, r) => ({ unidades: t.unidades + r.unidades, hospitales: t.hospitales + r.hospitales, operarios: t.operarios + r.operarios }), { unidades: 0, hospitales: 0, operarios: 0 });
}

function csvCelda(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export default function ResumenMunicipios({ conteo, seleccion, onChange, estados, onAviso }) {
  const [abierto, setAbierto] = useState(false);
  const todas = useMemo(() => [...conteo.values()].sort((a, b) => b.unidades - a.unidades || a.municipio.localeCompare(b.municipio, "es")), [conteo]);
  const elegidas = useMemo(() => todas.filter((r) => seleccion.includes(r.municipio)), [todas, seleccion]);
  const filas = elegidas.length ? elegidas : todas;
  const t = sumar(filas);
  const titulo = elegidas.length
    ? `${elegidas.length} ${elegidas.length === 1 ? "municipio" : "municipios"} · ${t.unidades} unidades`
    : `${todas.length} municipios · ${t.unidades} unidades`;

  function alternar(m) {
    onChange(seleccion.includes(m) ? seleccion.filter((x) => x !== m) : [...seleccion, m]);
  }
  function texto() {
    const enc = `Unidades por municipio${estados.length ? ` (${estados.join(", ")})` : ""}`;
    const l = filas.map((r) => `• ${r.municipio}${r.estado ? `, ${r.estado}` : ""}: ${r.unidades} unidades (${r.hospitales} hospitales${r.operarios ? `, ${r.operarios} operarios` : ""})`);
    return `${enc}\n${l.join("\n")}\nTOTAL: ${t.unidades} unidades · ${t.hospitales} hospitales${t.operarios ? ` · ${t.operarios} operarios` : ""}`;
  }
  async function copiar() {
    const x = texto();
    try { await navigator.clipboard.writeText(x); onAviso?.("Conteo copiado: pégalo en WhatsApp o en un correo."); } catch { window.prompt("Copia el conteo:", x); }
  }
  function csv() {
    const f = [["Municipio", "Estado", "Unidades", "Hospitales", "Operarios"], ...filas.map((r) => [r.municipio, r.estado, r.unidades, r.hospitales, r.operarios]), ["TOTAL", "", t.unidades, t.hospitales, t.operarios]];
    const c = "\ufeff" + f.map((r) => r.map(csvCelda).join(",")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([c], { type: "text/csv;charset=utf-8" }));
    a.download = "unidades-por-municipio.csv";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="card" style={{ padding: 12 }} data-testid="resumen-municipios">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center" }}>
        <strong>📊 {titulo}</strong>
        <span style={{ opacity: 0.75 }}>🏥 {t.hospitales} {t.hospitales === 1 ? "hospital" : "hospitales"}{t.operarios ? ` · 👷 ${t.operarios} operarios` : ""}</span>
        <span className="toolbar-sp" />
        <button className="btn" onClick={() => setAbierto((a) => !a)} aria-expanded={abierto}>{abierto ? "Ocultar detalle" : "Ver por municipio"}</button>
        <button className="btn" onClick={copiar}>📋 Copiar</button>
        <button className="btn" onClick={csv}>⬇️ CSV</button>
        {elegidas.length > 0 && <button className="fb-link" onClick={() => onChange([])}>Quitar selección</button>}
      </div>
      {abierto && (
        <div style={{ overflowX: "auto", maxHeight: 320, overflowY: "auto", marginTop: 10 }}>
          <table className="tabla" style={{ width: "100%" }}>
            <thead><tr><th></th><th>Municipio</th><th>Estado</th><th>Unidades</th><th>Hospitales</th><th>Operarios</th></tr></thead>
            <tbody>
              {todas.map((r) => (
                <tr key={r.municipio} style={seleccion.includes(r.municipio) ? { fontWeight: 600 } : undefined}>
                  <td><input type="checkbox" checked={seleccion.includes(r.municipio)} onChange={() => alternar(r.municipio)} aria-label={`Elegir ${r.municipio}`} /></td>
                  <td>{r.municipio}</td><td>{r.estado}</td><td>{r.unidades}</td><td>{r.hospitales}</td><td>{r.operarios}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
