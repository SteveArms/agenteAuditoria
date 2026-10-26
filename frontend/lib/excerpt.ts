// Presentación de fragmentos RAG. El backend aplana los saltos de línea y recorta a 1500 caracteres,
// así que aquí se reconstruyen tablas, listas y bloques de código solo para mostrarlos.

export const EXCERPT_LIMIT = 1500;

export type Block =
  | { kind: "text"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "table"; header: string[]; rows: string[][] }
  | { kind: "code"; lang: string; code: string };

const SEPARATOR = /\|(?:\s*:?-{3,}:?\s*\|)+/;

/** Divide el fragmento en bloques: código, tablas, listas y texto. */
export function parseExcerpt(excerpt: string): Block[] {
  const blocks: Block[] = [];
  let rest = excerpt.trim();
  while (rest) {
    const fence = rest.indexOf("```");
    if (fence === -1) {
      blocks.push(...parseProse(rest));
      break;
    }
    blocks.push(...parseProse(rest.slice(0, fence)));
    const afterFence = rest.slice(fence + 3);
    const lang = /^[a-z]+/i.exec(afterFence)?.[0] ?? "";
    const close = afterFence.indexOf("```", lang.length);
    // Un recorte puede dejar el bloque sin cerrar: el resto es código.
    const body = close === -1 ? afterFence.slice(lang.length) : afterFence.slice(lang.length, close);
    blocks.push({ kind: "code", lang, code: lang.toLowerCase() === "json" ? formatJson(body) : body.trim() });
    rest = close === -1 ? "" : afterFence.slice(close + 3).trim();
  }
  return blocks;
}

function parseProse(text: string): Block[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const separator = SEPARATOR.exec(trimmed);
  if (!separator) return parseLists(trimmed);
  const columns = (separator[0].match(/-{3,}/g) ?? []).length;
  const before = trimmed.slice(0, separator.index).trimEnd();
  const headerStart = nthPipeFromEnd(before, columns + 1);
  if (headerStart === -1) return parseLists(trimmed);
  const header = splitCells(before.slice(headerStart), columns)?.cells;
  if (!header) return parseLists(trimmed);

  const rows: string[][] = [];
  let tail = trimmed.slice(separator.index + separator[0].length).trimStart();
  while (tail.startsWith("|")) {
    const row = splitCells(tail, columns);
    if (!row) {
      // Fila cortada por el recorte del fragmento: se muestra lo que haya.
      const partial = tail.slice(1).split("|").map((cell) => localizeTruncated(cell.trim()));
      const last = partial.length - 1;
      if (partial[last] && !(partial[last] in REVERSE_TITLES)) partial[last] = markCut(partial[last]);
      rows.push([...partial, ...Array(Math.max(0, columns - partial.length)).fill("")].slice(0, columns));
      tail = "";
      break;
    }
    rows.push(row.cells);
    tail = tail.slice(row.length).trimStart();
  }
  const localized = rows.map((row) => row.map(localizeCell));
  return [...parseLists(before.slice(0, headerStart)), { kind: "table", header: header.map(localizeCell), rows: localized }, ...parseProse(tail)];
}

// Títulos de controles ISO/IEC 27701 que el corpus (iso-control-map.md) conserva en inglés, el idioma de la norma.
// Se traducen solo al mostrarlos: cambiar el corpus empeora el RAG léxico en el conjunto reservado.
// Coinciden con los títulos de dsar.services.controls.
export const ISO_TITLES_ES: Record<string, string> = {
  "Access, correction or erasure": "Acceso, corrección o supresión",
  "Providing copy of PII processed": "Copia de la PII tratada",
  "Handling requests": "Gestión de solicitudes",
  "Determining and fulfilling obligations to PII principals": "Determinar y cumplir las obligaciones con los titulares de la PII",
  "Determining / providing information to PII principals": "Determinar / proporcionar información a los titulares de la PII",
  "Mechanism to modify or withdraw consent": "Mecanismo para modificar o retirar el consentimiento",
  "Mechanism to object to PII processing": "Mecanismo para oponerse al tratamiento de la PII",
  "PII controllers' obligations to inform third parties": "Obligación del responsable de informar a terceros",
  "Automated decision making": "Decisiones automatizadas",
  "Retention / Disposal": "Conservación / Eliminación",
  "Records of transfer / of disclosures to third parties": "Registro de transferencias / de comunicaciones a terceros",
  "Access rights": "Derechos de acceso",
  "Protection of records": "Protección de registros",
  "Logging": "Registro de eventos",
  "Test information": "Información de prueba",
};

/** Solo celdas completas: nunca reescribe una frase dentro de otro texto. */
function localizeCell(cell: string): string {
  return ISO_TITLES_ES[cell] ?? cell;
}

// Títulos ya traducidos: una celda así está completa aunque viniera recortada.
const REVERSE_TITLES = Object.fromEntries(Object.values(ISO_TITLES_ES).map((title) => [title, true]));

/** Celda cortada por el recorte: cierra el código en línea abierto y termina en «…». */
function markCut(cell: string): string {
  const open = (cell.match(/`/g) ?? []).length % 2 === 1;
  return `${open ? `${cell}\`` : cell}…`;
}

/** En la fila que corta el recorte, también un prefijo que identifique un solo título. */
function localizeTruncated(cell: string): string {
  if (cell in ISO_TITLES_ES || cell.length < 10) return localizeCell(cell);
  const matches = Object.keys(ISO_TITLES_ES).filter((title) => title.startsWith(cell));
  return matches.length === 1 && matches[0] ? (ISO_TITLES_ES[matches[0]] ?? cell) : cell;
}

/** Índice de la n-ésima barra contando desde el final. */
function nthPipeFromEnd(text: string, n: number): number {
  let index = text.length;
  for (let count = 0; count < n; count += 1) {
    index = text.lastIndexOf("|", index - 1);
    if (index === -1) return -1;
  }
  return index;
}

/** Lee una fila «| a | b |» de `columns` celdas al principio del texto. */
function splitCells(text: string, columns: number): { cells: string[]; length: number } | null {
  if (!text.startsWith("|")) return null;
  const cells: string[] = [];
  let position = 1;
  for (let index = 0; index < columns; index += 1) {
    const next = text.indexOf("|", position);
    if (next === -1) return null;
    cells.push(text.slice(position, next).trim());
    position = next + 1;
  }
  return { cells, length: position };
}

function parseLists(text: string): Block[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const bullet = splitItems(trimmed, /(?:^|\s)- (?=\S)/g);
  if (bullet) return [...textBlock(bullet.lead), { kind: "list", ordered: false, items: bullet.items }];
  const numbered = splitItems(trimmed, /(?:^|\s)\d+\. (?=\S)/g);
  if (numbered) return [...textBlock(numbered.lead), { kind: "list", ordered: true, items: numbered.items }];
  return textBlock(trimmed);
}

// Solo es lista con dos o más marcadores; un guion suelto se queda en el texto.
function splitItems(text: string, marker: RegExp): { lead: string; items: string[] } | null {
  const starts = [...text.matchAll(marker)].map((match) => ({ at: match.index, length: match[0].length }));
  const first = starts[0];
  if (!first || starts.length < 2) return null;
  const items = starts.map((start, index) =>
    text.slice(start.at + start.length, starts[index + 1]?.at ?? text.length).trim());
  return { lead: text.slice(0, first.at), items };
}

function textBlock(text: string): Block[] {
  return text.trim() ? [{ kind: "text", text: text.trim() }] : [];
}

/** Sangra JSON aunque esté recortado; las listas cortas de valores quedan en una línea. */
export function formatJson(source: string): string {
  const text = source.trim();
  let out = "";
  let depth = 0;
  let inString = false;
  const newline = () => `\n${"  ".repeat(depth)}`;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (inString) {
      out += char;
      if (char === "\\") out += text[++index] ?? "";
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') { inString = true; out += char; continue; }
    if (/\s/.test(char)) continue;
    if (char === "[") {
      const end = matchingBracket(text, index);
      const inner = end === -1 ? "" : text.slice(index, end + 1);
      if (end !== -1 && !/[{[]/.test(inner.slice(1)) && inner.length <= 80) {
        out += inner.replace(/\s*,\s*/g, ", ");
        index = end;
        continue;
      }
    }
    if (char === "{" || char === "[") { depth += 1; out += char + newline(); continue; }
    if (char === "}" || char === "]") { depth = Math.max(0, depth - 1); out += newline() + char; continue; }
    if (char === ",") { out += char + newline(); continue; }
    if (char === ":") { out += ": "; continue; }
    out += char;
  }
  return out;
}

function matchingBracket(text: string, open: number): number {
  let inString = false;
  for (let index = open + 1; index < text.length; index += 1) {
    const char = text[index];
    if (inString) {
      if (char === "\\") index += 1;
      else if (char === '"') inString = false;
    } else if (char === '"') inString = true;
    else if (char === "]") return index;
    else if (char === "[") return -1;
  }
  return -1;
}

export type AnswerPart = { kind: "markdown"; text: string } | { kind: "blocks"; blocks: Block[] };

/** Párrafo de una sola línea con una estructura aplanada: tabla, bloque de código o lista. */
function isFlattened(paragraph: string): boolean {
  if (paragraph.includes("\n")) return false;
  return paragraph.includes("```") || SEPARATOR.test(paragraph)
    || parseLists(paragraph).some((block) => block.kind === "list");
}

/**
 * Separa la respuesta en Markdown normal y párrafos aplanados (p. ej. fragmentos copiados por el
 * modo guiado). El Markdown con saltos de línea reales se deja intacto.
 */
export function splitAnswer(answer: string): AnswerPart[] {
  const parts: AnswerPart[] = [];
  for (const paragraph of answer.split(/\n{2,}/)) {
    const trimmed = paragraph.trim();
    if (!trimmed) continue;
    if (isFlattened(trimmed)) {
      parts.push({ kind: "blocks", blocks: parseExcerpt(trimmed) });
      continue;
    }
    const last = parts.at(-1);
    if (last?.kind === "markdown") last.text += `\n\n${paragraph}`;
    else parts.push({ kind: "markdown", text: paragraph });
  }
  return parts;
}

export type Relevance = { level: 1 | 2 | 3; label: string };

/**
 * Relevancia relativa al mejor fragmento de la misma respuesta. Los puntajes (RRF, BM25 o coseno)
 * no son probabilidades, así que no se muestran como porcentaje.
 */
const LEVELS: Record<string, Relevance> = {
  alta: { level: 3, label: "Alta" },
  media: { level: 2, label: "Media" },
  baja: { level: 1, label: "Baja" },
};

/** Nivel que calcula la API (similitud con la pregunta); solo si falta, el relativo al mejor puntaje. */
export function relevanceOf(chunk: { relevance?: string | null; score: number; rank: number }, best: number): Relevance {
  return (chunk.relevance ? LEVELS[chunk.relevance] : undefined) ?? relevance(chunk.score, best, chunk.rank);
}

export function relevance(score: number, best: number, rank: number): Relevance {
  const ratio = best > 0 ? score / best : 0;
  if (rank === 1 || ratio >= 0.85) return { level: 3, label: "Alta" };
  if (ratio >= 0.6) return { level: 2, label: "Media" };
  return { level: 1, label: "Baja" };
}

/**
 * Sustituye «[chunk_id]» de las fuentes citadas por un enlace numerado a su tarjeta.
 * Los identificadores que no corresponden a ninguna fuente se dejan tal cual.
 */
export function linkCitations(answer: string, chunkIds: string[], anchor: (index: number) => string): string {
  return chunkIds.reduce((text, chunkId, index) =>
    text.split(`[${chunkId}]`).join(`[${index + 1}](#${anchor(index)})`), answer);
}
