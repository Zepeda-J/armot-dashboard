// Migraciones idempotentes: se ejecutan al arrancar y no borran nada existente.
const { query, configurado } = require("./supabase");

const PASOS = [
  "alter table usuarios add column if not exists correo text",
  "alter table usuarios add column if not exists correo_verificado boolean not null default false",
  "alter table usuarios add column if not exists activo boolean not null default true",
  "alter table usuarios add column if not exists debe_cambiar_password boolean not null default false",
  "alter table usuarios add column if not exists token_version integer not null default 0",
  "create unique index if not exists usuarios_correo_verificado_uq on usuarios (lower(correo)) where correo_verificado",
  `create table if not exists tokens_correo (
     id serial primary key,
     usuario text not null,
     tipo text not null,
     hash text not null,
     correo text,
     expira timestamptz not null,
     usado boolean not null default false,
     intentos integer not null default 0,
     creado_en timestamptz not null default now()
   )`,
  "create index if not exists tokens_correo_hash_idx on tokens_correo (hash)",
  `create table if not exists permisos_usuario (
     usuario text primary key,
     datos jsonb not null default '{}'::jsonb,
     actualizado_por text,
     actualizado_en timestamptz not null default now()
   )`,
  `create table if not exists unidades_medicas (
     clave text primary key,
     denominacion text not null,
     region text not null default '',
     latitud double precision not null,
     longitud double precision not null,
     enlace text not null default '',
     es_hospital boolean not null default false,
     actualizado_en timestamptz not null default now()
   )`,
  "alter table unidades_medicas add column if not exists domicilio text not null default ''",
  "alter table unidades_medicas add column if not exists operarios integer",
  "alter table unidades_medicas add column if not exists apertura text not null default ''",
  "alter table unidades_medicas add column if not exists cierre text not null default ''",
  `create table if not exists visitas (
    id bigserial primary key, clave text not null, usuario text not null,
    llegada timestamptz not null default now(), salida timestamptz,
    observaciones text not null default '', foto text not null default '',
    latitud double precision, longitud double precision)`,
  "create index if not exists visitas_clave on visitas (clave, llegada desc)",
  "alter table visitas enable row level security",
  "alter table unidades_medicas add column if not exists servicios jsonb not null default '{}'",
  `create table if not exists bitacora (
     id bigserial primary key,
     fecha timestamptz not null default now(),
     usuario text,
     accion text not null,
     objeto text,
     detalle text,
     ip text
   )`,
  "create index if not exists bitacora_fecha_idx on bitacora (fecha desc)",
  "alter table bitacora enable row level security",
  "alter table unidades_medicas enable row level security",
  "alter table tokens_correo enable row level security",
  "alter table permisos_usuario enable row level security",
];

async function migrar() {
  if (!configurado()) return;
  try {
    for (const sql of PASOS) await query(sql);
    console.log("[db] migraciones de usuarios/permisos listas.");
  } catch (e) {
    console.error("[db] no se pudieron aplicar las migraciones:", e.message);
  }
}

module.exports = { migrar, PASOS };
