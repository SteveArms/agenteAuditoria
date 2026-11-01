"use client";

import type { ReactNode } from "react";

import { BarList, Columns, type Datum } from "@/components/Graficos";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, type CountItem } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { mailStateLabel, originLabel } from "@/lib/labels";

const number = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });
const TASKS: Record<string, string> = { correo: "Lectura de correos", chat: "Asistente" };

function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat">
      <dt>{label}</dt>
      <dd>{value}</dd>
      {hint && <p className="small muted stat-hint">{hint}</p>}
    </div>
  );
}

const show = (value: number | null | undefined, suffix = "") => (value == null ? "—" : `${number.format(value)}${suffix}`);
const datum = (items: CountItem[], label: (key: string) => string = (key) => key): Datum[] =>
  items.map((item) => ({ label: label(item.key), count: item.count }));

export default function IndicatorsPage() {
  const { stateLabel, rightLabel } = useCatalog();
  const report = useApi(api.indicators);
  const data = report.data;

  if (report.error) return <Notice kind="error">{report.error}</Notice>;
  if (!data) return <Loading what="los indicadores" />;
  const { deadlines, hitl, identity, mail, outbox, llm } = data;

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <h1>Indicadores</h1>
          <p className="lead">
            Lo que el motor y las personas ya decidieron, contado al {data.as_of}. Sin datos personales.
          </p>
        </div>
        <button type="button" onClick={report.reload}>Actualizar</button>
      </header>

      <section className="stack" aria-labelledby="plazos">
        <h2 id="plazos">Plazos (ISO/IEC 27701 A.1.3.10)</h2>
        <dl className="stat-row">
          <Stat label="Resueltos dentro del plazo" value={show(deadlines.within_pct, " %")}
                hint={`${deadlines.decided_within} de ${deadlines.decided} decididos`} />
          <Stat label="Tiempo medio de resolución" value={show(deadlines.avg_resolution_days, " días")} hint="Días naturales desde la recepción" />
          <Stat label="Abiertos vencidos" value={deadlines.overdue} hint={`${deadlines.open} abiertos en total`} />
          <Stat label="Vencen en 3 días o menos" value={deadlines.due_soon} hint={`${deadlines.on_time} con más margen`} />
        </dl>
        <dl className="stat-row">
          <Stat label="Expedientes" value={data.cases_total} />
          <Stat label="Identidad pendiente" value={identity.pending} hint={`Antigüedad media: ${show(identity.avg_age_days, " días")}`} />
          <Stat label="Prórrogas (art. 71)" value={deadlines.extensions} />
          <Stat label="Suspensiones (arts. 66 y 70)" value={deadlines.suspensions} />
        </dl>
      </section>

      <section className="stack" aria-labelledby="volumen">
        <h2 id="volumen">Volumen</h2>
        <Columns title="Solicitudes recibidas por semana" data={datum(data.by_week)} unit="Solicitudes" />
        <div className="chart-grid">
          <BarList title="Expedientes por estado" data={datum(data.by_status, stateLabel)} unit="Expedientes" />
          <BarList title="Derechos solicitados" data={datum(data.by_right, rightLabel)} unit="Solicitudes" />
          <BarList title="Canal de entrada" data={datum(data.by_origin, originLabel)} unit="Expedientes" />
        </div>
      </section>

      <section className="stack" aria-labelledby="revision">
        <h2 id="revision">Revisión humana</h2>
        <dl className="stat-row">
          <Stat label="Requieren aprobación" value={show(hitl.required_pct, " %")} hint={`${hitl.required} de ${hitl.verified} con identidad verificada`} />
        </dl>
        <div className="chart-grid">
          <BarList title="Motivos de revisión más frecuentes" data={datum(hitl.top_reasons)} unit="Expedientes" />
          <BarList title="Decisiones humanas" data={datum(hitl.decisions, stateLabel)} unit="Decisiones" />
        </div>
      </section>

      <section className="stack" aria-labelledby="correo">
        <h2 id="correo">Correo</h2>
        <dl className="stat-row">
          <Stat label="Registrados por el agente" value={mail.auto_registered} hint="Modelo y palabras clave coincidieron" />
          <Stat label="Registrados tras el triaje" value={mail.triage_registered}
                hint={`La persona corrigió al modelo en ${mail.model_corrected} y lo confirmó en ${mail.model_confirmed}`} />
          <Stat label="Tiempo medio de análisis" value={show(mail.avg_analysis_s, " s")} hint="Por correo, con el modelo local" />
          <Stat label="Correos por enviar" value={outbox.drafts} hint={`${outbox.sent} enviados · ${outbox.discarded} descartados`} />
        </dl>
        <div className="chart-grid">
          <BarList title="Correos por estado" data={datum(mail.by_status, mailStateLabel)} unit="Correos" />
          <BarList title="Motivos de descarte" data={datum(mail.discard_reasons)} unit="Correos" />
        </div>
      </section>

      <section className="stack" aria-labelledby="modelos">
        <h2 id="modelos">Modelos de lenguaje</h2>
        <dl className="stat-row">
          <Stat label="Llamadas" value={llm.calls} hint={`${llm.errors} con error`} />
          <Stat label="Latencia media" value={show(llm.avg_latency_s, " s")} />
        </dl>
        <BarList title="Llamadas por tarea" data={datum(llm.by_task, (key) => TASKS[key] ?? key)} unit="Llamadas" />
      </section>
    </div>
  );
}
