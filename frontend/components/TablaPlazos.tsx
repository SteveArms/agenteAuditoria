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
  maxDays?: number;
  originalDeadline?: string;
  legalCeiling?: string;
  decision?: string;
}

function readExtension(item: Deadline): Extension | null {
  const raw = item.extension as Record<string, unknown> | null | undefined;
  if (!raw) return null;
  const text = (value: unknown) => (typeof value === "string" && value ? value : undefined);
  const number = (value: unknown) => (typeof value === "number" ? value : undefined);
  const by = text(raw.decided_by);
  const instant = text(raw.decided_at_utc);
  // Expedientes anteriores solo guardan el día (UTC), sin hora que convertir.
  const when = instant ? formatInstant(instant) : text(raw.decided_at) ? `${text(raw.decided_at)} (UTC)` : undefined;
  return {
    days: number(raw.days), maxDays: number(raw.max_days), originalDeadline: text(raw.original_deadline_at),
    legalCeiling: text(raw.legal_ceiling_at),
    decision: by || when ? `Decidida${by ? ` por ${by}` : ""}${when ? ` el ${when}` : ""}` : undefined,
  };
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
  const stricter = (item.source ?? "").startsWith("política interna");
  // Con prórroga lo que importa es que el nuevo plazo cabe en el tope legal; sin ella, el plazo legal solo si es otro.
  // Si la API no lo envía (versión anterior) no se muestra: el plazo legal movido con la regla vieja no es el tope.
  const ceiling = extension?.legalCeiling;
  const showLegal = !extension && Boolean(item.legal_deadline_at) && item.legal_deadline_at !== item.deadline_at;
  return (
    <li className={`deadline-card${item.extended ? " is-extended" : ""}`} data-testid={`plazo-${right}`}>
      <div className="deadline-card-head">
        <h3>{rightLabel(right)}</h3>
        <span className="row" style={{ gap: "0.4rem" }}>
          {stricter && !item.extended && <span className="badge neutral" data-testid="mas-estricto">Más estricto que la ley</span>}
          {item.extended && <span className="badge warn">Prorrogado</span>}
        </span>
      </div>
      <p className="deadline-card-date">
        <strong className="num">{item.deadline_at}</strong>
        {todayLocal && <Remaining deadline={item.deadline_at} todayLocal={todayLocal} />}
      </p>
      <dl className="deadline-rows">
        {extension ? (
          <>
            <Row label="Prórroga" testId="prorroga-resumen">
              +{extension.days} {unit(item)}{extension.maxDays ? <span className="muted"> (máximo {extension.maxDays})</span> : null}
              {extension.originalDeadline && <span className="muted"> · vencía <s className="num">{extension.originalDeadline}</s></span>}
            </Row>
            {ceiling && <Row label="Tope legal" testId="plazo-legal">{ceiling} <span className="muted">(art. 71: plazo legal + plazo igual)</span></Row>}
            {extension.decision && <Row label="Decisión"><span data-testid="nota-prorroga">{extension.decision}</span></Row>}
          </>
        ) : (
          <>
            <Row label="Plazo">{item.days} {unit(item)}</Row>
            {showLegal && <Row label="Plazo legal" testId="plazo-legal">{item.legal_days} {unit(item)}, vence <span className="num">{item.legal_deadline_at}</span></Row>}
          </>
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
