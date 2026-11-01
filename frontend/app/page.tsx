"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";

import { EstadoCaso } from "@/components/EstadoCaso";
import { Icon } from "@/components/Icon";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, errorMessage, type CaseRow, type InboundRow, type OutboxItem } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { deadlineCounts, DUE_SOON_DAYS, firstTab, groupInbox, TAB_BY_ID, TABS, type TabId } from "@/lib/inbox";
import { mailStateLabel, originLabel, outboxKindLabel } from "@/lib/labels";
import { today as localToday } from "@/lib/requests";
import { deadlineHint, formatInstant } from "@/lib/time";

const REFRESH_MS = 10_000;

function CaseTable({ rows, todayLocal }: { rows: CaseRow[]; todayLocal: string }) {
  const { rightLabel } = useCatalog();
  return (
    <table>
      <thead>
        <tr><th scope="col">Caso</th><th scope="col">Estado</th><th scope="col">Derechos</th><th scope="col">Canal</th><th scope="col">Vence</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const hint = deadlineHint(row.deadline_at, todayLocal);
          return (
            <tr key={row.case_id}>
              <td className="cell-id"><Link href={`/casos/${row.case_id}`}><code>{row.case_id}</code></Link></td>
              <td><EstadoCaso status={row.status} /></td>
              <td className="cell-strong">{row.request_types.map(rightLabel).join(", ")}</td>
              <td className="cell-secondary">{originLabel(row.origin ?? "API")}</td>
              <td className="cell-strong num">
                {row.deadline_at}
                {row.open && <div className={`small ${hint.overdue ? "overdue" : "muted"}`}>{hint.text}</div>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function InboundTable({ rows }: { rows: InboundRow[] }) {
  return (
    <table>
      <thead>
        <tr><th scope="col">Recibido</th><th scope="col">Remitente</th><th scope="col">Asunto</th><th scope="col">Estado</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="cell-secondary num">{formatInstant(row.received_at)}</td>
            <td className="cell-secondary">{row.sender}</td>
            <td className="cell-strong">
              <Link href={`/correos/${row.id}`}>{row.subject || "Sin asunto"}</Link>
              {row.reason && <div className="small muted">{row.reason}</div>}
            </td>
            <td><span className="badge neutral">{mailStateLabel(row.status)}</span></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OutboxTable({ rows }: { rows: OutboxItem[] }) {
  return (
    <table>
      <thead>
        <tr><th scope="col">Caso</th><th scope="col">Correo</th><th scope="col">Para</th><th scope="col">Preparado</th></tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <td className="cell-id"><Link href={`/casos/${row.case_id}`}><code>{row.case_id}</code></Link></td>
            <td className="cell-strong"><Link href={`/salida/${row.id}`}>{outboxKindLabel(row.kind)}</Link></td>
            <td className="cell-secondary">{row.to_address}</td>
            <td className="cell-secondary num">{formatInstant(row.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function InboxPage() {
  const id = useId();
  const cases = useApi(() => api.listCases());
  const inbound = useApi(() => api.listInbound());
  const outbox = useApi(() => api.listOutbox("borrador"));
  const [selected, setSelected] = useState<TabId>();
  const [live, setLive] = useState(true);
  const [status, setStatus] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string>();
  const todayLocal = localToday();
  const { reload: reloadCases } = cases;
  const { reload: reloadInbound } = inbound;
  const { reload: reloadOutbox } = outbox;

  useEffect(() => {
    if (!live) return;
    const timer = window.setInterval(() => { reloadCases(); reloadInbound(); reloadOutbox(); }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [live, reloadCases, reloadInbound, reloadOutbox]);

  async function sync() {
    setSyncing(true);
    setSyncError(undefined);
    try {
      const result = await api.syncMail();
      const fetched = Object.values(result.fetched).reduce((total, value) => total + value, 0);
      const processed = Object.values(result.processed).reduce((total, value) => total + value, 0);
      setStatus(`Buzón revisado: ${fetched} nuevos, ${processed} analizados, ${result.pending} en cola.`);
      reloadCases(); reloadInbound(); reloadOutbox();
    } catch (reason) {
      setSyncError(errorMessage(reason));
    } finally {
      setSyncing(false);
    }
  }

  const error = cases.error ?? inbound.error ?? outbox.error;
  const ready = cases.data && inbound.data && outbox.data;
  const inbox = ready ? groupInbox(cases.data ?? [], inbound.data ?? [], outbox.data ?? []) : undefined;
  const tab = selected ?? (inbox ? firstTab(inbox) : "triaje");
  const counts = deadlineCounts(cases.data ?? [], todayLocal);
  const current = TAB_BY_ID[tab];

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <h1>Bandeja de solicitudes</h1>
          <p className="lead">
            El agente lee el buzón, registra las solicitudes y prepara los borradores. Aquí queda lo que necesita a una persona.
          </p>
        </div>
        <div className="row">
          <Link href="/solicitudes/nueva">Registrar solicitud recibida por otro canal</Link>
          <button type="button" className="primary" onClick={() => void sync()} disabled={syncing}>
            <Icon name="archive" /> {syncing ? "Revisando…" : "Revisar buzón"}
          </button>
        </div>
      </header>

      <dl className="stat-row" aria-label="Resumen de plazos y cola">
        <div className="stat"><dt>Vencidos</dt><dd className={counts.overdue ? "overdue" : undefined}>{counts.overdue}</dd></div>
        <div className="stat"><dt>Vencen en {DUE_SOON_DAYS} días o menos</dt><dd>{counts.dueSoon}</dd></div>
        <div className="stat"><dt>Correos en análisis</dt><dd>{inbox?.analisis.length ?? "—"}</dd></div>
        <div className="stat"><dt>Esperan a una persona</dt>
          <dd>{inbox ? inbox.triaje.length + inbox.identidad.length + inbox.decision.length + inbox.enviar.length : "—"}</dd></div>
      </dl>

      <p className="small" role="status">{status}</p>
      {syncError && <Notice kind="error">{syncError}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}

      <section className="stack" aria-labelledby={`${id}-bandeja`}>
        <h2 id={`${id}-bandeja`} className="sr-only">Pendientes</h2>
        <div className="toolbar">
          <div className="row" role="group" aria-label="Mostrar">
            {TABS.map((item) => (
              <button key={item.id} type="button" aria-pressed={item.id === tab} onClick={() => setSelected(item.id)}
                      data-testid={`pestana-${item.id}`}>
                {item.label} <span className="count">{inbox ? inbox[item.id].length : "…"}</span>
              </button>
            ))}
          </div>
          <label className="inline small">
            <input type="checkbox" checked={live} onChange={(event) => setLive(event.target.checked)} />
            Actualizar cada 10 segundos
          </label>
        </div>
        {!ready && !error && <Loading what="la bandeja" />}
        {inbox && inbox[tab].length === 0 && (
          <div className="empty-state"><p className="empty-title">{current.empty}</p>
            {tab === "triaje" && <p className="small muted">Los correos dudosos llegan aquí para que una persona confirme los derechos.</p>}
          </div>
        )}
        {inbox && inbox[tab].length > 0 && (
          <div className="table-wrap" role="region" aria-label={current.label} tabIndex={0} data-testid="bandeja-solicitudes">
            {(tab === "triaje" || tab === "analisis") && <InboundTable rows={inbox[tab]} />}
            {(tab === "identidad" || tab === "decision" || tab === "cerradas") && <CaseTable rows={inbox[tab]} todayLocal={todayLocal} />}
            {tab === "enviar" && <OutboxTable rows={inbox.enviar} />}
          </div>
        )}
      </section>
    </div>
  );
}
