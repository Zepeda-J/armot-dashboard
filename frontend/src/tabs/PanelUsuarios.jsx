import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import Banner from "../components/Banner";
import Modal from "../components/Modal";

const ROL_TXT = { admin: "Administrador", usuario: "Usuario", personal: "Personal" };
const NIVEL_TXT = { ninguno: "Sin acceso", lectura: "Solo lectura", editar: "Edición" };
const CAMPO_TXT = { ninguno: "Oculto", lectura: "Lectura", editar: "Editar" };
const rango = (n) => ["ninguno", "lectura", "editar"].indexOf(n);

function Seg({ opciones, valor, onChange, etiquetas, deshabilitado }) {
  return (
    <div className="seg adm-seg" role="group">
      {opciones.map((o) => (
        <button key={o} type="button" className={valor === o ? "on" : ""} aria-pressed={valor === o} disabled={deshabilitado} onClick={() => onChange(o)}>{etiquetas[o]}</button>
      ))}
    </div>
  );
}

// ---- Editor de permisos de un usuario ------------------------------------------------------
function EditorPermisos({ usuario, catalogo, onCerrar, onGuardado }) {
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [info, setInfo] = useState(null);
  const [draft, setDraft] = useState(null);
  const [abierta, setAbierta] = useState(null);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.adminPermisos(usuario)
      .then((d) => { setInfo(d); setDraft(JSON.parse(JSON.stringify(d.efectivo))); setCargando(false); })
      .catch((e) => { setError(e.message); setCargando(false); });
  }, [usuario]);

  const cambiarTab = (id, nivel) => setDraft((d) => {
    const t = { ...d[id], nivel };
    t.campos = Object.fromEntries(Object.keys(t.campos).map((c) => [c, nivel]));
    t.crear = nivel === "editar"; t.eliminar = nivel === "editar";
    return { ...d, [id]: t };
  });
  const cambiarCampo = (id, campo, nivel) => setDraft((d) => ({ ...d, [id]: { ...d[id], campos: { ...d[id].campos, [campo]: nivel } } }));
  const cambiarAccion = (id, a, v) => setDraft((d) => ({ ...d, [id]: { ...d[id], [a]: v } }));

  // Solo se guardan las diferencias con la plantilla del rol.
  function aOverrides() {
    const o = { tabs: {}, campos: {}, acciones: {} };
    for (const p of catalogo.pestanas) {
      const dr = draft[p.id], pl = info.plantilla[p.id];
      if (dr.nivel !== pl.nivel) o.tabs[p.id] = dr.nivel;
      for (const [c, n] of Object.entries(dr.campos)) if (n !== dr.nivel) (o.campos[p.id] ||= {})[c] = n;
      if (p.acciones && dr.nivel === "editar") {
        for (const a of p.acciones) if (dr[a] !== pl[a]) (o.acciones[p.id] ||= {})[a] = dr[a];
      }
    }
    return o;
  }

  async function guardar() {
    setGuardando(true); setError("");
    try { await api.adminGuardarPermisos(usuario, aOverrides()); onGuardado(); onCerrar(); }
    catch (e) { setError(e.message); setGuardando(false); }
  }
  async function plantilla() {
    if (!window.confirm("¿Volver a los permisos estándar del rol?")) return;
    setGuardando(true);
    try { await api.adminRestablecerPermisos(usuario); onGuardado(); onCerrar(); }
    catch (e) { setError(e.message); setGuardando(false); }
  }

  return (
    <Modal titulo={`🔐 Permisos de ${usuario}`} onClose={onCerrar}>
      <div className="form-modal adm-perm">
        {cargando && <div className="aviso">Cargando…</div>}
        {error && <div className="error-msg">{error}</div>}
        {info?.bloqueado && <div className="aviso">Los administradores siempre tienen acceso completo.</div>}
        {draft && !info.bloqueado && (
          <>
            <p className="nota" style={{ margin: 0 }}>
              Rol <b>{ROL_TXT[info.rol]}</b>: elige qué pestañas ve y, dentro de cada una, qué campos ve o edita. Lo que no cambies sigue la plantilla del rol.
            </p>
            {catalogo.pestanas.map((p) => {
              const t = draft[p.id];
              const niveles = p.soloLectura ? ["ninguno", "lectura"] : ["ninguno", "lectura", "editar"];
              const abiertaAqui = abierta === p.id;
              const cambios = t.nivel !== info.plantilla[p.id].nivel || Object.entries(t.campos).some(([c, n]) => n !== t.nivel);
              return (
                <div key={p.id} className={`adm-tab${t.nivel === "ninguno" ? " off" : ""}`}>
                  <div className="adm-tab-h">
                    <b>{p.etiqueta}{cambios && <span className="adm-mod" title="Distinto a la plantilla"> ●</span>}</b>
                    <Seg opciones={niveles} valor={t.nivel} etiquetas={NIVEL_TXT} onChange={(n) => cambiarTab(p.id, n)} />
                  </div>
                  {t.nivel !== "ninguno" && (p.campos.length > 0 || p.acciones) && (
                    <div className="adm-tab-b">
                      {p.acciones && t.nivel === "editar" && (
                        <div className="adm-acc">
                          {p.acciones.includes("crear") && <label><input type="checkbox" checked={!!t.crear} onChange={(e) => cambiarAccion(p.id, "crear", e.target.checked)} /> Puede agregar{p.id === "facturacion" || p.id === "acuerdos" ? " e importar" : ""}</label>}
                          {p.acciones.includes("eliminar") && <label><input type="checkbox" checked={!!t.eliminar} onChange={(e) => cambiarAccion(p.id, "eliminar", e.target.checked)} /> Puede eliminar</label>}
                        </div>
                      )}
                      {p.campos.length > 0 && (
                        <>
                          <button type="button" className="fb-link" onClick={() => setAbierta(abiertaAqui ? null : p.id)} aria-expanded={abiertaAqui}>
                            {abiertaAqui ? "▾ Ocultar campos" : `▸ Campos (${p.campos.length})`}
                          </button>
                          {abiertaAqui && (
                            <div className="adm-campos">
                              {p.campos.map((c) => {
                                const opc = ["ninguno", "lectura", "editar"].filter((n) => rango(n) <= rango(t.nivel));
                                return (
                                  <div key={c.n} className="adm-campo">
                                    <span>{c.etiqueta}</span>
                                    <Seg opciones={opc} valor={t.campos[c.n]} etiquetas={CAMPO_TXT} onChange={(n) => cambiarCampo(p.id, c.n, n)} />
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}
        <div className="form-actions">
          {draft && !info.bloqueado && <button className="btn" onClick={plantilla} disabled={guardando} style={{ marginRight: "auto" }}>↺ Usar plantilla del rol</button>}
          <button className="btn" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          {draft && !info.bloqueado && <button className="btn btn-primary" onClick={guardar} disabled={guardando}>{guardando ? "Guardando…" : "💾 Guardar permisos"}</button>}
        </div>
      </div>
    </Modal>
  );
}

// ---- Alta de usuario -------------------------------------------------------------------------
function FormUsuario({ onCreado, onCancelar }) {
  const [v, setV] = useState({ usuario: "", rol: "usuario", correo: "", password: "" });
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [resultado, setResultado] = useState(null);
  const set = (k, x) => setV((p) => ({ ...p, [k]: x }));

  async function crear() {
    setGuardando(true); setError("");
    try {
      const r = await api.adminCrearUsuario({ ...v, usuario: v.usuario.trim() });
      setResultado(r); onCreado();
    } catch (e) { setError(e.message); } finally { setGuardando(false); }
  }

  if (resultado) {
    return (
      <div className="form-modal">
        <div className="nota">Usuario <b>{resultado.usuario}</b> creado.</div>
        {resultado.passwordTemporal && (
          <div className="adm-temp">
            <span>Contraseña temporal (se muestra solo una vez):</span>
            <code>{resultado.passwordTemporal}</code>
            <button className="btn" onClick={() => navigator.clipboard?.writeText(resultado.passwordTemporal)}>Copiar</button>
          </div>
        )}
        <p className="nota" style={{ margin: 0 }}>Al entrar por primera vez se le pedirá cambiarla y podrá registrar su correo.</p>
        <div className="form-actions"><button className="btn btn-primary" onClick={onCancelar}>Listo</button></div>
      </div>
    );
  }
  return (
    <div className="form-modal">
      <div className="form-grid">
        <label className="field"><span className="field-label">Usuario *</span>
          <input className="input" value={v.usuario} onChange={(e) => set("usuario", e.target.value)} autoComplete="off" /></label>
        <label className="field"><span className="field-label">Rol</span>
          <select className="select" value={v.rol} onChange={(e) => set("rol", e.target.value)}>
            {Object.entries(ROL_TXT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
        <label className="field"><span className="field-label">Correo (opcional)</span>
          <input className="input" type="email" value={v.correo} onChange={(e) => set("correo", e.target.value)} autoComplete="off" /></label>
        <label className="field"><span className="field-label">Contraseña (vacío = generar temporal)</span>
          <input className="input" type="text" value={v.password} onChange={(e) => set("password", e.target.value)} autoComplete="off" /></label>
      </div>
      {error && <div className="error-msg">{error}</div>}
      <div className="form-actions">
        <button className="btn" onClick={onCancelar} disabled={guardando}>Cancelar</button>
        <button className="btn btn-primary" onClick={crear} disabled={guardando || !v.usuario.trim()}>{guardando ? "Creando…" : "➕ Crear usuario"}</button>
      </div>
    </div>
  );
}

// ---- Editar o agregar el correo de un usuario ------------------------------------------------
const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// ---- Bitácora: últimos movimientos de administración ------------------------------------------------
function Bitacora() {
  const [abierta, setAbierta] = useState(false);
  const [est, setEst] = useState({ cargando: false, error: "", filas: null });
  function cargar() {
    setEst({ cargando: true, error: "", filas: null });
    api.adminBitacora(150).then((d) => setEst({ cargando: false, error: "", filas: d.registros })).catch((e) => setEst({ cargando: false, error: e.message, filas: null }));
  }
  function alternar() { const v = !abierta; setAbierta(v); if (v) cargar(); }
  return (
    <section className="adm-bit">
      <button type="button" className="btn" onClick={alternar} aria-expanded={abierta}>{abierta ? "▾" : "▸"} 📜 Bitácora de cambios</button>
      {abierta && (
        <div style={{ marginTop: 10 }}>
          {est.cargando && <div className="aviso">Cargando…</div>}
          {est.error && <div className="error-msg">{est.error}</div>}
          {est.filas && !est.filas.length && <div className="nota">Todavía no hay movimientos registrados.</div>}
          {est.filas?.length > 0 && (
            <div className="tbl-wrap" style={{ "--alto": "320px" }}>
              <table className="tbl"><thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Objeto</th><th>Detalle</th></tr></thead>
                <tbody>{est.filas.map((r) => (
                  <tr key={r.id}><td>{new Date(r.fecha).toLocaleString("es-MX")}</td><td>{r.usuario || "—"}</td><td>{r.accion}</td><td>{r.objeto || "—"}</td><td>{r.detalle || ""}</td></tr>
                ))}</tbody></table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function FormCorreo({ usuario, correo, onGuardar, onCancelar }) {
  const [v, setV] = useState(correo || "");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const limpio = v.trim();
  const invalido = limpio !== "" && !CORREO_RE.test(limpio);

  async function guardar(valor) {
    setGuardando(true); setError("");
    try { await onGuardar(valor); } catch (e) { setError(e.message); setGuardando(false); }
  }

  return (
    <div className="form-modal">
      <label className="field"><span className="field-label">Correo electrónico de <b>{usuario}</b></span>
        <input className="input" type="email" value={v} onChange={(e) => setV(e.target.value)} placeholder="nombre@empresa.com" autoComplete="off" autoFocus /></label>
      <p className="nota" style={{ margin: "10px 0 0" }}>
        El correo queda <b>sin confirmar</b> hasta que la persona lo valide con un código en «Mi perfil». Solo a un correo confirmado se le puede enviar el enlace para restablecer la contraseña.
      </p>
      {invalido && <div className="error-msg">Escribe un correo válido, por ejemplo nombre@empresa.com.</div>}
      {error && <div className="error-msg">{error}</div>}
      <div className="form-actions">
        {correo && <button className="btn" style={{ marginRight: "auto", color: "var(--red)" }} onClick={() => guardar("")} disabled={guardando}>Quitar correo</button>}
        <button className="btn" onClick={onCancelar} disabled={guardando}>Cancelar</button>
        <button className="btn btn-primary" onClick={() => guardar(limpio)} disabled={guardando || !limpio || invalido || limpio.toLowerCase() === (correo || "").toLowerCase()}>{guardando ? "Guardando…" : "💾 Guardar correo"}</button>
      </div>
    </div>
  );
}

// ---- Panel ----------------------------------------------------------------------------------------
export default function PanelUsuarios({ yo }) {
  const [estado, setEstado] = useState({ cargando: true, error: "", usuarios: [] });
  const [catalogo, setCatalogo] = useState(null);
  const [aviso, setAviso] = useState(null);
  const [permisosDe, setPermisosDe] = useState(null);
  const [nuevo, setNuevo] = useState(false);
  const [correoDe, setCorreoDe] = useState(null);
  const [busqueda, setBusqueda] = useState("");

  const cargar = useCallback(() => {
    api.adminUsuarios()
      .then((d) => setEstado({ cargando: false, error: "", usuarios: d.usuarios }))
      .catch((e) => setEstado((s) => ({ ...s, cargando: false, error: e.message })));
  }, []);
  useEffect(() => { cargar(); api.adminCatalogo().then(setCatalogo).catch(() => {}); }, [cargar]);

  const lista = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return estado.usuarios.filter((u) => !q || `${u.usuario} ${u.correo} ${u.rol}`.toLowerCase().includes(q));
  }, [estado.usuarios, busqueda]);

  async function guardarCorreo(valor) {
    const nombre = correoDe.usuario;
    await api.adminEditarUsuario(nombre, { correo: valor });
    setAviso({ ok: true, t: valor ? `Correo de ${nombre} guardado. Queda pendiente de confirmar.` : `Correo de ${nombre} eliminado.` });
    setCorreoDe(null);
    cargar();
  }

  async function accion(fn, okTxt) {
    try { const r = await fn(); setAviso({ ok: true, t: okTxt ?? r?.mensaje ?? "Listo.", extra: r?.passwordTemporal }); cargar(); }
    catch (e) { setAviso({ ok: false, t: e.message }); }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <Banner icono="🛡️" titulo="Usuarios y permisos" subtitulo="Altas, contraseñas y qué ve o edita cada usuario en cada pestaña"
        pills={[`👥 ${estado.usuarios.length} usuarios`, `🗓️ ${new Date().toLocaleDateString("es-MX")}`]} />

      <div className="toolbar">
        <input className="input" style={{ maxWidth: 280 }} placeholder="🔎 Buscar usuario o correo" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        <span className="toolbar-sp" />
        <button className="btn btn-primary" onClick={() => setNuevo(true)}>➕ Nuevo usuario</button>
      </div>

      {aviso && (
        <div className={aviso.ok ? "nota" : "error-msg"} role="status" onClick={() => setAviso(null)}>
          {aviso.t}
          {aviso.extra && <span className="adm-temp"> Contraseña temporal: <code>{aviso.extra}</code> <button className="btn" onClick={(e) => { e.stopPropagation(); navigator.clipboard?.writeText(aviso.extra); }}>Copiar</button></span>}
        </div>
      )}
      {estado.cargando && <div className="aviso">Cargando usuarios…</div>}
      {estado.error && <div className="aviso" style={{ color: "var(--red)" }}>{estado.error}</div>}

      {!estado.cargando && !estado.error && (
        <div className="tbl-wrap" style={{ "--alto": "560px" }}>
          <table className="tbl adm-tbl">
            <thead><tr><th>Usuario</th><th>Rol</th><th>Correo</th><th>Estado</th><th>Permisos</th><th /></tr></thead>
            <tbody>
              {lista.map((u) => {
                const soy = u.usuario === yo;
                return (
                  <tr key={u.usuario} className={u.activo ? "" : "adm-off"}>
                    <td><b>{u.usuario}</b>{soy && <span className="adm-yo"> (tú)</span>}{u.debeCambiarPassword && <span className="estatus-tag" style={{ "--c": "#FFA15A", marginLeft: 6 }}>Contraseña temporal</span>}</td>
                    <td>
                      <select className="select" value={u.rol} disabled={soy} onChange={(e) => accion(() => api.adminEditarUsuario(u.usuario, { rol: e.target.value }), "Rol actualizado.")} aria-label={`Rol de ${u.usuario}`}>
                        {Object.entries(ROL_TXT).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                      </select>
                    </td>
                    <td>
                      <div className="adm-correo">
                        {u.correo ? <span>{u.correo} {u.correoVerificado ? <span title="Confirmado" style={{ color: "var(--green)" }}>✓</span> : <span title="Sin confirmar" style={{ color: "var(--amber)" }}>⚠</span>}</span> : <span className="nota" style={{ padding: 0, background: "none", border: 0 }}>Sin correo</span>}
                        <button className="btn" title={u.correo ? "Editar correo" : "Agregar correo"} aria-label={`${u.correo ? "Editar" : "Agregar"} correo de ${u.usuario}`} onClick={() => setCorreoDe(u)}>{u.correo ? "✏️" : "＋ Agregar"}</button>
                      </div>
                    </td>
                    <td>
                      <label className="adm-sw"><input type="checkbox" checked={u.activo} disabled={soy} onChange={(e) => accion(() => api.adminEditarUsuario(u.usuario, { activo: e.target.checked }), e.target.checked ? "Usuario activado." : "Usuario desactivado y sesiones cerradas.")} /> {u.activo ? "Activo" : "Inactivo"}</label>
                    </td>
                    <td>
                      {u.rol === "admin" ? <span className="nota" style={{ padding: 0, background: "none", border: 0 }}>Acceso total</span>
                        : <button className="btn" onClick={() => setPermisosDe(u.usuario)} disabled={!catalogo}>🔐 {u.personalizado ? "Personalizados" : "Plantilla del rol"}</button>}
                    </td>
                    <td><div className="adm-acc-td">
                      <button className="btn" title="Enviar enlace de restablecimiento al correo" disabled={!u.correo || !u.correoVerificado} onClick={() => accion(() => api.adminEnviarReset(u.usuario))}>✉️ Enviar enlace</button>
                      <button className="btn" title={soy ? "Tu propia contraseña se cambia en «Mi perfil»" : "Asignar una contraseña temporal"} disabled={soy} onClick={() => window.confirm(`¿Asignar una contraseña temporal a ${u.usuario}? Se cerrarán sus sesiones.`) && accion(() => api.adminPassword(u.usuario), `Contraseña temporal asignada a ${u.usuario}.`)}>🔑 Temporal</button>
                      {!soy && <button className="btn" style={{ color: "var(--red)" }} title="Eliminar usuario" onClick={() => window.confirm(`¿Eliminar a ${u.usuario}? No se puede deshacer.`) && accion(() => api.adminEliminarUsuario(u.usuario), "Usuario eliminado.")}>🗑️</button>}
                    </div></td>
                  </tr>
                );
              })}
              {!lista.length && <tr><td colSpan={6} className="nota">Ningún usuario coincide.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <Bitacora />

      {correoDe && <Modal titulo={`✉️ Correo de ${correoDe.usuario}`} onClose={() => setCorreoDe(null)}><FormCorreo usuario={correoDe.usuario} correo={correoDe.correo} onGuardar={guardarCorreo} onCancelar={() => setCorreoDe(null)} /></Modal>}
      {nuevo && <Modal titulo="➕ Nuevo usuario" onClose={() => setNuevo(false)}><FormUsuario onCreado={cargar} onCancelar={() => setNuevo(false)} /></Modal>}
      {permisosDe && catalogo && <EditorPermisos usuario={permisosDe} catalogo={catalogo} onCerrar={() => setPermisosDe(null)} onGuardado={() => { cargar(); setAviso({ ok: true, t: "Permisos guardados. Se aplican en segundos." }); }} />}
    </div>
  );
}
