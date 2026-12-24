import { useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import Banner from "../components/Banner";
import Modal from "../components/Modal";
import MapaOSM from "../components/MapaOSM";
import { calcularRuta, enlaceGoogleRuta, fmtKm, fmtTiempo, leerArchivoUnidades, ordenarCercania } from "../lib/unidades";

const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const POR_PAGINA = 60;

function descargarCsv(nombre, filas) {
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = "﻿" + filas.map((f) => f.map(esc).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = nombre;
  a.click();
  URL.revokeObjectURL(a.href);
}

function CargaUnidades({ onCerrar, onListo }) {
  const [lectura, setLectura] = useState(null);
  const [modo, setModo] = useState("reemplazar");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function elegir(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setError(""); setLectura(null);
    try {
      const r = await leerArchivoUnidades(f);
      if (r.error) setError(r.error); else setLectura({ ...r, nombre: f.name });
    } catch (x) { setError(x.message); }
  }
  async function subir() {
    setEnviando(true); setError("");
    try {
      const r = await api.importarUnidades(lectura.unidades, modo);
      onListo(`${r.guardadas} unidad(es) guardadas${r.descartadas ? `, ${r.descartadas} descartada(s)` : ""}.`);
      onCerrar();
    } catch (x) { setError(x.message); setEnviando(false); }
  }
  return (
    <Modal titulo="⬆️ Cargar unidades" onClose={onCerrar}>
      <div className="form-modal">
        <p className="nota" style={{ margin: 0 }}>
          Archivo Excel (.xlsx) o CSV con las columnas <b>CLAVE, DENOMINACION, REGION, LATITUD, LONGITUD, Google_Maps_Link</b> y, si lo tienes, <b>Es_Hospital</b>.
          Sin esa última, se considera hospital si el nombre contiene HOSPITAL, GENERAL, MATERNO o ESPECIALIDAD.
        </p>
        <input className="input" type="file" accept=".xlsx,.csv,text/csv" onChange={elegir} />
        {lectura && (
          <div className="nota">
            <b>{lectura.nombre}</b>: {lectura.unidades.length} unidades válidas{lectura.descartadas ? `, ${lectura.descartadas} fila(s) sin coordenadas o clave (se omitirán)` : ""}.
          </div>
        )}
        {lectura && (
          <label className="field"><span className="field-label">¿Qué hacer con las unidades que ya existen?</span>
            <select className="select" value={modo} onChange={(e) => setModo(e.target.value)}>
              <option value="reemplazar">Reemplazar todo por este archivo</option>
              <option value="agregar">Agregar y actualizar por clave (conserva las demás)</option>
            </select></label>
        )}
        {error && <div className="error-msg">{error}</div>}
        <div className="form-actions">
          <button className="btn" onClick={onCerrar} disabled={enviando}>Cancelar</button>
          <button className="btn btn-primary" onClick={subir} disabled={!lectura || enviando}>{enviando ? "Guardando…" : "💾 Guardar unidades"}</button>
        </div>
      </div>
    </Modal>
  );
}

export default function MapaUnidades({ esAdmin }) {
  const [estado, setEstado] = useState({ cargando: true, error: "", unidades: [] });
  const [busqueda, setBusqueda] = useState("");
  const [region, setRegion] = useState("TODAS");
  const [soloHosp, setSoloHosp] = useState(false);
  const [pagina, setPagina] = useState(1);
  const [sel, setSel] = useState(null);
  const [paradas, setParadas] = useState([]);
  const [regresar, setRegresar] = useState(false);
  const [ruta, setRuta] = useState(null);
  const [calculando, setCalculando] = useState(false);
  const [carga, setCarga] = useState(false);
  const [aviso, setAviso] = useState("");
  const [ajuste, setAjuste] = useState(0);
  const turno = useRef(0);

  const cargar = () => {
    setEstado((s) => ({ ...s, cargando: true }));
    api.unidades()
      .then((d) => { setEstado({ cargando: false, error: "", unidades: d.unidades }); setAjuste((n) => n + 1); })
      .catch((e) => setEstado({ cargando: false, error: e.message, unidades: [] }));
  };
  useEffect(cargar, []);

  const regiones = useMemo(() => ["TODAS", ...[...new Set(estado.unidades.map((u) => u.region).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"))], [estado.unidades]);
  const filtradas = useMemo(() => {
    const q = norm(busqueda);
    return estado.unidades.filter((u) => (region === "TODAS" || u.region === region) && (!soloHosp || u.esHospital) && (!q || norm(`${u.denominacion} ${u.clave} ${u.region}`).includes(q)));
  }, [estado.unidades, busqueda, region, soloHosp]);
  useEffect(() => { setPagina(1); setAjuste((n) => n + 1); }, [busqueda, region, soloHosp]);

  // En el mapa siempre se ven las paradas, aunque el filtro las oculte de la lista.
  const puntosMapa = useMemo(() => {
    const claves = new Set(filtradas.map((u) => u.clave));
    return [...filtradas, ...paradas.filter((p) => !claves.has(p.clave))];
  }, [filtradas, paradas]);

  // Recalcula la ruta al cambiar las paradas (con una pequeña espera para no saturar el servicio).
  useEffect(() => {
    if (paradas.length < 2) { setRuta(null); setCalculando(false); return undefined; }
    const mio = ++turno.current;
    setCalculando(true);
    const t = setTimeout(async () => {
      const r = await calcularRuta(paradas, { regresar });
      if (mio !== turno.current) return;
      setRuta(r); setCalculando(false); setAjuste((n) => n + 1);
    }, 350);
    return () => clearTimeout(t);
  }, [paradas, regresar]);

  const enRuta = (u) => paradas.some((p) => p.clave === u.clave);
  const alternar = (u) => setParadas((ps) => (ps.some((p) => p.clave === u.clave) ? ps.filter((p) => p.clave !== u.clave) : [...ps, u]));
  const subir = (i, d) => setParadas((ps) => { const n = [...ps]; const j = i + d; if (j < 0 || j >= n.length) return ps; [n[i], n[j]] = [n[j], n[i]]; return n; });
  const enlace = enlaceGoogleRuta(paradas, { regresar });
  const demasiadas = paradas.length + (regresar ? 1 : 0) > 11;

  function exportarRuta() {
    descargarCsv("ruta-unidades.csv", [
      ["Orden", "Clave", "Denominación", "Región", "Latitud", "Longitud", "Km del tramo anterior", "Min del tramo anterior"],
      ...paradas.map((p, i) => [i + 1, p.clave, p.denominacion, p.region, p.latitud, p.longitud, i && ruta?.tramos?.[i - 1] ? ruta.tramos[i - 1].km.toFixed(1) : "", i && ruta?.tramos?.[i - 1] ? Math.round(ruta.tramos[i - 1].seg / 60) : ""]),
    ]);
  }

  const hosp = filtradas.filter((u) => u.esHospital).length;
  const sinDatos = !estado.cargando && !estado.error && !estado.unidades.length;
  const visibles = filtradas.slice(0, pagina * POR_PAGINA);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Banner icono="🗺️" titulo="Mapa de unidades y rutas" subtitulo="Ubica cada unidad, elige varias y traza el recorrido con distancia y tiempo estimado"
        pills={[`📍 ${filtradas.length} de ${estado.unidades.length} unidades`, `🏥 ${hosp} hospitales`, `🧭 ${paradas.length} en ruta`]} />

      <div className="toolbar">
        <input className="input" style={{ maxWidth: 260 }} placeholder="🔎 Buscar unidad o clave…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar unidad" />
        <select className="select" style={{ maxWidth: 240 }} value={region} onChange={(e) => setRegion(e.target.value)} aria-label="Región">
          {regiones.map((r) => <option key={r} value={r}>{r === "TODAS" ? "📍 Todas las regiones" : `📍 ${r}`}</option>)}
        </select>
        <label className="adm-sw"><input type="checkbox" checked={soloHosp} onChange={(e) => setSoloHosp(e.target.checked)} /> Solo hospitales</label>
        <span className="toolbar-sp" />
        {esAdmin && <button className="btn" onClick={() => setCarga(true)}>⬆️ Cargar unidades</button>}
      </div>

      {aviso && <div className="nota" onClick={() => setAviso("")}>{aviso} <span style={{ opacity: 0.6 }}>(clic para cerrar)</span></div>}
      {estado.cargando && <div className="aviso">Cargando unidades…</div>}
      {estado.error && <div className="aviso" style={{ color: "var(--red)" }}>{estado.error}</div>}
      {sinDatos && (
        <div className="aviso">
          Aún no hay unidades cargadas.{" "}
          {esAdmin ? "Pulsa «Cargar unidades» y sube el Excel o CSV con las coordenadas." : "Pide a un administrador que cargue el archivo de unidades."}
        </div>
      )}

      {!sinDatos && !estado.error && (
        <div className="mu-grid">
          <aside className="mu-lista" aria-label="Unidades">
            <div className="mu-lista-cab">{filtradas.length} unidades · <span className="nota" style={{ padding: 0, background: "none", border: 0 }}>＋ agrega a la ruta</span></div>
            <ul>
              {visibles.map((u) => (
                <li key={u.clave} className={`mu-it${sel?.clave === u.clave ? " on" : ""}`}>
                  <button type="button" className="mu-it-b" onClick={() => { setSel(u); }}>
                    <span className="mu-reg">{u.region || "—"}{u.esHospital ? " · 🏥" : ""}</span>
                    <b>{u.denominacion}</b>
                    <small>{u.clave}</small>
                  </button>
                  <button type="button" className={`mu-add${enRuta(u) ? " on" : ""}`} onClick={() => alternar(u)} aria-pressed={enRuta(u)} title={enRuta(u) ? "Quitar de la ruta" : "Agregar a la ruta"} aria-label={`${enRuta(u) ? "Quitar de" : "Agregar a"} la ruta: ${u.denominacion}`}>{enRuta(u) ? "✓" : "＋"}</button>
                </li>
              ))}
              {!filtradas.length && <li className="nota">Ninguna unidad coincide con los filtros.</li>}
            </ul>
            {visibles.length < filtradas.length && <button className="btn" onClick={() => setPagina((p) => p + 1)}>Mostrar más ({filtradas.length - visibles.length})</button>}
          </aside>

          <div className="mu-der">
            <MapaOSM puntos={puntosMapa} paradas={paradas} ruta={ruta} seleccionada={sel?.clave} ajusteClave={ajuste} alto={480}
              onElegir={(u) => setSel(u)} />
            <div className="mu-leyenda"><span><i className="hosp" /> Hospital</span><span><i /> Otra unidad</span><span><i className="p" /> Parada de la ruta</span></div>

            {sel && (
              <div className="mu-det">
                <div>
                  <span className="mu-reg">{sel.region || "—"} · {sel.clave}{sel.esHospital ? " · 🏥 Hospital" : ""}</span>
                  <h3>{sel.denominacion}</h3>
                  <small>{sel.latitud.toFixed(5)}, {sel.longitud.toFixed(5)}</small>
                </div>
                <div className="mu-det-acc">
                  <button className={`btn ${enRuta(sel) ? "" : "btn-primary"}`} onClick={() => alternar(sel)}>{enRuta(sel) ? "✓ En la ruta (quitar)" : "＋ Agregar a la ruta"}</button>
                  <a className="btn" href={sel.enlace || `https://www.google.com/maps/search/?api=1&query=${sel.latitud},${sel.longitud}`} target="_blank" rel="noopener noreferrer">Abrir en Google Maps ↗</a>
                </div>
              </div>
            )}

            <section className="mu-ruta" aria-label="Ruta">
              <div className="mu-ruta-cab">
                <h3>🧭 Ruta</h3>
                <label className="adm-sw"><input type="checkbox" checked={regresar} onChange={(e) => setRegresar(e.target.checked)} /> Regresar al punto de partida</label>
                <span className="toolbar-sp" />
                <button className="btn" onClick={() => setParadas((ps) => ordenarCercania(ps))} disabled={paradas.length < 3} title="Reordena las paradas por cercanía a partir de la primera">↕ Ordenar por cercanía</button>
                <button className="btn" onClick={() => setParadas([])} disabled={!paradas.length}>Limpiar</button>
              </div>
              {!paradas.length && <p className="nota" style={{ margin: 0 }}>Agrega al menos dos unidades con el botón ＋ (en la lista o en la tarjeta de la unidad). La primera es el punto de partida.</p>}
              {paradas.length === 1 && <p className="nota" style={{ margin: 0 }}>Agrega una segunda parada para trazar la ruta.</p>}
              {paradas.length > 0 && (
                <ol className="mu-paradas">
                  {paradas.map((p, i) => (
                    <li key={p.clave}>
                      <span className="mu-n">{i + 1}</span>
                      <span className="mu-pn"><b>{p.denominacion}</b><small>{p.region}{i > 0 && ruta?.tramos?.[i - 1] ? ` · ${fmtKm(ruta.tramos[i - 1].km)} · ${fmtTiempo(ruta.tramos[i - 1].seg)}` : ""}</small></span>
                      <button className="btn btn-icon" onClick={() => subir(i, -1)} disabled={i === 0} aria-label="Subir parada">▲</button>
                      <button className="btn btn-icon" onClick={() => subir(i, 1)} disabled={i === paradas.length - 1} aria-label="Bajar parada">▼</button>
                      <button className="btn btn-icon" onClick={() => alternar(p)} aria-label="Quitar parada">✕</button>
                    </li>
                  ))}
                  {regresar && paradas.length > 1 && <li className="mu-vuelta"><span className="mu-n">↩</span><span className="mu-pn"><b>Regreso a {paradas[0].denominacion}</b>{ruta?.tramos?.at(-1) ? <small>{fmtKm(ruta.tramos.at(-1).km)} · {fmtTiempo(ruta.tramos.at(-1).seg)}</small> : null}</span></li>}
                </ol>
              )}
              {paradas.length > 1 && (
                <div className="mu-resumen">
                  {calculando && <span className="nota">Calculando la ruta…</span>}
                  {!calculando && ruta && (
                    <>
                      <div className="mu-kpi"><span>Distancia</span><b>{fmtKm(ruta.km)}</b></div>
                      <div className="mu-kpi"><span>Tiempo de manejo</span><b>{fmtTiempo(ruta.seg)}</b></div>
                      <div className="mu-kpi"><span>Paradas</span><b>{paradas.length}</b></div>
                    </>
                  )}
                </div>
              )}
              {!calculando && ruta?.estimada && <p className="nota" style={{ margin: 0 }}>No se pudo consultar el servicio de rutas: se muestra una línea recta y una distancia estimada (recta × 1.3).</p>}
              {!calculando && ruta && !ruta.estimada && <p className="nota" style={{ margin: 0 }}>Ruta por calles (OpenStreetMap/OSRM). El tiempo es estimado y no considera tráfico.</p>}
              {paradas.length > 1 && (
                <div className="mu-ruta-acc">
                  <a className="btn btn-primary" href={enlace} target="_blank" rel="noopener noreferrer">Abrir ruta en Google Maps ↗</a>
                  <button className="btn" onClick={exportarRuta}>⬇ Descargar paradas (CSV)</button>
                </div>
              )}
              {demasiadas && <p className="nota" style={{ margin: 0 }}>Google Maps acepta hasta 9 paradas intermedias: en el enlace se incluyen las primeras. La ruta de este mapa sí considera todas.</p>}
            </section>
          </div>
        </div>
      )}

      {carga && <CargaUnidades onCerrar={() => setCarga(false)} onListo={(m) => { setAviso(m); cargar(); }} />}
    </div>
  );
}
