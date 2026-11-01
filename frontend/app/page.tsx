"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { EstadoCaso } from "@/components/EstadoCaso";
import { EstadoCorreo } from "@/components/EstadoCorreo";
import { Icon } from "@/components/Icon";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog, useSettings } from "@/components/Providers";
import { api, errorMessage, type CaseRow, type InboundRow, type OutboxItem } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { deadlineCounts, DUE_SOON_DAYS, groupInbox, TAB_BY_ID, TAB_GROUPS, type AnyRow, type TabId } from "@/lib/inbox";
import { originLabel, outboxKindLabel } from "@/lib/labels";
import { today as localToday } from "@/lib/requests";
import { deadlineHint, formatInstant } from "@/lib/time";

const REFRESH_MS = 10_000;
const SYNC_BATCH = 10;
const DEMO_COUNTS = [25, 50] as const;

const total = (counts: Record<string, number>) => Object.values(counts).reduce((sum, value) => sum + value, 0);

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
            <td><EstadoCorreo status={row.status} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Descartes por contenido que una persona puede pasar a triaje en lote; los de remitentes ajenos no tienen cuerpo. */
function DiscardedTable({ rows, onReopened }: { rows: InboundRow[]; onReopened: (message: string) => void }) {
  const id = useId();
  const { reviewer: storedReviewer, setReviewer: storeReviewer } = useSettings();
  const [reviewer, setReviewer] = useState(storedReviewer);
  const [selected, setSelected] = useState<number[]>([]);
  const [error, setError] = useState<string>();
  const reopenable = rows.filter((row) => !row.reason?.includes("lista blanca"));

  async function reopen() {
    if (!reviewer.trim() || selected.length === 0) {
      setError("Indica quién revisa y marca al menos un correo.");
      return;
    }
    setError(undefined);
    try {
      storeReviewer(reviewer.trim());
      const result = await api.reopenInbound(selected, reviewer.trim());
      setSelected([]);
      onReopened(`${result.length} ${result.length === 1 ? "correo pasó" : "correos pasaron"} a triaje.`);
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <div className="stack">
      <div className="row discard-actions">
        <div className="field inline-field">
          <label htmlFor={`${id}-revisor`}>Persona que revisa</label>
          <input id={`${id}-revisor`} value={reviewer} onChange={(event) => setReviewer(event.target.value)} maxLength={200} autoComplete="name" />
        </div>
        <button type="button" onClick={() => void reopen()}>Pasar a triaje ({selected.length})</button>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="table-wrap" role="region" aria-label="Descartados" tabIndex={0} data-testid="bandeja-solicitudes">
        <table>
          <thead>
            <tr><th scope="col"><span className="sr-only">Seleccionar</span></th><th scope="col">Recibido</th><th scope="col">Asunto</th><th scope="col">Motivo</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const allowed = reopenable.includes(row);
              return (
                <tr key={row.id}>
                  <td>
                    <input type="checkbox" aria-label={`Seleccionar «${row.subject || "Sin asunto"}»`} disabled={!allowed}
                           checked={selected.includes(row.id)}
                           onChange={(event) => setSelected(event.target.checked ? [...selected, row.id] : selected.filter((item) => item !== row.id))} />
                  </td>
                  <td className="cell-secondary num">{formatInstant(row.received_at)}</td>
                  <td className="cell-strong"><Link href={`/correos/${row.id}`}>{row.subject || "Sin asunto"}</Link><div className="small muted">{row.sender}</div></td>
                  <td className="cell-secondary">{row.reason}{!allowed && <div className="small">Sin cuerpo guardado: no se puede reabrir.</div>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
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

function AllTable({ rows, todayLocal }: { rows: AnyRow[]; todayLocal: string }) {
  const { rightLabel } = useCatalog();
  return (
    <table>
      <thead>
        <tr><th scope="col">Tipo</th><th scope="col">Referencia</th><th scope="col">Estado</th><th scope="col">Detalle</th><th scope="col">Fecha</th></tr>
      </thead>
      <tbody>
        {rows.map((item) => item.kind === "case" ? (
          <tr key={item.row.case_id}>
            <td className="cell-secondary">Expediente · {originLabel(item.row.origin ?? "API")}</td>
            <td className="cell-id"><Link href={`/casos/${item.row.case_id}`}><code>{item.row.case_id}</code></Link></td>
            <td><EstadoCaso status={item.row.status} /></td>
            <td className="cell-strong">{item.row.request_types.map(rightLabel).join(", ")}</td>
            <td className="cell-strong num">
              vence {item.row.deadline_at}
              {item.row.open && <div className="small muted">{deadlineHint(item.row.deadline_at, todayLocal).text}</div>}
            </td>
          </tr>
        ) : (
          <tr key={`correo-${item.row.id}`}>
            <td className="cell-secondary">Correo</td>
            <td className="cell-strong"><Link href={`/correos/${item.row.id}`}>{item.row.subject || "Sin asunto"}</Link></td>
            <td><EstadoCorreo status={item.row.status} /></td>
            <td className="cell-secondary">{item.row.sender}{item.row.reason && <div className="small muted">{item.row.reason}</div>}</td>
            <td className="cell-secondary num">{formatInstant(item.row.received_at)}</td>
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
  const health = useApi(api.health);
  const stopRequested = useRef(false);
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

  function reloadAll() {
    reloadCases(); reloadInbound(); reloadOutbox();
  }

  /** Revisa el buzón y analiza la cola por lotes hasta vaciarla o hasta que la persona lo detenga. */
  async function sync() {
    setSyncing(true);
    setSyncError(undefined);
    stopRequested.current = false;
    setStatus("El agente está revisando el buzón y analizando la cola con el modelo local…");
    let fetched = 0;
    let processed = 0;
    try {
      for (;;) {
        const result = await api.syncMail(SYNC_BATCH);
        const batch = total(result.processed);
        fetched += total(result.fetched);
        processed += batch;
        setStatus(`Buzón revisado: ${fetched} nuevos, ${processed} analizados, ${result.pending} en cola.`);
        reloadAll();
        if (result.pending === 0 || batch === 0 || stopRequested.current) break;
      }
    } catch (reason) {
      setSyncError(errorMessage(reason));
    } finally {
      setSyncing(false);
    }
  }

  async function loadDemo(count: number) {
    setSyncError(undefined);
    try {
      await api.loadDemoMail(count);
      setSelected("todos");
      reloadAll();
      await sync();
    } catch (reason) {
      setSyncError(errorMessage(reason));
    }
  }

  const error = cases.error ?? inbound.error ?? outbox.error;
  const ready = cases.data && inbound.data && outbox.data;
  const inbox = ready ? groupInbox(cases.data ?? [], inbound.data ?? [], outbox.data ?? []) : undefined;
  const tab = selected ?? "todos";
  const development = health.data?.environment === "development";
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
        <div className="stack header-actions">
          <div className="row">
            <Link href="/solicitudes/nueva">Registrar solicitud recibida por otro canal</Link>
            {development && DEMO_COUNTS.map((count) => (
              <button key={count} type="button" onClick={() => void loadDemo(count)} disabled={syncing}>
                Cargar {count} correos de demostración
              </button>
            ))}
            {syncing
              ? <button type="button" onClick={() => { stopRequested.current = true; }}>Detener</button>
              : <button type="button" className="primary" onClick={() => void sync()}><Icon name="archive" /> Revisar buzón</button>}
          </div>
          <div className="row header-status">
            <p className="small muted" role="status">{status}</p>
            <label className="inline small live-toggle">
              <input type="checkbox" checked={live} onChange={(event) => setLive(event.target.checked)} />
              Actualizar cada 10 s
            </label>
          </div>
        </div>
      </header>

      <dl className="stat-row" aria-label="Resumen de plazos y cola">
        <div className="stat"><dt>Vencidos</dt><dd className={counts.overdue ? "overdue" : undefined}>{counts.overdue}</dd></div>
        <div className="stat"><dt>Vencen en {DUE_SOON_DAYS} días o menos</dt><dd>{counts.dueSoon}</dd></div>
        <div className="stat"><dt>Correos en cola</dt><dd>{inbox?.analisis.length ?? "—"}</dd></div>
        <div className="stat"><dt>Esperan a una persona</dt>
          <dd>{inbox ? inbox.triaje.length + inbox.identidad.length + inbox.decision.length + inbox.enviar.length : "—"}</dd></div>
      </dl>

      {syncError && <Notice kind="error">{syncError}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}

      <section className="stack" aria-labelledby={`${id}-bandeja`}>
        <h2 id={`${id}-bandeja`} className="sr-only">Pendientes</h2>
        <div className="toolbar inbox-filters">
          <div className="filter-groups">
            {TAB_GROUPS.map((group) => (
              <div key={group.id} className="filter-group" role="group" aria-labelledby={`${id}-grupo-${group.id}`}>
                <span id={`${id}-grupo-${group.id}`} className="filter-group-label">{group.label}</span>
                <div className="segmented">
                  {group.tabs.map((tabId) => {
                    const amount = inbox ? inbox[tabId].length : undefined;
                    const pending = group.attention && Boolean(amount);
                    return (
                      <button key={tabId} type="button" aria-pressed={tabId === tab} onClick={() => setSelected(tabId)}
                              data-testid={`pestana-${tabId}`} className={pending ? "pending" : undefined}>
                        {TAB_BY_ID[tabId].label} <span className="count">{amount ?? "…"}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
        {!ready && !error && <Loading what="la bandeja" />}
        {inbox && inbox[tab].length === 0 && (
          <div className="empty-state"><p className="empty-title">{current.empty}</p>
            {tab === "triaje" && <p className="small muted">Los correos dudosos llegan aquí para que una persona confirme los derechos.</p>}
          </div>
        )}
        {inbox && tab === "descartados" && inbox.descartados.length > 0 && (
          <DiscardedTable rows={inbox.descartados} onReopened={(message) => { setStatus(message); reloadAll(); }} />
        )}
        {inbox && tab !== "descartados" && inbox[tab].length > 0 && (
          <div className="table-wrap" role="region" aria-label={current.label} tabIndex={0} data-testid="bandeja-solicitudes">
            {tab === "todos" && <AllTable rows={inbox.todos} todayLocal={todayLocal} />}
            {(tab === "triaje" || tab === "analisis") && <InboundTable rows={inbox[tab]} />}
            {(tab === "identidad" || tab === "decision" || tab === "cerradas") && <CaseTable rows={inbox[tab]} todayLocal={todayLocal} />}
            {tab === "enviar" && <OutboxTable rows={inbox.enviar} />}
          </div>
        )}
      </section>
    </div>
  );
}
