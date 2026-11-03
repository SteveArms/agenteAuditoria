"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { AccionPropuesta } from "@/components/AccionPropuesta";
import { CorreosDelCaso } from "@/components/CorreosDelCaso";
import { EstadoCaso } from "@/components/EstadoCaso";
import { FuentesRag } from "@/components/FuentesRag";
import { Icon } from "@/components/Icon";
import { LineaDeTiempo } from "@/components/LineaDeTiempo";
import { MotivosHitl } from "@/components/MotivosHitl";
import { ReanudarTramite } from "@/components/ReanudarTramite";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { Remaining, TablaPlazos } from "@/components/TablaPlazos";
import { TablaRegistros } from "@/components/TablaRegistros";
import { VerificarIdentidad } from "@/components/VerificarIdentidad";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { identityLabel, originLabel, originOf } from "@/lib/labels";
import { today as localToday } from "@/lib/requests";
import { formatInstant } from "@/lib/time";

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const { rightLabel, profileLabel, stateLabel } = useCatalog();
  const caseData = useApi(() => api.getCase(id), [id]);
  const controls = useApi(() => api.controls(id), [id]);
  const pkg = caseData.data;

  if (caseData.error) return <Notice kind="error">{caseData.error}</Notice>;
  if (!pkg) return <Loading what="el expediente" />;
  // Cuánto falta, solo mientras el expediente espera decisión; el día es el de quien mira.
  const todayLocal = pkg.human_decision ? undefined : localToday();
  const identity = pkg.identity_verification as { status?: string; method?: string; reference?: string };
  const origin = originOf(pkg.case_id);
  const organization = pkg.organization as { name?: string; version?: string; applied?: boolean; warnings?: string[] } | null;

  return (
    <div className="stack page">
      {/* 1. Cabecera resumida: identificador, estado único y acción principal. */}
      <header className="page-header">
        <div>
          <p className="eyebrow">Expediente</p>
          <h1><code>{pkg.case_id}</code></h1>
          <div className="row meta"><EstadoCaso status={pkg.status} /></div>
        </div>
        <Link className="button primary" href={`/casos/${pkg.case_id}/revision`}><Icon name="edit" /> Revisión y decisión</Link>
      </header>
      {pkg.human_decision && (
        <Notice kind={pkg.human_decision.decision === "APPROVED" ? "ok" : "info"}>
          Decisión humana: <strong>{stateLabel(pkg.human_decision.decision)}</strong> por {pkg.human_decision.reviewer},
          el {formatInstant(pkg.human_decision.at)}. Justificación: {pkg.human_decision.note}
        </Notice>
      )}

      {pkg.status === "ON_HOLD" && pkg.suspension && <ReanudarTramite pkg={pkg} onResumed={caseData.setData} />}
      {pkg.status === "IDENTITY_PENDING" && <VerificarIdentidad caseId={pkg.case_id} onVerified={caseData.setData} />}

      {/* 2. Resumen de la solicitud y plazo. */}
      <div className="split">
        <section className="card stack" aria-labelledby="solicitud">
          <h2 id="solicitud">Solicitud</h2>
          <dl className="kv summary">
            <dt>Derechos</dt><dd>{pkg.request_types.map(rightLabel).join(" + ")}</dd>
            <dt>Perfil</dt><dd>{profileLabel(pkg.policy.policy_id as string)}</dd>
            <dt>Recibida</dt><dd className="num">{pkg.received_at}</dd>
            <dt>Canal</dt><dd>{originLabel(origin)}</dd>
            <dt>Identidad</dt><dd>{identityLabel(identity.status ?? "")}{identity.method ? ` · ${identity.method}` : ""}</dd>
            {organization && (
              <>
                <dt>Organización</dt>
                <dd>
                  {organization.name} · política v{organization.version} · {organization.applied ? "aplicada" : "no aplicada"}
                  {organization.warnings?.map((item) => <span key={item} className="muted"> — {item}</span>)}
                </dd>
              </>
            )}
          </dl>
          <h3>Motivos de revisión humana</h3>
          <MotivosHitl hitl={pkg.hitl} />
        </section>
        <section className="card stack" aria-labelledby="plazos">
          <h2 id="plazos">Plazo</h2>
          <div className="deadline-callout">
            <span className="deadline-label">Fecha límite más cercana</span>
            <strong className="deadline-value num" data-testid="plazo-cercano">{pkg.deadline_at}</strong>
            {todayLocal && <Remaining deadline={pkg.deadline_at} todayLocal={todayLocal} />}
          </div>
          <TablaPlazos deadlines={pkg.deadlines} nearest={pkg.deadline_at} showNearest={false} todayLocal={todayLocal} />
          <p className="small muted" style={{ margin: 0 }}>{String(pkg.policy.disclaimer ?? "")}</p>
        </section>
      </div>

      {/* 3. Registros encontrados. */}
      <section className="card stack" aria-labelledby="registros">
        <h2 id="registros">Registros localizados <span className="count">{pkg.discovered_records.length}</span></h2>
        <TablaRegistros records={pkg.discovered_records} identityStatus={String(identity.status)} />
      </section>

      {origin === "EMAIL" && <CorreosDelCaso key={pkg.audit_trail.length} caseId={pkg.case_id} open={!pkg.human_decision} />}

      {/* 4. Acciones de respuesta (propuestas, nunca ejecutadas). */}
      <section className="card stack" aria-labelledby="acciones">
        <h2 id="acciones">Acciones propuestas</h2>
        <AccionPropuesta actions={pkg.proposed_actions} />
      </section>

      <section className="card stack" aria-labelledby="fuentes">
        <h2 id="fuentes">Fuentes normativas</h2>
        <FuentesRag chunks={pkg.rag.retrieved_chunks} fallbackReason={pkg.rag.fallback_reason} clean />
      </section>

      {/* Detalle técnico plegado: fuera de la vista operativa, disponible para auditoría. */}
      <details className="card disclosure">
        <summary>Detalles técnicos y auditoría</summary>
        <div className="split disclosure-body">
          <section className="stack" aria-labelledby="auditoria">
            <h2 id="auditoria">Rastro de auditoría</h2>
            <LineaDeTiempo events={pkg.audit_trail} />
            <h3>Huellas SHA-256</h3>
            <dl className="kv small">
              {Object.entries(pkg.source_hashes).map(([key, value]) => (
                <div key={key} style={{ display: "contents" }}><dt>{key}</dt><dd className="hash">{value}</dd></div>
              ))}
            </dl>
          </section>
          <section className="stack" aria-labelledby="controles">
            <h2 id="controles">Controles y cláusulas ISO/IEC 27701 aplicados</h2>
            {controls.error && <Notice kind="error">{controls.error}</Notice>}
            <ul className="reasons">{controls.data?.map((item) => (
              <li key={item.control}><strong>{item.control}</strong> {item.title}<div className="small muted">{item.reason}</div></li>
            ))}</ul>
            {pkg.rag.method && <p className="small muted">Recuperación normativa: {pkg.rag.method}</p>}
          </section>
        </div>
      </details>
    </div>
  );
}
