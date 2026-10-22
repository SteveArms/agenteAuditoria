"use client";

import { useState } from "react";

import { Markdown } from "@/components/Markdown";
import { Loading, Notice } from "@/components/Notice";
import { api, errorMessage, type OrgPolicy } from "@/lib/api";
import { useApi } from "@/lib/hooks";

type Feedback = { kind: "ok" | "error"; text: string } | undefined;

function PolicyEditor({ initial, onSaved }: { initial: OrgPolicy; onSaved: (value: OrgPolicy) => void }) {
  const [json, setJson] = useState(() => JSON.stringify(initial.policy, null, 2));
  const [text, setText] = useState(initial.text ?? "");
  const [feedback, setFeedback] = useState<Feedback>();

  async function save() {
    let policy: Record<string, unknown>;
    try {
      policy = JSON.parse(json) as Record<string, unknown>;
    } catch {
      setFeedback({ kind: "error", text: "El JSON de la política no es válido." });
      return;
    }
    try {
      const saved = await api.saveOrgPolicy(policy, text);
      onSaved(saved);
      setFeedback({ kind: "ok", text: `Política v${String(saved.policy?.version)} validada y guardada; la versión anterior quedó en el historial.` });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    }
  }

  return (
    <div className="stack">
      <div className="split">
        <div className="field">
          <label htmlFor="politica-json">Reglas estructuradas (JSON)</label>
          <textarea id="politica-json" className="mono" rows={22} value={json} onChange={(e) => setJson(e.target.value)} spellCheck={false} />
        </div>
        <div className="field">
          <label htmlFor="politica-texto">Procedimiento interno (Markdown, indexado en el RAG)</label>
          <textarea id="politica-texto" rows={22} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
      </div>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      <div><button type="button" className="primary" onClick={() => void save()}>Validar y guardar</button></div>
      <details><summary>Vista previa del procedimiento</summary><Markdown text={text} /></details>
    </div>
  );
}

export default function OrganizationPage() {
  const current = useApi(api.orgPolicy);

  if (current.error && !current.data) return <Notice kind="error">{current.error}</Notice>;
  if (!current.data) return <Loading what="la política" />;

  return (
    <div className="stack">
      <header className="page-header">
        <div>
          <h1>Política de la organización</h1>
          <p className="lead">
            Puede acortar plazos, fijar aprobadores, declarar campos confidenciales y sistemas a consultar. Nunca puede alargar un plazo legal:
            la API la valida contra el perfil antes de guardarla.
          </p>
        </div>
      </header>
      <p className="small muted">SHA-256 vigente: <span className="hash">{current.data.sha256}</span></p>
      <PolicyEditor key={current.data.sha256 ?? "sin-politica"} initial={current.data} onSaved={current.setData} />
      <h2>Historial de versiones</h2>
      {current.data.history.length === 0 ? <p className="muted">Sin versiones anteriores.</p> : (
        <ul>{current.data.history.map((item) => <li key={item}><code>{item}</code></li>)}</ul>
      )}
    </div>
  );
}
