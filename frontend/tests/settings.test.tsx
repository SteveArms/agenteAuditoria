import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Providers, useSettings } from "@/components/Providers";

vi.mock("@/lib/hooks", () => ({ useApi: () => ({ data: undefined, error: undefined }) }));

function Probe() {
  const { mode, model } = useSettings();
  return <p>{mode}|{model}</p>;
}

function renderWith(stored: object) {
  window.localStorage.setItem("dsar-ajustes", JSON.stringify(stored));
  render(<Providers><Probe /></Providers>);
}

describe("Ajustes del asistente", () => {
  beforeEach(() => window.localStorage.clear());

  it("con Ollama envía el modelo local elegido", () => {
    renderWith({ mode: "ollama", model: "qwen2.5:3b" });
    expect(screen.getByText("ollama|qwen2.5:3b")).toBeInTheDocument();
  });

  it("con Gemini o Claude Code no arrastra el modelo de Ollama", () => {
    renderWith({ mode: "gemini", model: "qwen2.5:3b" });
    expect(screen.getByText("gemini|")).toBeInTheDocument();
  });
});
