"use client";

import { useState, type KeyboardEvent } from "react";

interface Props {
  id: string;
  label: string;
  description: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  /** Identificadores técnicos (campos, sistemas) en tipografía monoespaciada. */
  mono?: boolean;
}

/** Lista de textos como etiquetas: se añaden con Intro o «Añadir» y se quitan una a una. */
export function ListaEditable({ id, label, description, items, onChange, placeholder, mono = false }: Props) {
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState<string>();

  function add() {
    const value = draft.trim();
    if (!value) return;
    if (items.includes(value)) {
      setHint(`«${value}» ya está en la lista.`);
      return;
    }
    onChange([...items, value]);
    setDraft("");
    setHint(undefined);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    add();
  }

  return (
    <div className="field tag-field">
      <label htmlFor={id}>{label}</label>
      <p className="field-hint" id={`${id}-ayuda`}>{description}</p>
      {items.length > 0 ? (
        <ul className="chips" aria-label={`${label}: lista actual`}>
          {items.map((item) => (
            <li key={item} className={mono ? "chip mono" : "chip"}>
              <span>{item}</span>
              <button type="button" aria-label={`Quitar ${item}`} onClick={() => onChange(items.filter((value) => value !== item))}>
                <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                  <path d="m4 4 8 8M12 4l-8 8" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="chips-empty">Sin elementos.</p>}
      <div className="tag-input">
        <input id={id} value={draft} placeholder={placeholder} aria-describedby={`${id}-ayuda${hint ? ` ${id}-aviso` : ""}`}
               onChange={(event) => { setDraft(event.target.value); setHint(undefined); }} onKeyDown={onKeyDown} />
        <button type="button" onClick={add} disabled={!draft.trim()}>Añadir</button>
      </div>
      {hint && <p className="field-error" id={`${id}-aviso`} role="status">{hint}</p>}
    </div>
  );
}
