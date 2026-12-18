import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    // PWA: guarda la app en el celular (service worker) para que abra aunque la red esté inestable
    // y se pueda instalar en la pantalla de inicio. Las llamadas a la API (Render) NO se guardan en caché.
    VitePWA({
      registerType: "autoUpdate", // al publicar una versión nueva, se actualiza sola
      injectRegister: false, // el registro se hace en src/main.jsx (con recarga automática al actualizar)
      includeAssets: ["favicon.png", "apple-touch-icon.png"],
      manifest: {
        name: "Dashboard Armot",
        short_name: "Armot",
        description: "Contratos, vigencias y seguimiento de Armot.",
        lang: "es",
        start_url: "./",
        scope: "./",
        display: "standalone",
        background_color: "#0e1526",
        theme_color: "#0e1526",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        cleanupOutdatedCaches: true,
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        runtimeCaching: [
          {
            // Tipografías de Google: se guardan para que no bloqueen la carga con red lenta.
            urlPattern: /^https:\/\/fonts\.(googleapis|gstatic)\.com\/.*/i,
            handler: "StaleWhileRevalidate",
            options: { cacheName: "fuentes", expiration: { maxEntries: 20, maxAgeSeconds: 60 * 60 * 24 * 365 } },
          },
        ],
      },
    }),
  ],
  base: "./", // rutas relativas: funciona en github.io/<repo>/ y en la raíz de cualquier hosting
  server: { port: 5173 },
});
