require("dotenv").config();
const express = require("express");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const serviciosRoutes = require("./routes/servicios");
const aiRoutes = require("./routes/ai");
const driveRoutes = require("./routes/drive");
const tablerosRoutes = require("./routes/tableros");
const personalRoutes = require("./routes/personal");
const organigramaRoutes = require("./routes/organigrama");
const adminRoutes = require("./routes/admin");
const unidadesRoutes = require("./routes/unidades");
const { configurado: supabaseConfigurado } = require("./db/supabase");
const { migrar } = require("./db/migraciones");

if (!process.env.JWT_SECRET) {
  console.error("Falta JWT_SECRET en el archivo .env. Copia .env.example a .env y configúralo.");
  process.exit(1);
}

const app = express();

app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" });
  next();
});
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173" }));
// Límite mayor porque las fotos de perfil viajan en base64 (máx. 3 MB por foto).
// Fotos de perfil (base64) solo en personal; las cargas masivas (unidades, tableros) necesitan algo más; el resto, poco.
app.use("/api/personal", express.json({ limit: "6mb" }));
app.use(["/api/unidades", "/api/tableros"], express.json({ limit: "4mb" }));
app.use("/api/visitas", express.json({ limit: "1mb" }));
app.use("/api/unidades/importar", express.json({ limit: "8mb" }));
app.use(express.json({ limit: "512kb" }));

app.get("/api/health", (req, res) => res.json({ ok: true, supabase: supabaseConfigurado() }));

app.use("/api/auth", authRoutes);
app.use("/api/servicios", serviciosRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/drive", driveRoutes);
app.use("/api/tableros", tablerosRoutes);
app.use("/api/personal", personalRoutes);
app.use("/api/organigrama", organigramaRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/unidades", unidadesRoutes);
app.use("/api/visitas", require("./routes/visitas"));

// Manejo genérico de errores no capturados en las rutas.
app.use((err, req, res, next) => {
  console.error(err);
  // Los errores con status propio (p. ej. 503 de la fuente de datos) traen un mensaje útil para quien administra.
  if (err.status === 503) return res.status(503).json({ error: err.message });
  res.status(500).json({ error: "Error interno del servidor." });
});

app.set("trust proxy", 1); // Render va detrás de un proxy: así req.ip es la IP real

const PORT = process.env.PORT || 4000;
// Primero las migraciones y después se aceptan peticiones (migrar() nunca lanza: registra el error y sigue).
migrar().finally(() => {
  app.listen(PORT, () => {
    console.log(`Backend Armot escuchando en http://localhost:${PORT}`);
    if (!supabaseConfigurado()) console.log("Aviso: DATABASE_URL vacío — Coordinadores, Administración, Facturación y Acuerdos no tendrán datos.");
  });
});
process.on("unhandledRejection", (e) => console.error("[unhandledRejection]", e));
