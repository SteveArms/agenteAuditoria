"use client";

import { BarList, HeroMeter, SegmentedBar, Sparkline, StatTile, TrendChart, type Datum, type Part } from "@/components/Graficos";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, type CountItem } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { mailStateLabel, originLabel } from "@/lib/labels";

const number = new Intl.NumberFormat("es", { maximumFractionDigits: 1 });
const TASKS: Record<string, string> = { correo: "Lectura de correos", chat: "Asistente" };
// Orden fijo de la paleta categórica (validada): el color sigue a la categoría, nunca a su posición.
const ORIGIN_TONES: Record<string, string> = { EMAIL: "1", API: "2", MCP: "3" };
const MAIL_TONES: Record<string, string> = { registrado: "1", triaje: "2", descartado: "3", asociado: "4" };

const show = (value: number | null | undefined, suffix = "") => (value == null ? "—" : `${number.format(value)}${suffix}`);
const datum = (items: CountItem[], label: (key: string) => string = (key) => key): Datum[] =>
  items.map((item) => ({ label: label(item.key), count: item.count }));
const count = (items: CountItem[], key: string) => items.find((item) => item.key === key)?.count ?? 0;

export default function IndicatorsPage() {
  const { stateLabel, rightLabel } = useCatalog();
  const report = useApi(api.indicators);
  const data = report.data;

  if (report.error) return <Notice kind="error">{report.error}</Notice>;
  if (!data) return <Loading what="los indicadores" />;
  const { deadlines, hitl, identity, mail, outbox, llm } = data;
  const weekly = data.by_week.map((item) => item.count);
  const reviewed = mail.model_confirmed + mail.model_corrected;

  const deadlineParts: Part[] = [
    { label: "En plazo", count: deadlines.on_time, tone: "good" },
    { label: "Vencen en 3 días o menos", count: deadlines.due_soon, tone: "warning" },
    { label: "Vencidos", count: deadlines.overdue, tone: "critical" },
  ];
  const originParts: Part[] = data.by_origin.map((item) => ({ label: originLabel(item.key), count: item.count, tone: ORIGIN_TONES[item.key] ?? "3" }));
  const mailParts: Part[] = ["registrado", "triaje", "descartado", "asociado"]
    .map((key) => ({ label: mailStateLabel(key), count: count(mail.by_status, key), tone: MAIL_TONES[key] ?? "4" }));

  return (
    <div className="stack page indicators">
      <header className="page-header">
        <div>
          <h1>Indicadores</h1>
          <p className="lead">Lo que el motor y las personas ya decidieron, contado al {data.as_of}. Sin datos personales.</p>
        </div>
        <button type="button" onClick={report.reload}>Actualizar</button>
      </header>

      <section className="indicators-top" aria-labelledby="resumen">
        <h2 id="resumen" className="sr-only">Resumen</h2>
        <HeroMeter label="Resueltos dentro del plazo" value={deadlines.within_pct}
                   detail={`${deadlines.decided_within} de ${deadlines.decided} decididos · control ISO/IEC 27701 A.1.3.10`} />
        <dl className="stat-row">
          <StatTile label="Expedientes" value={number.format(data.cases_total)}
                    trend={<Sparkline data={weekly} label="Solicitudes por semana, últimas 8" />} hint="Tendencia de las últimas 8 semanas" />
          <StatTile label="Tiempo medio de resolución" value={show(deadlines.avg_resolution_days, " días")} hint="Días naturales desde la recepción" />
          <StatTile label="Identidad pendiente" value={identity.pending} hint={`Antigüedad media: ${show(identity.avg_age_days, " días")}`} />
          <StatTile label="Requieren aprobación" value={show(hitl.required_pct, " %")} hint={`${hitl.required} de ${hitl.verified} con identidad verificada`} />
        </dl>
      </section>

      <section className="stack" aria-labelledby="plazos">
        <h2 id="plazos">Plazos</h2>
        <div className="chart-grid">
          <SegmentedBar title="Expedientes abiertos según su plazo" subtitle={`${deadlines.open} abiertos · el color indica el estado y siempre va con su nombre`}
                        parts={deadlineParts} unit="Expedientes" />
          <dl className="stat-row compact">
            <StatTile label="Vencidos" value={deadlines.overdue} hint={`de ${deadlines.open} abiertos`} />
            <StatTile label="Vencen en 3 días o menos" value={deadlines.due_soon} />
            <StatTile label="Prórrogas (art. 71)" value={deadlines.extensions} />
            <StatTile label="Suspensiones (arts. 66 y 70)" value={deadlines.suspensions} />
          </dl>
        </div>
      </section>

      <section className="stack" aria-labelledby="volumen">
        <h2 id="volumen">Volumen</h2>
        <TrendChart title="Solicitudes recibidas por semana" subtitle="Últimas 8 semanas, también las que no tuvieron solicitudes"
                    data={datum(data.by_week)} unit="Solicitudes" />
        <div className="chart-grid">
          <SegmentedBar title="Canal de entrada" parts={originParts} unit="Expedientes" />
          <BarList title="Expedientes por estado" data={datum(data.by_status, stateLabel)} unit="Expedientes" />
          <BarList title="Derechos solicitados" subtitle="Una solicitud puede pedir varios" data={datum(data.by_right, rightLabel)} unit="Solicitudes" />
        </div>
      </section>

      <section className="stack" aria-labelledby="revision">
        <h2 id="revision">Revisión humana</h2>
        <div className="chart-grid two">
          <BarList title="Motivos de revisión más frecuentes" data={datum(hitl.top_reasons)} unit="Expedientes" />
          <BarList title="Decisiones humanas" data={datum(hitl.decisions, stateLabel)} unit="Decisiones" />
        </div>
      </section>

      <section className="stack" aria-labelledby="correo">
        <h2 id="correo">Correo y modelo local</h2>
        <dl className="stat-row">
          <StatTile label="Registrados por el agente" value={mail.auto_registered} hint="Modelo y palabras clave coincidieron" />
          <StatTile label="Registrados tras el triaje" value={mail.triage_registered}
                    hint={reviewed ? `La persona confirmó al modelo en ${mail.model_confirmed} de ${reviewed}` : "Sin triajes resueltos todavía"} />
          <StatTile label="Tiempo medio de análisis" value={show(mail.avg_analysis_s, " s")} hint={`${llm.calls} llamadas · ${llm.errors} con error`} />
          <StatTile label="Correos por enviar" value={outbox.drafts} hint={`${outbox.sent} enviados · ${outbox.discarded} descartados`} />
        </dl>
        <div className="chart-grid">
          <SegmentedBar title="Destino de los correos" parts={mailParts} unit="Correos" />
          <BarList title="Motivos de descarte" data={datum(mail.discard_reasons)} unit="Correos" />
          <BarList title="Llamadas al modelo por tarea" data={datum(llm.by_task, (key) => TASKS[key] ?? key)} unit="Llamadas" />
        </div>
      </section>
    </div>
  );
}
