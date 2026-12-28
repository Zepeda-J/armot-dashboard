// Envío de correos. Se usa el primer proveedor configurado:
//   BREVO_API_KEY   (https://brevo.com) permite verificar una sola dirección como remitente, sin dominio propio
//   RESEND_API_KEY  (https://resend.com) requiere un dominio verificado para escribirle a cualquiera
//   MAIL_FROM       remitente, p. ej. "Armot <tucorreo@gmail.com>" (en Brevo debe ser un remitente verificado)
//   APP_URL         URL pública del frontend, p. ej. https://zepeda-j.github.io/armot-dashboard/
function separarRemitente(texto) {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(texto);
  return m ? { name: m[1].replace(/^"|"$/g, "") || "Armot", email: m[2] } : { name: "Armot", email: texto.trim() };
}

const FROM = () => process.env.MAIL_FROM || "Armot Dashboard <onboarding@resend.dev>";

function appUrl() {
  const base = process.env.APP_URL || `${(process.env.FRONTEND_ORIGIN || "http://localhost:5173").replace(/\/$/, "")}/`;
  return base.endsWith("/") ? base : `${base}/`;
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function plantilla(titulo, cuerpoHtml) {
  return `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#1f2a44">
  <h2 style="margin:0 0 12px;color:#3a47d5">${esc(titulo)}</h2>${cuerpoHtml}
  <hr style="border:0;border-top:1px solid #e3e8f2;margin:24px 0 12px">
  <p style="font-size:12px;color:#7a8ca5">Armot · Corporativo de Limpieza. Si no solicitaste esto, ignora este correo.</p></div>`;
}

async function enviar({ para, asunto, html, texto }) {
  if (process.env.BREVO_API_KEY) {
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      signal: AbortSignal.timeout(12000),
      headers: { "api-key": process.env.BREVO_API_KEY, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: separarRemitente(FROM()), to: [{ email: para }], subject: asunto, htmlContent: html, textContent: texto }),
    });
    if (!r.ok) {
      console.error("[correo] Brevo respondió", r.status, (await r.text().catch(() => "")).slice(0, 300));
      throw new Error("No se pudo enviar el correo.");
    }
    return;
  }
  const llave = process.env.RESEND_API_KEY;
  if (!llave) {
    console.warn(`[correo] Ni BREVO_API_KEY ni RESEND_API_KEY están configuradas: no se envió «${asunto}» a ${para}.`);
    if (process.env.NODE_ENV !== "production") console.warn(`[correo] (solo desarrollo)\n${texto}`);
    const e = new Error("El envío de correos no está configurado en el servidor.");
    e.noConfigurado = true;
    throw e;
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(12000),
    headers: { Authorization: `Bearer ${llave}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: FROM(), to: [para], subject: asunto, html, text: texto }),
  });
  if (!r.ok) {
    const detalle = await r.text().catch(() => "");
    console.error("[correo] Resend respondió", r.status, detalle.slice(0, 300));
    throw new Error("No se pudo enviar el correo.");
  }
}

function correoRestablecer({ usuario, token, minutos }) {
  const url = `${appUrl()}?restablecer=${token}`;
  const texto = `Hola ${usuario}. Para crear una contraseña nueva abre este enlace (vence en ${minutos} minutos):\n${url}`;
  const html = plantilla("Restablecer contraseña", `
    <p>Hola <b>${esc(usuario)}</b>, recibimos una solicitud para cambiar tu contraseña.</p>
    <p><a href="${url}" style="display:inline-block;background:#3a47d5;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:600">Crear contraseña nueva</a></p>
    <p style="font-size:13px;color:#5b6b88">El enlace vence en ${minutos} minutos y solo puede usarse una vez.</p>`);
  return { asunto: "Restablecer tu contraseña · Armot", html, texto };
}

function correoCodigo({ usuario, codigo, minutos }) {
  const texto = `Hola ${usuario}. Tu código para confirmar este correo es ${codigo} (vence en ${minutos} minutos).`;
  const html = plantilla("Confirma tu correo", `
    <p>Hola <b>${esc(usuario)}</b>, usa este código para confirmar tu correo:</p>
    <p style="font-size:32px;letter-spacing:8px;font-weight:700;margin:12px 0">${codigo}</p>
    <p style="font-size:13px;color:#5b6b88">Vence en ${minutos} minutos.</p>`);
  return { asunto: "Tu código de confirmación · Armot", html, texto };
}

module.exports = { enviar, correoRestablecer, correoCodigo, appUrl };
