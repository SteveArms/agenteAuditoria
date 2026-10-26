import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { FuentesCitadas } from "@/components/FuentesCitadas";
import { Markdown } from "@/components/Markdown";
import type { RagChunk } from "@/lib/api";
import { formatJson, linkCitations, parseExcerpt, relevance, relevanceOf, splitAnswer } from "@/lib/excerpt";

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

describe("splitAnswer", () => {
  it("formatea solo los párrafos aplanados y deja el Markdown normal", () => {
    const answer = ["Contexto recuperado:", "[1](#f-1) **Plazos**", TABLE, "- uno\n- dos"].join("\n\n");
    const parts = splitAnswer(answer);
    expect(parts).toHaveLength(3);
    expect(parts[0]).toEqual({ kind: "markdown", text: "Contexto recuperado:\n\n[1](#f-1) **Plazos**" });
    expect(parts[1]).toMatchObject({ kind: "blocks" });
    expect(parts[1]?.kind === "blocks" && parts[1].blocks.map((block) => block.kind)).toEqual(["text", "table"]);
    expect(parts[2]).toEqual({ kind: "markdown", text: "- uno\n- dos" });
  });

  it("una respuesta sin estructuras aplanadas queda como un único bloque Markdown", () => {
    expect(splitAnswer("Hola.\n\nSegundo párrafo con un guion - suelto.")).toEqual([
      { kind: "markdown", text: "Hola.\n\nSegundo párrafo con un guion - suelto." },
    ]);
  });
});

describe("linkCitations", () => {
  it("convierte las citas conocidas en enlaces numerados y deja las desconocidas", () => {
    const text = linkCitations("Ver [demo-questions-04] y [inventada-01].", ["perfil-pe-03", "demo-questions-04"], (index) => `f-${index + 1}`);
    expect(text).toBe("Ver [2](#f-2) y [inventada-01].");
  });
});

describe("relevance", () => {
  it("es relativa al mejor fragmento y nunca un porcentaje", () => {
    expect(relevance(0.0328, 0.0328, 1)).toEqual({ level: 3, label: "Alta" });
    expect(relevance(0.02, 0.0328, 2)).toEqual({ level: 2, label: "Media" });
    expect(relevance(0.01, 0.0328, 3)).toEqual({ level: 1, label: "Baja" });
  });
});

describe("FuentesCitadas", () => {
  const chunks: RagChunk[] = [
    { rank: 1, score: 0.032787, chunk_id: "perfil-pe-ley29733-03", source: "perfil-pe-ley29733.md", section: "Plazos de respuesta (días hábiles)", sha256: "x", excerpt: TABLE },
  ];

  it("muestra título, archivo y relevancia, sin identificador ni puntaje", () => {
    render(<FuentesCitadas chunks={chunks} anchor={(index) => `f-${index + 1}`} />);
    const cards = screen.getByTestId("fuentes-rag");
    expect(cards).toHaveTextContent("Plazos de respuesta (días hábiles)");
    expect(cards).toHaveTextContent("perfil-pe-ley29733.md");
    expect(cards).toHaveTextContent("Relevancia alta");
    expect(cards).not.toHaveTextContent("[perfil-pe-ley29733-03]");
    expect(cards).not.toHaveTextContent("0.032787");
    expect(screen.getByRole("columnheader", { name: "Derecho" })).toBeInTheDocument();
  });

  it("una cita del texto abre su tarjeta", async () => {
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = () => undefined;
    render(<>
      <Markdown text="Según [1](#f-1)." />
      <FuentesCitadas chunks={chunks} anchor={(index) => `f-${index + 1}`} />
    </>);
    const card = document.getElementById("f-1") as HTMLDetailsElement;
    expect(card.open).toBe(false);
    await user.click(screen.getByRole("link", { name: "Fuente 1" }));
    expect(card.open).toBe(true);
  });
});

describe("relevanceOf", () => {
  it("usa el nivel de la API, que sale de la similitud con la pregunta", () => {
    // Puntajes de fusión casi iguales: por puntaje serían los dos «Alta», la API distingue.
    expect(relevanceOf({ relevance: "alta", score: 0.0328, rank: 1 }, 0.0328)).toEqual({ level: 3, label: "Alta" });
    expect(relevanceOf({ relevance: "media", score: 0.0323, rank: 2 }, 0.0328)).toEqual({ level: 2, label: "Media" });
    expect(relevanceOf({ relevance: "baja", score: 0.0323, rank: 3 }, 0.0328)).toEqual({ level: 1, label: "Baja" });
  });

  it("sin nivel de la API (expedientes anteriores) vuelve al cálculo por puntaje", () => {
    expect(relevanceOf({ score: 0.01, rank: 3 }, 0.0328)).toEqual({ level: 1, label: "Baja" });
    expect(relevanceOf({ relevance: null, score: 0.0328, rank: 1 }, 0.0328)).toEqual({ level: 3, label: "Alta" });
  });
});
