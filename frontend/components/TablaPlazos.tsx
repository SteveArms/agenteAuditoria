"use client";

import type { Deadline } from "@/lib/api";
import { deadlineHint, formatInstant } from "@/lib/time";

import { useCatalog } from "./Providers";

function unit(item: Deadline): string {
  return item.day_type === "business" ? "días hábiles" : "días naturales";
}

/** «en 5 días», «vence hoy» o «vencido hace 2 días», según el día de quien mira (el plazo lo calcula el motor). */
export function Remaining({ deadline, todayLocal }: { deadline: string; todayLocal: string }) {
  const hint = deadlineHint(deadline, todayLocal);
  return <span className={`remaining ${hint.overdue ? "overdue" : ""}`} data-testid="dias-restantes">{hint.text}</span>;
}

interface Extension {
  days?: number;
  originalDeadline?: string;
  reason?: string;
  decidedBy?: string;
  decidedAt?: string;
  basis?: string;
}

function readExtension(item: Deadline): Extension | null {
  const raw = item.extension as Record<string, unknown> | null | undefined;
  if (!raw) return null;
  const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  const instant = text(raw.decided_at_utc);
  // Expedientes anteriores solo guardan el día (UTC), sin hora que convertir.
  const day = text(raw.decided_at);
  return {
    days: typeof raw.days === "number" ? raw.days : undefined,
    originalDeadline: text(raw.original_deadline_at),
    reason: text(raw.reason),
    decidedBy: text(raw.decided_by),
    decidedAt: instant ? formatInstant(instant) : day ? `${day} (UTC)` : undefined,
    basis: text(raw.basis),
  };
}

/** «Decidida por X el 25/10/2026 22:01 (UTC−5)»: el instante UTC se muestra en la zona del navegador. */
function decisionNote(extension: Extension): string | null {
  const { decidedBy, decidedAt } = extension;
  return decidedBy || decidedAt ? `Decidida${decidedBy ? ` por ${decidedBy}` : ""}${decidedAt ? ` el ${decidedAt}` : ""}` : null;
}

function Row({ label, children, testId }: { label: string; children: React.ReactNode; testId?: string }) {
  return (
    <>
      <dt>{label}</dt>
      <dd data-testid={testId}>{children}</dd>
    </>
  );
}

function DeadlineCard({ right, item, todayLocal }: { right: string; item: Deadline; todayLocal?: string }) {
  const { rightLabel } = useCatalog();
  const extension = item.extended ? readExtension(item) : null;
  const stricter = Boolean(item.legal_deadline_at && item.legal_deadline_at !== item.deadline_at && !item.extended)
    || (item.source ?? "").startsWith("politica interna");
  const note = extension ? decisionNote(extension) : null;
  const showLegal = Boolean(item.legal_deadline_at) && (stricter || item.extended);
  return (
    <li className={`deadline-card${item.extended ? " is-extended" : ""}`} data-testid={`plazo-${right}`}>
      <div className="deadline-card-head">
        <h3>{rightLabel(right)}</h3>
        <span className="row" style={{ gap: "0.4rem" }}>
          {stricter && <span className="badge neutral" data-testid="mas-estricto">Más estricto que la ley</span>}
          {item.extended && <span className="badge warn">Prorrogado</span>}
        </span>
      </div>
      <p className="deadline-card-date">
        <strong className="num">{item.deadline_at}</strong>
        {todayLocal && <Remaining deadline={item.deadline_at} todayLocal={todayLocal} />}
      </p>
      <dl className="deadline-rows">
        <Row label="Plazo">
          {item.days} {unit(item)}
          {extension?.days ? <> + {extension.days} de prórroga</> : null}
        </Row>
        {extension && (
          <Row label="Prórroga">
            {extension.originalDeadline && (
              <div>Vencía <s className="num">{extension.originalDeadline}</s> y pasó al <strong className="num">{item.deadline_at}</strong></div>
            )}
            {note && <div data-testid="nota-prorroga">{note}</div>}
            {extension.reason && <div className="muted">Motivo: {extension.reason}</div>}
            {extension.basis && <div className="muted" title={extension.basis}>Base: {extension.basis.split(";")[0]}</div>}
          </Row>
        )}
        {showLegal && (
          <Row label="Plazo legal" testId="plazo-legal">
            {item.legal_days} {unit(item)}, vence <span className="num">{item.legal_deadline_at}</span>
            {item.extended ? " (con la prórroga)" : ""}
          </Row>
        )}
        {item.suspended_days ? <Row label="Suspensión">{item.suspended_days} {unit(item)}</Row> : null}
        <Row label="Base legal">{item.legal_basis ?? "—"}</Row>
      </dl>
    </li>
  );
}

interface Props {
  deadlines: Record<string, Deadline>;
  nearest: string;
  /** Día de hoy (AAAA-MM-DD) para mostrar cuánto falta; solo en expedientes abiertos. */
  todayLocal?: string;
  /** false cuando la fecha más cercana ya se muestra destacada fuera de las fichas. */
  showNearest?: boolean;
}

/** Una ficha por derecho: fecha vigente, cuánto falta y, solo si existen, la prórroga y el plazo legal. */
export function TablaPlazos({ deadlines, nearest, showNearest = true, todayLocal }: Props) {
  return (
    <div className="stack">
      {showNearest && (
        <p className="deadline-highlight">Fecha límite más cercana <strong className="num" data-testid="plazo-cercano">{nearest}</strong></p>
      )}
      <ul className="deadline-cards" aria-label="Plazos por derecho">
        {Object.entries(deadlines).map(([right, item]) => (
          <DeadlineCard key={right} right={right} item={item} todayLocal={todayLocal} />
        ))}
      </ul>
    </div>
  );
}
