const crypto = require("crypto");

const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest("hex");
const tokenAleatorio = () => crypto.randomBytes(32).toString("hex");
const codigo6 = () => String(crypto.randomInt(0, 1000000)).padStart(6, "0");

// Mínimo 8 caracteres, con al menos una letra y un número.
function validarPassword(p) {
  const s = String(p ?? "");
  if (s.length < 8) return "La contraseña debe tener al menos 8 caracteres.";
  if (s.length > 100) return "La contraseña es demasiado larga.";
  if (!/[A-Za-z]/.test(s) || !/\d/.test(s)) return "La contraseña debe incluir letras y números.";
  return null;
}

function passwordTemporal() {
  const letras = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
  const nums = "23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += letras[crypto.randomInt(letras.length)];
  return s.slice(0, 4) + nums[crypto.randomInt(nums.length)] + s.slice(4) + nums[crypto.randomInt(nums.length)];
}

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const normalizarCorreo = (c) => String(c ?? "").trim().toLowerCase();

// Límite simple en memoria (suficiente para una sola instancia en Render).
const cubos = new Map();
function limitar(clave, max, ventanaMs) {
  const ahora = Date.now();
  const lista = (cubos.get(clave) || []).filter((t) => ahora - t < ventanaMs);
  if (lista.length >= max) { cubos.set(clave, lista); return false; }
  lista.push(ahora);
  cubos.set(clave, lista);
  return true;
}
// Contador de fallos: bloqueado() consulta sin sumar; fallo() registra un intento fallido.
function bloqueado(clave, max, ventanaMs) {
  const ahora = Date.now();
  return (cubos.get(clave) || []).filter((t) => ahora - t < ventanaMs).length >= max;
}
function fallo(clave) {
  const l = cubos.get(clave) || [];
  l.push(Date.now());
  cubos.set(clave, l.slice(-50));
}
setInterval(() => { const ahora = Date.now(); for (const [k, v] of cubos) if (!v.some((t) => ahora - t < 3600000)) cubos.delete(k); }, 600000).unref();

module.exports = { sha256, tokenAleatorio, codigo6, validarPassword, passwordTemporal, CORREO_RE, normalizarCorreo, limitar, bloqueado, fallo };
