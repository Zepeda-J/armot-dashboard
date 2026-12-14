import { useEffect, useRef, useState } from "react";
import { api } from "../api";
import AIModal from "./AIModal";

// Avisa a Jarvis (control por voz) de que ya hay respuesta, para que la lea en voz alta.
const avisar = (detalle) => window.dispatchEvent(new CustomEvent("armot:ia-respuesta", { detail: detalle }));

// El historial vive aquí; las respuestas (texto y gráficas) se muestran en una ventana emergente.
export default function AIAssistant() {
  const [mensajes, setMensajes] = useState([]);
  const [pensando, setPensando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const enviarRef = useRef(null);
  const pensandoRef = useRef(false);

  async function enviar(texto) {
    const t = texto.trim();
    if (!t || pensando) return;
    // Contexto para preguntas de seguimiento: los últimos mensajes, sin errores.
    const historial = mensajes.filter((m) => !m.error).slice(-6).map((m) => ({ role: m.role, content: m.content }));
    setMensajes((ms) => [...ms, { role: "user", content: t }]);
    setAbierto(true);
    setPensando(true);
    pensandoRef.current = true;
    try {
      const d = await api.preguntarIA(t, historial);
      setMensajes((ms) => [...ms, { role: "assistant", content: d.respuesta, graficas: d.graficas || [] }]);
      avisar({ respuesta: d.respuesta, nGraficas: (d.graficas || []).length });
    } catch (err) {
      setMensajes((ms) => [...ms, { role: "assistant", content: `⚠️ ${err.message}`, error: true }]);
      avisar({ error: true, respuesta: err.message });
    } finally {
      pensandoRef.current = false;
      setPensando(false);
    }
  }
  enviarRef.current = enviar;

  // Órdenes de voz de Jarvis: abrir/cerrar la ventana, nueva conversación o hacer una pregunta.
  useEffect(() => {
    const alOrden = (e) => {
      const { accion, texto } = e.detail || {};
      if (accion === "abrir") setAbierto(true);
      else if (accion === "cerrar") setAbierto(false);
      else if (accion === "alternar") setAbierto((v) => !v);
      else if (accion === "nueva") { if (!pensandoRef.current) setMensajes([]); }
      else if (accion === "preguntar") {
        if (pensandoRef.current) avisar({ error: true, respuesta: "Sigo procesando tu pregunta anterior." });
        else enviarRef.current(texto);
      }
    };
    window.addEventListener("armot:ia", alOrden);
    return () => window.removeEventListener("armot:ia", alOrden);
  }, []);

  // Avisa al menú lateral para que marque la entrada como activa.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent("armot:ia-estado", { detail: { abierto } }));
  }, [abierto]);

  return (
    <>
      {abierto && (
        <AIModal
          mensajes={mensajes}
          pensando={pensando}
          onEnviar={enviar}
          onNueva={() => setMensajes([])}
          onClose={() => setAbierto(false)}
        />
      )}
    </>
  );
}
