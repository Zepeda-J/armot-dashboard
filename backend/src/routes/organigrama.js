// Organigrama Operacional: el árbol completo (con fotos en miniatura) se guarda como un solo documento JSONB.
// La tabla se crea sola la primera vez (idempotente), así no hay que correr SQL a mano.
const express = require("express");
const { query, requireDb } = require("../db/supabase");
const { requireAuth, requireRole } = require("../middleware/auth");

const router = express.Router();
const CLAVE = "operaciones";
const MAX_BYTES = 5 * 1024 * 1024;

let lista = false;
async function asegurarTabla() {
  if (lista) return;
  await query(`create table if not exists organigrama_operacional (
    clave text primary key,
    doc jsonb not null,
    actualizado_por text,
    actualizado_en timestamptz not null default now()
  )`);
  await query("alter table organigrama_operacional enable row level security");
  lista = true;
}

// GET /api/organigrama -> { doc | null, actualizadoEn, actualizadoPor }
router.get("/", requireAuth, requireRole("admin", "usuario", "personal"), requireDb, async (req, res, next) => {
  try {
    await asegurarTabla();
    const r = await query("select doc, actualizado_por, actualizado_en from organigrama_operacional where clave = $1", [CLAVE]);
    if (!r.rows.length) return res.json({ doc: null });
    const f = r.rows[0];
    res.json({ doc: typeof f.doc === "string" ? JSON.parse(f.doc) : f.doc, actualizadoPor: f.actualizado_por, actualizadoEn: f.actualizado_en });
  } catch (e) {
    next(e);
  }
});

// PUT /api/organigrama  { doc: { raiz } }
router.put("/", requireAuth, requireRole("admin", "usuario"), requireDb, async (req, res, next) => {
  try {
    const doc = req.body?.doc;
    if (!doc || typeof doc !== "object" || !doc.raiz || typeof doc.raiz !== "object" || !Array.isArray(doc.raiz.hijos)) {
      return res.status(400).json({ error: "El organigrama enviado no es válido." });
    }
    const texto = JSON.stringify(doc);
    if (Buffer.byteLength(texto) > MAX_BYTES) return res.status(413).json({ error: "El organigrama es demasiado grande (fotos muy pesadas)." });
    await asegurarTabla();
    await query(
      `insert into organigrama_operacional (clave, doc, actualizado_por, actualizado_en) values ($1, $2::jsonb, $3, now())
       on conflict (clave) do update set doc = excluded.doc, actualizado_por = excluded.actualizado_por, actualizado_en = now()`,
      [CLAVE, texto, req.usuario.usuario]
    );
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

module.exports = router;
