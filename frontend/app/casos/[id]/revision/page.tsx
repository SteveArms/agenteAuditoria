"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { EditorBorrador } from "@/components/EditorBorrador";
import { EstadoCaso } from "@/components/EstadoCaso";
import { Handoffs } from "@/components/Handoffs";
import { Loading, Notice } from "@/components/Notice";
import { PanelDecision } from "@/components/PanelDecision";
import { useCatalog, useSettings } from "@/components/Providers";
import { api, errorMessage, type CasePackage, type DecisionRequest, type ExtensionRequest } from "@/lib/api";
import { useApi } from "@/lib/hooks";

type Feedback = { kind: "ok" | "error" | "warn"; text: string } | undefined;

function ReviewForm({ caseId, options, onDone }: { caseId: string; options: string[]; onDone: (pkg: CasePackage) => void }) {
  const [reviewer, setReviewer] = useState("");
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState(options[0] ?? "");
  const [feedback, setFeedback] = useState<Feedback>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      onDone(await api.review(caseId, { reviewer, note, decision: decision as "Observado" | "Borrador revisado" }));
      setFeedback({ kind: "ok", text: "Revisión registrada (simulada). El estado del expediente no cambia." });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h3>Revisión del borrador (simulada)</h3>
      <div className="field"><label htmlFor="rev-nombre">Revisor</label>
        <input id="rev-nombre" value={reviewer} onChange={(e) => setReviewer(e.target.value)} required maxLength={200} /></div>
      <div className="field"><label htmlFor="rev-resultado">Resultado</label>
        <select id="rev-resultado" value={decision} onChange={(e) => setDecision(e.target.value)}>
          {options.map((item) => <option key={item}>{item}</option>)}
        </select></div>
      <div className="field"><label htmlFor="rev-nota">Observación</label>
        <textarea id="rev-nota" rows={3} value={note} onChange={(e) => setNote(e.target.value)} required maxLength={2000} /></div>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      <div><button type="submit">Registrar revisión</button></div>
    </form>
  );
}

function ExtensionForm({ pkg, onDone }: { pkg: CasePackage; onDone: (pkg: CasePackage) => void }) {
  const { rightLabel } = useCatalog();
  const [right, setRight] = useState(pkg.request_types[0] ?? "access");
  const [reason, setReason] = useState("");
  const [reviewer, setReviewer] = useState("");
  const [feedback, setFeedback] = useState<Feedback>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      onDone(await api.extend(pkg.case_id, { right: right as ExtensionRequest["right"], reason, reviewer }));
      setFeedback({ kind: "ok", text: "Prórroga registrada." });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <h3>Prórroga (D.S. 016-2024-JUS, art. 71)</h3>
      <p className="small muted">Una sola vez, por un plazo igual como máximo, decidida dentro del plazo original.</p>
      <div className="field"><label htmlFor="pro-derecho">Derecho</label>
        <select id="pro-derecho" value={right} onChange={(e) => setRight(e.target.value as typeof right)}>
          {pkg.request_types.map((item) => <option key={item} value={item}>{rightLabel(item)}</option>)}
        </select></div>
      <div className="field"><label htmlFor="pro-quien">Persona que decide</label>
        <input id="pro-quien" value={reviewer} onChange={(e) => setReviewer(e.target.value)} required maxLength={200} /></div>
      <div className="field"><label htmlFor="pro-motivo">Motivo</label>
        <textarea id="pro-motivo" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={2000} /></div>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      <div><button type="submit">Registrar prórroga</button></div>
    </form>
  );
}

export default function ReviewPage() {
  const { id } = useParams<{ id: string }>();
  const { catalog } = useCatalog();
  const { mode, model } = useSettings();
  const caseData = useApi(() => api.getCase(id), [id]);
  const handoffs = useApi(() => api.handoffs(id), [id]);
  const [draft, setDraft] = useState("");
  const [drafting, setDrafting] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const pkg = caseData.data;

  useEffect(() => {
    // Borrador inicial con la estructura fija del motor (modo guiado, sin LLM).
    api.draft(id, "guided").then((result) => setDraft((current) => current || result.draft)).catch(() => undefined);
  }, [id]);

  async function redact() {
    setDrafting(true);
    setFeedback(undefined);
    try {
      const result = await api.draft(id, mode, model || null);
      setDraft(result.draft);
      if (result.warnings.length) setFeedback({ kind: "warn", text: "El texto del modelo afirma acciones ejecutadas; revísalo." });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    } finally {
      setDrafting(false);
    }
  }

  async function decide(body: DecisionRequest) {
    const result = await api.decide(id, body);
    caseData.setData(result.case);
    handoffs.setData(result.handoffs);
  }

  async function exportCase() {
    try {
      const result = await api.exportCase(id, draft, []);
      setFeedback({ kind: "ok", text: `Expediente exportado en la carpeta ${result.folder}: ${result.files.join(", ")}.` });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    }
  }

  if (caseData.error) return <Notice kind="error">{caseData.error}</Notice>;
  if (!pkg) return <Loading what="el expediente" />;
  const decided = Boolean(pkg.human_decision);

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Revisión y decisión</p>
          <h1>Revisión de <code>{pkg.case_id}</code></h1>
          <div className="row meta"><EstadoCaso status={pkg.status} /> <Link href={`/casos/${pkg.case_id}`}>Ver expediente</Link></div>
        </div>
      </header>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}

      <section className="card stack" aria-labelledby="borrador">
        <h2 id="borrador">Borrador para revisión humana</h2>
        {!decided && (
          <div className="row">
            <button type="button" className="primary" onClick={() => void redact()} disabled={drafting}>
              {drafting ? "Redactando…" : "Redactar con el asistente"}
            </button>
            <span className="small muted">Modo: {mode}{model ? ` · ${model}` : ""}. El modelo solo redacta la carta; la estructura y los hechos los fija el motor.</span>
          </div>
        )}
        <EditorBorrador value={draft} onChange={setDraft} readOnly={decided} />
        <div className="row">
          <button type="button" onClick={() => void exportCase()} disabled={!draft.trim()}>Exportar expediente</button>
        </div>
      </section>

      {decided ? (
        <section className="stack" aria-labelledby="decidido">
          <h2 id="decidido">Decisión registrada</h2>
          <Notice kind="ok">
            {pkg.human_decision?.decision} por {pkg.human_decision?.reviewer} ({pkg.human_decision?.at}): {pkg.human_decision?.note}.
            Nada se ejecutó: las acciones siguen siendo propuestas.
          </Notice>
          <h3>Handoffs a otros agentes</h3>
          <Handoffs items={handoffs.data ?? []} />
        </section>
      ) : (
        <div className="split">
          <div className="stack">
            <ReviewForm caseId={pkg.case_id} options={catalog?.review_options ?? []} onDone={caseData.setData} />
            <ExtensionForm pkg={pkg} onDone={caseData.setData} />
          </div>
          <PanelDecision approver={pkg.hitl.approver} onDecide={decide} />
        </div>
      )}
    </div>
  );
}
