"use client";

import { useId } from "react";

import type { Catalog } from "@/lib/api";

export type Policy = Record<string, unknown>;

interface Props {
  policy: Policy;
  profiles: Catalog["profiles"];
  rightLabel: (id: string) => string;
  onChange: (policy: Policy) => void;
}

const lines = (value: string): string[] => value.split("\n").map((item) => item.trim()).filter(Boolean);
const commas = (value: string): string[] => value.split(",").map((item) => item.trim()).filter(Boolean);
const record = (value: unknown): Record<string, unknown> => (value && typeof value === "object" ? (value as Record<string, unknown>) : {});
const list = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []);
const text = (value: unknown): string => (typeof value === "string" ? value : "");

/**
 * Edita los campos de la política de la organización. No decide nada: muestra el plazo legal de cada derecho
 * (lo trae el catálogo) y avisa si el plazo interno lo supera; quien rechaza es la API al guardar.
 */
export function FormularioPolitica({ policy, profiles, rightLabel, onChange }: Props) {
  const id = useId();
  const profile = profiles.find((item) => item.id === policy.legal_profile);
  const rights = profile?.supported_rights ?? [];
  const unit = profile?.day_type === "business" ? "días hábiles" : "días naturales";
  const internal = record(policy.internal_response_days_by_right);
  const approvers = record(policy.approvers);
  const set = (change: Policy) => onChange({ ...policy, ...change });

  function setDays(right: string, value: string) {
    const next = { ...internal };
    if (value === "") delete next[right];
    else next[right] = Number(value);
    set({ internal_response_days_by_right: next });
  }

  function setApprover(key: string, value: string) {
    const next = { ...approvers };
    if (value.trim() === "") delete next[key];
    else next[key] = value;
    set({ approvers: next });
  }

  return (
    <div className="stack" data-testid="formulario-politica">
      <fieldset className="stack">
        <legend>Datos de la política</legend>
        <div className="field"><label htmlFor={`${id}-nombre`}>Organización</label>
          <input id={`${id}-nombre`} value={text(policy.name)} onChange={(e) => set({ name: e.target.value })} /></div>
        <div className="split">
          <div className="field"><label htmlFor={`${id}-version`}>Versión</label>
            <input id={`${id}-version`} value={text(policy.version)} onChange={(e) => set({ version: e.target.value })} />
            <span className="small muted">Súbela si cambias plazos o aprobadores: los expedientes ya creados conservan la anterior.</span></div>
          <div className="field"><label htmlFor={`${id}-vigencia`}>Vigente desde</label>
            <input id={`${id}-vigencia`} type="date" value={text(policy.effective_date)} onChange={(e) => set({ effective_date: e.target.value })} /></div>
        </div>
        <div className="field"><label htmlFor={`${id}-perfil`}>Perfil legal al que aplica</label>
          <select id={`${id}-perfil`} value={text(policy.legal_profile)} onChange={(e) => set({ legal_profile: e.target.value })}>
            {profiles.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
          <span className="small muted">La política solo se aplica a los expedientes de este perfil.</span></div>
      </fieldset>

      <fieldset className="stack">
        <legend>Plazos internos por derecho ({unit})</legend>
        <p className="small muted">Pueden ser más estrictos que la ley, nunca más largos. Vacío = se usa el plazo legal.</p>
        {rights.map((right) => {
          const legal = profile?.legal_days[right];
          const value = typeof internal[right] === "number" ? String(internal[right]) : "";
          const over = value !== "" && legal != null && Number(value) > legal;
          return (
            <div className="field" key={right}>
              <label htmlFor={`${id}-plazo-${right}`}>{rightLabel(right)}</label>
              <input id={`${id}-plazo-${right}`} type="number" min={1} max={legal ?? undefined} inputMode="numeric" value={value}
                     onChange={(e) => setDays(right, e.target.value)} aria-invalid={over || undefined} />
              <span className={`small ${over ? "overdue" : "muted"}`} data-testid={`legal-${right}`}>
                Plazo legal: {legal ?? "—"} {unit}{over ? ". El plazo interno lo supera: la API no lo aceptará." : ""}
              </span>
            </div>
          );
        })}
      </fieldset>

      <fieldset className="stack">
        <legend>Quién aprueba</legend>
        <div className="field"><label htmlFor={`${id}-aprobador`}>Aprobador por defecto</label>
          <input id={`${id}-aprobador`} value={text(approvers.default)} onChange={(e) => setApprover("default", e.target.value)} />
          <span className="small muted">Es obligatorio si indicas aprobadores.</span></div>
        {rights.filter((right) => ["rectification", "erasure", "objection"].includes(right)).map((right) => (
          <div className="field" key={right}>
            <label htmlFor={`${id}-aprobador-${right}`}>Aprobador para {rightLabel(right).toLowerCase()}</label>
            <input id={`${id}-aprobador-${right}`} value={text(approvers[right])} placeholder="Vacío = el aprobador por defecto"
                   onChange={(e) => setApprover(right, e.target.value)} />
          </div>
        ))}
      </fieldset>

      <fieldset className="stack">
        <legend>Datos y sistemas</legend>
        <div className="field"><label htmlFor={`${id}-confidenciales`}>Campos siempre confidenciales (separados por coma)</label>
          <input id={`${id}-confidenciales`} value={list(policy.always_confidential_fields).join(", ")}
                 onChange={(e) => set({ always_confidential_fields: commas(e.target.value) })} /></div>
        <div className="field"><label htmlFor={`${id}-sistemas`}>Sistemas a consultar (separados por coma)</label>
          <input id={`${id}-sistemas`} value={list(policy.systems_to_query).join(", ")}
                 onChange={(e) => set({ systems_to_query: commas(e.target.value) })} /></div>
        <div className="field"><label htmlFor={`${id}-canales`}>Canales de recepción (uno por línea)</label>
          <textarea id={`${id}-canales`} rows={3} value={list(policy.channels).join("\n")}
                    onChange={(e) => set({ channels: lines(e.target.value) })} /></div>
        <div className="field"><label htmlFor={`${id}-identidad`}>Métodos de verificación de identidad (uno por línea)</label>
          <textarea id={`${id}-identidad`} rows={3} value={list(policy.identity_methods).join("\n")}
                    onChange={(e) => set({ identity_methods: lines(e.target.value) })} /></div>
      </fieldset>
    </div>
  );
}
