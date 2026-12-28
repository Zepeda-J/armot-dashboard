// Domicilio aproximado a partir de las coordenadas (OpenStreetMap / Nominatim: máximo 1 consulta por segundo).
const KEY = "armot_domicilios";
const leer = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };

export async function conDomicilios(paradas, { max = 40 } = {}) {
  const memo = leer();
  const salida = [];
  let consultas = 0;
  for (const p of paradas) {
    const id = `${p.latitud.toFixed(5)},${p.longitud.toFixed(5)}`;
    let domicilio = p.domicilio, aproximado = false;
    if (!domicilio && !p.esUbicacion) {
      if (!memo[id] && consultas < max) {
        if (consultas++) await new Promise((r) => setTimeout(r, 1100));
        try {
          const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&accept-language=es&lat=${p.latitud}&lon=${p.longitud}`, { signal: AbortSignal.timeout(8000) });
          if (r.ok) memo[id] = (await r.json()).display_name || "";
        } catch { /* sin conexión: queda sin domicilio */ }
      }
      domicilio = memo[id] || "";
      aproximado = !!domicilio;
    }
    salida.push({ ...p, domicilio: domicilio || "", aproximado });
  }
  try { localStorage.setItem(KEY, JSON.stringify(memo)); } catch { /* sin almacenamiento */ }
  return salida;
}
