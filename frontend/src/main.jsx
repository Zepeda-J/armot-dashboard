import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { aplicarTema, temaInicial } from "./lib/tema";
import "./styles.css";
import { registerSW } from "virtual:pwa-register";

// PWA: al publicar una versión nueva, la app se actualiza sola (recarga una vez) en vez de quedarse con la anterior guardada.
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const revisar = () => reg.update().catch(() => {});
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") revisar(); });
    setInterval(revisar, 30 * 60 * 1000);
  },
});

aplicarTema(temaInicial());

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
