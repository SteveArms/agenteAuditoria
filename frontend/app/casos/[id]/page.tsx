"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { AccionPropuesta } from "@/components/AccionPropuesta";
import { EstadoCaso } from "@/components/EstadoCaso";
import { FuentesRag } from "@/components/FuentesRag";
import { Icon } from "@/components/Icon";
import { LineaDeTiempo } from "@/components/LineaDeTiempo";
import { MotivosHitl } from "@/components/MotivosHitl";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { TablaPlazos } from "@/components/TablaPlazos";
import { TablaRegistros } from "@/components/TablaRegistros";
import { api } from "@/lib/api";
import { useApi } from "@/lib/hooks";

export default function CasePage() {
  const { id } = useParams<{ id: string }>();
  const { rightLabel, profileLabel } = useCatalog();
  const caseData = useApi(() => api.getCase(id), [id]);
  const controls = useApi(() => api.controls(id), [id]);
  const pkg = caseData.data;

  if (caseData.error) return <Notice kind="error">{caseData.error}</Notice>;
  if (!pkg) return <Loading what="el expediente" />;
  const identity = pkg.identity_verification as { status?: string; method?: string; reference?: string };
  const organization = pkg.organization as { name?: string; version?: string; applied?: boolean; warnings?: string[] } | null;

  return (
    <div className="stack">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1><code>{pkg.case_id}</code></h1>
          <p className="lead">{pkg.request_types.map(rightLabel).join(" + ")} · {profileLabel(pkg.policy.policy_id as string)}</p>
        </div>
        <Link className="button primary" href={`/casos/${pkg.case_id}/revision`}><Icon name="edit" /> Revisión y decisión</Link>
      </div>
      <div className="row"><EstadoCaso status={pkg.status} /> <span className="small muted">Recibida el {pkg.received_at}</span></div>
      {pkg.human_decision && (
        <Notice kind={pkg.human_decision.decision === "APPROVED" ? "ok" : "info"}>
          Decisión humana: <strong>{pkg.human_decision.decision}</strong> por {pkg.human_decision.reviewer} ({pkg.human_decision.at}): {pkg.human_decision.note}
        </Notice>
      )}

      <div className="split">
        <section className="card" aria-labelledby="plazos">
          <h2 id="plazos">Plazos</h2>
          <TablaPlazos deadlines={pkg.deadlines} nearest={pkg.deadline_at} />
          <p className="small muted">{String(pkg.policy.disclaimer ?? "")}</p>
          {organization && (
            <p className="small">
              Organización: {organization.name} · política v{organization.version} · {organization.applied ? "aplicada" : "no aplicada"}
              {organization.warnings?.map((item) => <span key={item} className="muted"> — {item}</span>)}
            </p>
          )}
        </section>
        <section className="card" aria-labelledby="hitl">
          <h2 id="hitl">Revisión humana</h2>
          <p className="small">Identidad: <strong>{identity.status}</strong> {identity.method ? `· ${identity.method}` : ""}</p>
          <MotivosHitl hitl={pkg.hitl} />
        </section>
      </div>

      <section aria-labelledby="registros">
        <h2 id="registros">Registros localizados ({pkg.discovered_records.length})</h2>
        <TablaRegistros records={pkg.discovered_records} identityStatus={String(identity.status)} />
      </section>

      <section aria-labelledby="acciones">
        <h2 id="acciones">Acciones propuestas</h2>
        <AccionPropuesta actions={pkg.proposed_actions} />
      </section>

      <div className="split">
        <section className="card" aria-labelledby="auditoria">
          <h2 id="auditoria">Rastro de auditoría</h2>
          <LineaDeTiempo events={pkg.audit_trail} />
          <h3>Huellas SHA-256</h3>
          <dl className="kv small">
            {Object.entries(pkg.source_hashes).map(([key, value]) => (
              <div key={key} style={{ display: "contents" }}><dt>{key}</dt><dd className="hash">{value}</dd></div>
            ))}
          </dl>
        </section>
        <section className="card" aria-labelledby="controles">
          <h2 id="controles">Controles ISO/IEC 27701 aplicados</h2>
          {controls.error && <Notice kind="error">{controls.error}</Notice>}
          <ul>{controls.data?.map((item) => (
            <li key={item.control}><strong>{item.control}</strong> {item.title}<div className="small muted">{item.reason}</div></li>
          ))}</ul>
        </section>
      </div>

      <section className="card" aria-labelledby="fuentes">
        <h2 id="fuentes">Fuentes normativas (RAG)</h2>
        <FuentesRag chunks={pkg.rag.retrieved_chunks} method={pkg.rag.method} fallbackReason={pkg.rag.fallback_reason} />
      </section>
      <p className="small muted">{pkg.disclaimer}</p>
    </div>
  );
}
