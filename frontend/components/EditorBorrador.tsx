"use client";

import { useEffect, useId, useState } from "react";

import { api } from "@/lib/api";

import { Markdown } from "./Markdown";
import { Notice } from "./Notice";

interface Props {
  value: string;
  onChange: (value: string) => void;
  readOnly?: boolean;
  /** Avisos de acción ejecutada; por defecto los calcula la API. */
  checkWarnings?: (text: string) => Promise<{ warnings: string[] }>;
  /** Al cambiar, abre la vista previa y lleva a la vista la carta al titular. */
  previewSignal?: number;
}

export function EditorBorrador({ value, onChange, readOnly = false, checkWarnings = api.draftWarnings, previewSignal = 0 }: Props) {
  const [tab, setTab] = useState<"editar" | "vista">("editar");
  // Avisos del último texto comprobado; solo se muestran si corresponden al texto actual.
  const [checked, setChecked] = useState<{ text: string; warnings: string[] }>({ text: "", warnings: [] });
  const warnings = checked.text === value ? checked.warnings : [];
  const id = useId();
  // Una carta nueva abre la vista previa (ajuste de estado durante el render, sin efecto).
  const [seenSignal, setSeenSignal] = useState(previewSignal);
  if (previewSignal !== seenSignal) {
    setSeenSignal(previewSignal);
    setTab("vista");
  }

  useEffect(() => {
    if (!previewSignal) return;
    // Tras el render de la vista previa, la carta queda a la vista.
    const frame = requestAnimationFrame(() =>
      document.getElementById(`${id}-vista`)?.querySelector(".letter-heading")?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(frame);
  }, [previewSignal, id]);

  useEffect(() => {
    if (!value.trim()) return;
    const timer = setTimeout(() => {
      checkWarnings(value)
        .then((result) => setChecked({ text: value, warnings: result.warnings }))
        .catch(() => setChecked({ text: value, warnings: [] }));
    }, 300);
    return () => clearTimeout(timer);
  }, [value, checkWarnings]);

  return (
    <div className="stack">
      <div className="tabs" role="tablist" aria-label="Borrador">
        <button role="tab" type="button" aria-selected={tab === "editar"} aria-controls={`${id}-editar`} onClick={() => setTab("editar")}>
          Editar Markdown
        </button>
        <button role="tab" type="button" aria-selected={tab === "vista"} aria-controls={`${id}-vista`} onClick={() => setTab("vista")}>
          Vista previa
        </button>
      </div>
      {tab === "editar" ? (
        <div id={`${id}-editar`} role="tabpanel">
          <label htmlFor={`${id}-texto`}>Borrador de respuesta (no se envía)</label>
          <textarea id={`${id}-texto`} className="mono" rows={18} value={value} readOnly={readOnly}
                    onChange={(event) => onChange(event.target.value)} />
        </div>
      ) : (
        <div id={`${id}-vista`} role="tabpanel">
          {value.trim() ? <Markdown text={value} /> : <p className="muted">El borrador está vacío.</p>}
        </div>
      )}
      {warnings.length > 0 && (
        <Notice kind="warn">
          <strong>El borrador afirma acciones como ejecutadas.</strong> El agente no ejecuta cambios ni envíos; reformula como propuesta:
          <ul data-testid="avisos-borrador">{warnings.map((item) => <li key={item}>{item}</li>)}</ul>
        </Notice>
      )}
    </div>
  );
}
