const jwt = require("jsonwebtoken");
const { query } = require("../db/supabase");
const { calcular, puede } = require("../lib/permisos");

// Contexto del usuario (rol vigente, estado, permisos) con caché corta para no consultar la BD en cada petición.
const TTL_MS = 10000;
const cache = new Map();

async function cargarContexto(usuario) {
  const hit = cache.get(usuario);
  if (hit && Date.now() - hit.t < TTL_MS) return hit.v;
  const u = await query(
    "select usuario, rol, activo, token_version, correo, correo_verificado, debe_cambiar_password from usuarios where usuario = $1",
    [usuario]
  );
  const fila = u.rows[0];
  let ctx = null;
  if (fila) {
    const p = await query("select datos from permisos_usuario where usuario = $1", [usuario]);
    const overrides = p.rows[0] ? (typeof p.rows[0].datos === "string" ? JSON.parse(p.rows[0].datos) : p.rows[0].datos) : {};
    ctx = { ...fila, overrides, permisos: calcular(fila.rol, overrides) };
  }
  cache.set(usuario, { t: Date.now(), v: ctx });
  return ctx;
}

const invalidar = (usuario) => (usuario ? cache.delete(usuario) : cache.clear());

// Verifica el JWT (Authorization: Bearer <token>) y deja { usuario, rol, permisos, ... } en req.usuario.
async function requireAuth(req, res, next) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || "");
  if (!m) return res.status(401).json({ error: "Sesión no válida." });
  let p;
  try {
    p = jwt.verify(m[1], process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: "Sesión expirada." });
  }
  try {
    const ctx = await cargarContexto(p.usuario);
    if (!ctx || ctx.activo === false || Number(ctx.token_version) !== Number(p.v || 0)) {
      return res.status(401).json({ error: "Sesión expirada." });
    }
    req.usuario = {
      usuario: ctx.usuario, rol: ctx.rol, permisos: ctx.permisos,
      correo: ctx.correo, correoVerificado: ctx.correo_verificado, debeCambiarPassword: ctx.debe_cambiar_password,
    };
    next();
  } catch (e) {
    next(e);
  }
}

// Permite solo los roles indicados (requireAuth debe ir antes).
const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.usuario?.rol) ? next() : res.status(403).json({ error: "No tienes permiso para esta acción." });

// Exige nivel "lectura" o "editar" en alguna de las pestañas indicadas.
const requireTab = (tabs, nivel = "lectura") => (req, res, next) => {
  const lista = Array.isArray(tabs) ? tabs : [tabs];
  return lista.some((t) => puede(req.usuario?.permisos, t, nivel))
    ? next()
    : res.status(403).json({ error: "No tienes permiso para esta sección." });
};

module.exports = { requireAuth, requireRole, requireTab, invalidar, cargarContexto };
