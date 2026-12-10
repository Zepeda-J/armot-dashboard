// Lectura de Excel (.xlsx) o CSV directamente en el navegador y conversión a filas de la tabla "servicios".
// El .xlsx se abre sin librerías externas: es un zip con XML; se descomprime con DecompressionStream.

/* ------------------------------------------------------------------ CSV */
export function leerCsv(texto) {
  const t = texto.replace(/^﻿/, "");
  const primera = t.split(/\r?\n/, 1)[0] || "";
  const delim = (primera.match(/;/g) || []).length > (primera.match(/,/g) || []).length ? ";" : ",";
  const filas = [];
  let fila = [];
  let celda = "";
  let comillas = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { celda += '"'; i++; } else if (c === '"') comillas = false; else celda += c;
    } else if (c === '"') comillas = true;
    else if (c === delim) { fila.push(celda); celda = ""; } else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(celda); filas.push(fila); fila = []; celda = "";
    } else celda += c;
  }
  if (celda !== "" || fila.length) { fila.push(celda); filas.push(fila); }
  return filas;
}

/* ----------------------------------------------------------------- XLSX */
async function abrirZip(buf) {
  const dv = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let e = buf.byteLength - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("El archivo no es un .xlsx válido.");
  const total = dv.getUint16(e + 10, true);
  let p = dv.getUint32(e + 16, true);
  const archivos = {};
  for (let i = 0; i < total && dv.getUint32(p, true) === 0x02014b50; i++) {
    const metodo = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const lho = dv.getUint32(p + 42, true);
    archivos[new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen))] = { metodo, csize, lho };
    p += 46 + nlen + elen + clen;
  }
  return {
    existe: (n) => !!archivos[n],
    async leer(nombre) {
      const f = archivos[nombre];
      if (!f) return null;
      const ini = f.lho + 30 + dv.getUint16(f.lho + 26, true) + dv.getUint16(f.lho + 28, true);
      const datos = u8.subarray(ini, ini + f.csize);
      if (f.metodo === 0) return new TextDecoder().decode(datos);
      const flujo = new Blob([datos]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      return new Response(flujo).text();
    },
  };
}

const xml = (t) => new DOMParser().parseFromString(t, "application/xml");
const colIdx = (ref) => [...ref.replace(/\d+/g, "")].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;

function hojaAMatriz(doc, compartidas) {
  const m = [];
  for (const c of doc.getElementsByTagName("c")) {
    const ref = c.getAttribute("r");
    if (!ref) continue;
    const fila = parseInt(ref.replace(/\D/g, ""), 10) - 1;
    const col = colIdx(ref);
    const t = c.getAttribute("t");
    let v = c.getElementsByTagName("v")[0]?.textContent ?? "";
    if (t === "s") v = compartidas[parseInt(v, 10)] ?? "";
    else if (t === "inlineStr") v = [...c.getElementsByTagName("t")].map((x) => x.textContent).join("");
    else if (t === "n" || t === null) v = v === "" ? "" : Number(v);
    (m[fila] ||= [])[col] = v;
  }
  return Array.from(m, (f) => f || []);
}

export async function leerXlsx(buf) {
  const zip = await abrirZip(buf);
  const compartidas = zip.existe("xl/sharedStrings.xml")
    ? [...xml(await zip.leer("xl/sharedStrings.xml")).getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent).join(""))
    : [];
  const libro = xml(await zip.leer("xl/workbook.xml"));
  const rels = xml(await zip.leer("xl/_rels/workbook.xml.rels"));
  const destino = {};
  for (const r of rels.getElementsByTagName("Relationship")) destino[r.getAttribute("Id")] = r.getAttribute("Target");
  const hojas = [...libro.getElementsByTagName("sheet")].map((s) => {
    const id = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    const t = destino[id] || "";
    return { nombre: s.getAttribute("name"), ruta: t.startsWith("/") ? t.slice(1) : `xl/${t}` };
  });
  const resultado = [];
  for (const h of hojas) {
    const contenido = await zip.leer(h.ruta);
    if (contenido) resultado.push({ nombre: h.nombre, matriz: hojaAMatriz(xml(contenido), compartidas) });
  }
  return resultado;
}

/* -------------------------------------------------------- Mapeo a columnas */
const limpio = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");

/** Devuelve la columna de "servicios" que corresponde a un encabezado, o null. */
export function columnaDe(encabezado) {
  const h = limpio(encabezado);
  if (!h) return null;
  if (h.includes("fecha")) return /inic/.test(h) ? "fecha_inicio" : /termin|fin|venc/.test(h) ? "fecha_termino" : null;
  if (h.includes("estatus")) return "estatus";
  if (/ejercicio|periodo|anio/.test(h)) return "ejercicio_fiscal";
  if (h.includes("contrato")) return "no_contrato";
  const nivel = /min/.test(h) ? "min" : /max/.test(h) ? "max" : null;
  if (/monto|importe/.test(h) && nivel) {
    if (/s(in)?iva/.test(h)) return `monto_${nivel}_sin_iva`;
    if (/c(on)?iva/.test(h)) return `monto_${nivel}_con_iva`;
    return null;
  }
  if (/operari|element|personal/.test(h) && nivel) return `operarios_${nivel}`;
  if (h.includes("unidad")) return "unidades";
  if (h.includes("empresa")) return "empresa";
  if (h === "estado" || h.includes("federativa")) return "estado";
  if (h.includes("dependencia") || h.startsWith("entidad") || h === "cliente") return "dependencia";
  return null;
}

const NUMERICAS = ["unidades", "operarios_min", "operarios_max", "monto_min_sin_iva", "monto_max_sin_iva", "monto_min_con_iva", "monto_max_con_iva"];
const FECHAS = ["fecha_inicio", "fecha_termino"];
export const COLUMNAS = ["dependencia", "estado", "empresa", ...NUMERICAS, ...FECHAS, "no_contrato", "ejercicio_fiscal", "estatus"];

function numero(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const n = Number(String(v ?? "").replace(/[$\s,]/g, ""));
  return Number.isFinite(n) ? n : 0;
}
function fecha(v) {
  if (v === "" || v == null) return "";
  if (typeof v === "number" || /^\d{5}(\.\d+)?$/.test(String(v).trim())) {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(v)) * 864e5);
    return d.toISOString().slice(0, 10);
  }
  return String(v).trim();
}

/** Busca la fila de encabezados (la primera con "dependencia") y convierte el resto en filas de la tabla. */
export function matrizAServicios(matriz) {
  const iEnc = matriz.slice(0, 15).findIndex((f) => f.some((c) => columnaDe(c) === "dependencia"));
  if (iEnc < 0) return { filas: [], reconocidas: [], faltantes: COLUMNAS, error: 'No encontré una columna "Dependencia" en las primeras filas.' };
  const mapa = {};
  matriz[iEnc].forEach((c, i) => { const col = columnaDe(c); if (col && !(col in mapa)) mapa[col] = i; });
  const filas = [];
  const calculadas = new Set();
  for (const f of matriz.slice(iEnc + 1)) {
    const r = {};
    for (const col of COLUMNAS) {
      const v = col in mapa ? f[mapa[col]] : undefined;
      r[col] = NUMERICAS.includes(col) ? numero(v) : FECHAS.includes(col) ? fecha(v) : String(v ?? "").trim();
    }
    if (!r.dependencia) continue;
    // Si solo viene un monto (con o sin IVA) se calcula el otro con IVA 16 %.
    for (const n of ["min", "max"]) {
      const sin = `monto_${n}_sin_iva`;
      const con = `monto_${n}_con_iva`;
      if (!(con in mapa) && sin in mapa) { r[con] = Math.round(r[sin] * 1.16); calculadas.add(con); }
      if (!(sin in mapa) && con in mapa) { r[sin] = Math.round(r[con] / 1.16); calculadas.add(sin); }
    }
    filas.push(r);
  }
  const reconocidas = COLUMNAS.filter((c) => c in mapa);
  const calc = COLUMNAS.filter((c) => calculadas.has(c));
  return { filas, reconocidas, calculadas: calc, faltantes: COLUMNAS.filter((c) => !(c in mapa) && !calculadas.has(c)), error: filas.length ? "" : "El archivo no tiene filas con dependencia." };
}

/** Lee un File (.xlsx, .csv) y devuelve { filas, reconocidas, faltantes, error, hoja }. */
export async function leerArchivoServicios(archivo) {
  if (/\.xlsx$/i.test(archivo.name)) {
    const hojas = await leerXlsx(await archivo.arrayBuffer());
    for (const h of hojas) {
      const r = matrizAServicios(h.matriz);
      if (!r.error) return { ...r, hoja: h.nombre };
    }
    return { filas: [], reconocidas: [], faltantes: COLUMNAS, error: 'Ninguna hoja del libro tiene una columna "Dependencia".', hoja: "" };
  }
  if (/\.xls$/i.test(archivo.name)) throw new Error("El formato .xls antiguo no se puede leer: guárdalo como .xlsx o CSV.");
  return { ...matrizAServicios(leerCsv(await archivo.text())), hoja: "CSV" };
}
