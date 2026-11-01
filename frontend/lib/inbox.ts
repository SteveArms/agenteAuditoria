// Agrupa lo que devuelve la API en las pestañas de la bandeja. Solo presenta: los estados los decide el motor.
import type { CaseRow, InboundRow, OutboxItem } from "./api";
import { daysBetween } from "./time";

export type TabId = "todos" | "triaje" | "identidad" | "decision" | "enviar" | "analisis" | "descartados" | "cerradas";

export const TABS: { id: TabId; label: string; empty: string }[] = [
  { id: "todos", label: "Todos", empty: "Todavía no hay correos ni expedientes. Revisa el buzón o registra una solicitud." },
  { id: "triaje", label: "Triaje", empty: "Ningún correo espera una revisión manual." },
  { id: "identidad", label: "Identidad", empty: "Ninguna solicitud espera la verificación de identidad." },
  { id: "decision", label: "Decisión", empty: "Ningún expediente espera una decisión." },
  { id: "enviar", label: "Por enviar", empty: "No hay correos listos para enviar." },
  { id: "analisis", label: "En cola", empty: "No hay correos esperando al agente." },
  { id: "descartados", label: "Descartados", empty: "No hay correos descartados." },
  { id: "cerradas", label: "Cerradas", empty: "Todavía no hay expedientes cerrados." },
];

/** Grupos de filtros según quién debe actuar; «persona» marca el trabajo pendiente. */
export const TAB_GROUPS: { id: string; label: string; tabs: TabId[]; attention: boolean }[] = [
  { id: "todo", label: "Vista", tabs: ["todos"], attention: false },
  { id: "persona", label: "Esperan a una persona", tabs: ["triaje", "identidad", "decision", "enviar"], attention: true },
  { id: "agente", label: "Del agente", tabs: ["analisis"], attention: false },
  { id: "archivo", label: "Archivo", tabs: ["descartados", "cerradas"], attention: false },
];

export const TAB_BY_ID = Object.fromEntries(TABS.map((tab) => [tab.id, tab])) as Record<TabId, (typeof TABS)[number]>;

const DECISION_STATES = new Set(["REVIEW", "APPROVAL_REQUIRED", "ON_HOLD"]);
export const DUE_SOON_DAYS = 3;

/** Una fila de «Todos»: un expediente o un correo que todavía no tiene expediente. */
export type AnyRow = { kind: "case"; row: CaseRow } | { kind: "mail"; row: InboundRow };

export interface Inbox {
  todos: AnyRow[];
  triaje: InboundRow[];
  identidad: CaseRow[];
  decision: CaseRow[];
  enviar: OutboxItem[];
  analisis: InboundRow[];
  descartados: InboundRow[];
  cerradas: CaseRow[];
}

/** Instante de la última actividad: recepción del correo o último cambio del expediente (ISO en UTC). */
const activity = (item: AnyRow) => (item.kind === "mail" ? item.row.received_at : item.row.updated_at);

export function groupInbox(cases: CaseRow[], inbound: InboundRow[], outbox: OutboxItem[]): Inbox {
  const loose = inbound.filter((item) => !item.case_id);
  const all: AnyRow[] = [...loose.map((row) => ({ kind: "mail" as const, row })), ...cases.map((row) => ({ kind: "case" as const, row }))];
  return {
    todos: all.sort((a, b) => activity(b).localeCompare(activity(a))),
    triaje: inbound.filter((item) => item.status === "triaje"),
    identidad: cases.filter((row) => row.open && row.status === "IDENTITY_PENDING"),
    decision: cases.filter((row) => row.open && DECISION_STATES.has(row.status)),
    enviar: outbox.filter((item) => item.status === "borrador"),
    analisis: inbound.filter((item) => item.status === "recibido" || item.status === "en_analisis"),
    descartados: inbound.filter((item) => item.status === "descartado"),
    cerradas: cases.filter((row) => !row.open),
  };
}

export function deadlineCounts(cases: CaseRow[], todayLocal: string): { overdue: number; dueSoon: number } {
  const open = cases.filter((row) => row.open).map((row) => daysBetween(todayLocal, row.deadline_at));
  return { overdue: open.filter((days) => days < 0).length,
           dueSoon: open.filter((days) => days >= 0 && days <= DUE_SOON_DAYS).length };
}
