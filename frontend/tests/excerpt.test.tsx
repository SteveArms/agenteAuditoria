import { describe, expect, it } from "vitest";

import { formatJson, parseExcerpt } from "@/lib/excerpt";

// Fragmentos con la forma real del backend: saltos de línea aplanados.
const TABLE = "Se cuentan desde el día siguiente (art. 69). | Derecho | Plazo | Base | |---|---|---| "
  + "| Información | 8 días hábiles | art. 69.1 | | Acceso | 20 días hábiles | art. 69.2 |";

describe("parseExcerpt", () => {
  it("reconstruye una tabla aplanada con su texto previo", () => {
    expect(parseExcerpt(TABLE)).toEqual([
      { kind: "text", text: "Se cuentan desde el día siguiente (art. 69)." },
      { kind: "table", header: ["Derecho", "Plazo", "Base"], rows: [["Información", "8 días hábiles", "art. 69.1"], ["Acceso", "20 días hábiles", "art. 69.2"]] },
    ]);
  });

  it("conserva la última fila aunque el recorte la deje incompleta", () => {
    const [, table] = parseExcerpt(`${TABLE} | Portabilidad | 20 días`);
    expect(table).toMatchObject({ kind: "table" });
    expect(table?.kind === "table" && table.rows.at(-1)).toEqual(["Portabilidad", "20 días…", ""]);
  });

  it("cierra el código en línea que deja abierto el recorte", () => {
    const [table] = parseExcerpt("| Estado | Significado | |---|---| | `APPROVED` | Aprobado. | | `FULFILLE");
    expect(table?.kind === "table" && table.rows.at(-1)).toEqual(["`FULFILLE`…", ""]);
  });

  it("separa un bloque JSON, también sin cerrar, y lo sangra", () => {
    const blocks = parseExcerpt('Campos: ```json { "request_id": "DSAR-DEMO-001", "request_types": ["access", "rectification"], "identity": { "status": "verified" ');
    expect(blocks[0]).toEqual({ kind: "text", text: "Campos:" });
    expect(blocks[1]).toEqual({
      kind: "code", lang: "json",
      code: '{\n  "request_id": "DSAR-DEMO-001",\n  "request_types": ["access", "rectification"],\n  "identity": {\n    "status": "verified"',
    });
  });

  it("detecta listas con dos o más guiones y deja un guion suelto en el texto", () => {
    expect(parseExcerpt("Requisitos: - nombre - documento - firma")).toEqual([
      { kind: "text", text: "Requisitos:" },
      { kind: "list", ordered: false, items: ["nombre", "documento", "firma"] },
    ]);
    expect(parseExcerpt("Plazo - según el perfil.")).toEqual([{ kind: "text", text: "Plazo - según el perfil." }]);
  });

  it("formatJson no rompe cadenas con llaves ni comas", () => {
    expect(formatJson('{"a": "x, {y}"}')).toBe('{\n  "a": "x, {y}"\n}');
  });
});

describe("títulos ISO en español", () => {
  // Fragmentos reales de iso-control-map.md tal como los devuelve el backend (recortados a 600 caracteres).
  const COMPLEMENTARY = "| Control | Título | Aplicación en el skill | |---|---|---| | A.1.3.2 | Determining and fulfilling obligations to PII principals | Paso 1 del skill: fijar el perfil legal antes de decidir | "
    + "| A.1.3.6 | Mechanism to object to PII processing | Derecho `objection`, con HITL | | A.1.3.8 | PII controllers' obligations to inform third p";
  const MAIN = "| Control | Título | Qué exige | |---|---|---| | A.1.3.7 | Access, correction or erasure | Acceso sin demora indebida (B.1.3.7) | | A.1.3.10 | Handling requests ";

  it("traduce los títulos de las tablas de controles, también el que corta el recorte", () => {
    const [table] = parseExcerpt(COMPLEMENTARY);
    expect(table?.kind === "table" && table.rows.map((row) => row[1])).toEqual([
      "Determinar y cumplir las obligaciones con los titulares de la PII",
      "Mecanismo para oponerse al tratamiento de la PII",
      "Obligación del responsable de informar a terceros",
    ]);
    const [main] = parseExcerpt(MAIN);
    expect(main?.kind === "table" && main.rows.map((row) => row[1])).toEqual(["Acceso, corrección o supresión", "Gestión de solicitudes"]);
  });

  it("solo traduce celdas completas: no reescribe frases dentro de otro texto", () => {
    const [table] = parseExcerpt("| A | B | |---|---| | Logging | Ver Logging y Access rights |");
    expect(table?.kind === "table" && table.rows[0]).toEqual(["Registro de eventos", "Ver Logging y Access rights"]);
  });
});
