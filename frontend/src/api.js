const API_URL = import.meta.env.VITE_API_URL || "http://localhost:4000/api";

function obtenerToken() {
  return localStorage.getItem("armot_token");
}

// Aviso flotante (sin React) mientras el servidor tarda en responder, p. ej. al despertar en Render.
function avisoLento(mostrar) {
  if (typeof document === "undefined") return;
  let el = document.getElementById("armot-lento");
  if (!mostrar) { el?.remove(); return; }
  if (el) return;
  el = document.createElement("div");
  el.id = "armot-lento";
  el.setAttribute("role", "status");
  el.textContent = "⏳ El servidor está despertando, puede tardar hasta un minuto…";
  el.style.cssText = "position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9999;background:#1f2a44;color:#fff;padding:10px 16px;border-radius:12px;font:600 .85rem system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);max-width:90vw;text-align:center";
  document.body.appendChild(el);
}
let pendientesLentas = 0;

// En vez de recargar de golpe (y perder lo que se estaba escribiendo), avisa y deja elegir cuándo volver a entrar.
function avisoSesionCaducada() {
  if (typeof document === "undefined" || document.getElementById("armot-caducada")) return;
  const el = document.createElement("div");
  el.id = "armot-caducada";
  el.setAttribute("role", "alertdialog");
  el.style.cssText = "position:fixed;left:50%;top:18px;transform:translateX(-50%);z-index:10000;background:#1f2a44;color:#fff;padding:12px 16px;border-radius:12px;font:600 .88rem system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.4);display:flex;gap:12px;align-items:center;max-width:92vw";
  const t = document.createElement("span");
  t.textContent = "Tu sesión caducó. Copia lo que estabas escribiendo y vuelve a entrar.";
  const b = document.createElement("button");
  b.textContent = "Iniciar sesión";
  b.style.cssText = "background:#fff;color:#1f2a44;border:0;border-radius:8px;padding:6px 12px;font-weight:700;cursor:pointer";
  b.onclick = () => window.location.reload();
  el.append(t, b);
  document.body.appendChild(el);
}

async function solicitud(ruta, opciones = {}) {
  const token = obtenerToken();
  // Render (plan gratuito) tarda hasta ~1 min en despertar: se espera, pero con aviso claro si no responde.
  const ctl = new AbortController();
  let marcada = false;
  const lento = setTimeout(() => { marcada = true; pendientesLentas++; avisoLento(true); }, 6000);
  const corte = setTimeout(() => ctl.abort(), 75000);
  let respuesta;
  try {
  respuesta = await fetch(`${API_URL}${ruta}`, {
    signal: ctl.signal,
    ...opciones,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(opciones.headers || {}),
    },
  });
  } catch (e) {
    throw new Error(e.name === "AbortError" ? "El servidor tardó demasiado en responder. Intenta de nuevo en un momento." : "No se pudo conectar con el servidor. Revisa tu conexión.");
  } finally {
    clearTimeout(lento); clearTimeout(corte);
    if (marcada && --pendientesLentas <= 0) { pendientesLentas = 0; avisoLento(false); }
  }

  if (respuesta.status === 401 && !ruta.startsWith("/auth/login")) {
    localStorage.removeItem("armot_token");
    localStorage.removeItem("armot_usuario");
    avisoSesionCaducada();
    throw new Error("Tu sesión caducó. Inicia sesión de nuevo para continuar.");
  }

  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos.error || "Error de red.");
  }
  return datos;
}

const json = (metodo, cuerpo) => ({ method: metodo, body: JSON.stringify(cuerpo) });

export const api = {
  login: (usuario, password) => solicitud("/auth/login", json("POST", { usuario, password })),
  me: () => solicitud("/auth/me"),
  olvidePassword: (dato) => solicitud("/auth/olvide", json("POST", { dato })),
  restablecerPassword: (token, password) => solicitud("/auth/restablecer", json("POST", { token, password })),
  cambiarPassword: (actual, nueva) => solicitud("/auth/cambiar-password", json("POST", { actual, nueva })),
  solicitarCorreo: (correo) => solicitud("/auth/correo/solicitar", json("POST", { correo })),
  confirmarCorreo: (codigo) => solicitud("/auth/correo/confirmar", json("POST", { codigo })),

  unidades: () => solicitud("/unidades"),
  visitas: (clave) => solicitud(`/visitas?clave=${encodeURIComponent(clave)}`),
  fotoVisita: (id) => solicitud(`/visitas/${id}/foto`),
  registrarLlegada: (d) => solicitud("/visitas", json("POST", d)),
  registrarSalida: (id, d) => solicitud(`/visitas/${id}/salida`, json("PUT", d)),
  actualizarUnidad: (clave, d) => solicitud(`/unidades/${encodeURIComponent(clave)}`, json("PUT", d)),
  eliminarUnidad: (clave) => solicitud(`/unidades/${encodeURIComponent(clave)}`, { method: "DELETE" }),
  importarUnidades: (filas, modo) => solicitud("/unidades/importar", json("POST", { filas, modo })),

  // --- Administración (solo admin) ---
  adminCatalogo: () => solicitud("/admin/catalogo"),
  adminBitacora: (limite = 100) => solicitud(`/admin/bitacora?limite=${limite}`),
  adminUsuarios: () => solicitud("/admin/usuarios"),
  adminCrearUsuario: (d) => solicitud("/admin/usuarios", json("POST", d)),
  adminEditarUsuario: (u, d) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}`, json("PUT", d)),
  adminEliminarUsuario: (u) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}`, { method: "DELETE" }),
  adminPassword: (u, password) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}/password`, json("POST", { password })),
  adminEnviarReset: (u) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}/enviar-reset`, { method: "POST" }),
  adminPermisos: (u) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}/permisos`),
  adminGuardarPermisos: (u, overrides) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}/permisos`, json("PUT", { overrides })),
  adminRestablecerPermisos: (u) => solicitud(`/admin/usuarios/${encodeURIComponent(u)}/permisos`, { method: "DELETE" }),
  obtenerServicios: () => solicitud("/servicios"),
  preguntarIA: (pregunta, historial = []) => solicitud("/ai/chat", json("POST", { pregunta, historial })),
  obtenerArbolDrive: () => solicitud("/drive/tree"),

  // --- Tableros editables (facturacion | acuerdos) ---
  tablero: (clave) => solicitud(`/tableros/${clave}`),
  agregarFilas: (clave, filas, importar = false) => solicitud(`/tableros/${clave}`, json("POST", { filas, importar })),
  editarFila: (clave, id, datos) => solicitud(`/tableros/${clave}/${id}`, json("PUT", { datos })),
  eliminarFilas: (clave, ids) => solicitud(`/tableros/${clave}/eliminar`, json("POST", { ids })),

  // --- Organigrama Operacional (un solo documento compartido) ---
  organigrama: () => solicitud("/organigrama"),
  guardarOrganigrama: (doc) => solicitud("/organigrama", json("PUT", { doc })),

  // --- Personal (coordinadores | administracion) ---
  personal: (ruta) => solicitud(`/personal/${ruta}`),
  historialPersonal: (ruta) => solicitud(`/personal/${ruta}/historial`),
  crearPersona: (ruta, datos) => solicitud(`/personal/${ruta}`, json("POST", datos)),
  editarPersona: (ruta, id, datos) => solicitud(`/personal/${ruta}/${encodeURIComponent(id)}`, json("PUT", datos)),
  eliminarPersona: (ruta, id) => solicitud(`/personal/${ruta}/${encodeURIComponent(id)}`, { method: "DELETE" }),
  async fotoPersona(ruta, id) {
    const token = obtenerToken();
    const r = await fetch(`${API_URL}/personal/${ruta}/${encodeURIComponent(id)}/foto`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!r.ok) return null;
    return r.blob();
  },
};

export function guardarToken(token) {
  localStorage.setItem("armot_token", token);
}

export function guardarSesion(token, usuario, rol) {
  localStorage.setItem("armot_token", token);
  localStorage.setItem("armot_usuario", JSON.stringify({ usuario, rol }));
}

export function obtenerSesion() {
  const token = obtenerToken();
  const usuarioGuardado = localStorage.getItem("armot_usuario");
  if (!token || !usuarioGuardado) return null;
  return { token, ...JSON.parse(usuarioGuardado) };
}

export function cerrarSesion() {
  localStorage.removeItem("armot_token");
  localStorage.removeItem("armot_usuario");
}
