// Capa de movimiento (anime.js v4). Todo es opcional: si anime.js falla o el usuario
// prefiere menos movimiento, las funciones no hacen nada y la interfaz queda estática.
import { animate, stagger, createSpring } from "animejs";

export const reducirMovimiento = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Ejecuta fn sin dejar que un error de animación rompa la pantalla. */
export function seguro(fn) {
  if (reducirMovimiento()) return null;
  try { return fn(); } catch { return null; }
}

/** Easing irregular determinista (avanza a tirones, como en animejs.com). */
export const facilIrregular = (t) => {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const ruido = Math.sin(t * 38) * 0.04 + Math.sin(t * 91 + 1.3) * 0.02;
  return Math.min(1, Math.max(0, 1 - Math.pow(1 - t, 3) + ruido * (1 - t)));
};

/** Entrada escalonada de una lista de elementos. */
export function entradaEscalonada(elementos, { paso = 70, desde = "first" } = {}) {
  const lista = Array.from(elementos || []);
  if (!lista.length) return;
  seguro(() => animate(lista, {
    opacity: [0, 1], translateY: [18, 0], duration: 650, ease: "outExpo",
    delay: stagger(paso, { from: desde }),
  }));
}

/** Aparece al entrar en pantalla (IntersectionObserver). Devuelve función de limpieza. */
export function revelarAlEntrar(el) {
  if (!el || reducirMovimiento() || typeof IntersectionObserver === "undefined") return () => {};
  el.style.opacity = "0";
  const obs = new IntersectionObserver((entradas) => {
    if (!entradas.some((e) => e.isIntersecting)) return;
    obs.disconnect();
    const ok = seguro(() => animate(el, { opacity: [0, 1], translateY: [24, 0], duration: 700, ease: "outExpo" }));
    if (!ok) el.style.opacity = "";
  }, { threshold: 0.1 });
  obs.observe(el);
  return () => { obs.disconnect(); el.style.opacity = ""; };
}

/** Transición del cuerpo de una gráfica al cambiar de vista. */
export function transicionVista(el) {
  if (!el) return;
  seguro(() => animate(el, { opacity: [0, 1], translateY: [10, 0], duration: 450, ease: "outExpo" }));
}

const NUM = /-?\d[\d,]*(?:\.\d+)?/g;

/** Cuenta de un número a otro dentro de un texto ya formateado ("$4.5 M", "75", "100.0%"). */
export function animarNumeroTexto(el, textoFinal, desde = 0) {
  if (!el) return;
  el.textContent = textoFinal;
  const m = String(textoFinal).match(NUM);
  if (!m || m.length !== 1) return;
  const crudo = m[0];
  const final = parseFloat(crudo.replace(/,/g, ""));
  if (!Number.isFinite(final) || final === desde) return;
  const dec = (crudo.split(".")[1] || "").length;
  const agrupa = crudo.includes(",");
  const idx = textoFinal.indexOf(crudo);
  const pre = textoFinal.slice(0, idx), pos = textoFinal.slice(idx + crudo.length);
  const fmt = (v) => {
    const s = v.toFixed(dec);
    if (!agrupa) return s;
    const [e, d] = s.split(".");
    return e.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (d ? "." + d : "");
  };
  const estado = { v: desde };
  const a = seguro(() => animate(estado, {
    v: final, duration: 1100, ease: "outExpo",
    onUpdate: () => { el.textContent = pre + fmt(estado.v) + pos; },
    onComplete: () => { el.textContent = textoFinal; },
  }));
  if (!a) el.textContent = textoFinal;
}

/** Ola de entrada sobre una cuadrícula de celdas. */
export function ondaCuadricula(celdas, columnas) {
  const lista = Array.from(celdas || []);
  if (!lista.length) return;
  const filas = Math.ceil(lista.length / columnas);
  seguro(() => animate(lista, {
    opacity: [0, 1], scale: [0.4, 1], duration: 600, ease: "outExpo",
    delay: stagger(28, { grid: [columnas, filas], from: "first" }),
  }));
}

/** Pulso aleatorio continuo (contratos por vencer). */
export function pulsoAleatorio(celdas) {
  const lista = Array.from(celdas || []);
  if (!lista.length) return null;
  return seguro(() => animate(lista, {
    scale: [1, 1.35, 1], duration: 1400, ease: "inOutQuad", loop: true,
    delay: stagger(450, { from: "random" }),
  }));
}

/** Sacudida con easing irregular (contratos vencidos / aviso). */
export function sacudir(el) {
  if (!el) return;
  seguro(() => animate(el, { translateX: [0, -4, 4, -3, 3, 0], duration: 600, ease: facilIrregular }));
}

/** Rebote con resorte al pasar el cursor. */
export function resorte(el, escala) {
  if (!el) return;
  seguro(() => animate(el, { scale: escala, ease: createSpring({ stiffness: 220, damping: 12 }) }));
}
