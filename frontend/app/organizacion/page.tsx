"use client";

import { useState } from "react";

import { FormularioPolitica, type Policy } from "@/components/FormularioPolitica";
import { Markdown } from "@/components/Markdown";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, errorMessage, type OrgPolicy } from "@/lib/api";
import { useApi } from "@/lib/hooks";

type Feedback = { kind: "ok" | "error"; text: string } | undefined;

function PolicyEditor({ initial, onSaved }: { initial: OrgPolicy; onSaved: (value: OrgPolicy) => void }) {
  const { catalog, rightLabel } = useCatalog();
  const [policy, setPolicy] = useState<Policy>(() => (initial.policy ?? {}) as Policy);
  // El JSON avanzado y el formulario editan la misma política: el texto solo se vuelve a escribir cuando cambia el formulario.
  const [json, setJson] = useState(() => JSON.stringify(initial.policy, null, 2));
  const [jsonError, setJsonError] = useState(false);
  const [text, setText] = useState(initial.text ?? "");
  const [feedback, setFeedback] = useState<Feedback>();
  const [confirming, setConfirming] = useState(false);

  function fromForm(next: Policy) {
    setPolicy(next);
    setJson(JSON.stringify(next, null, 2));
    setJsonError(false);
    setConfirming(false);
  }

  function fromJson(value: string) {
    setJson(value);
    setConfirming(false);
    try {
      setPolicy(JSON.parse(value) as Policy);
      setJsonError(false);
    } catch {
      setJsonError(true);
    }
  }

  // Primer paso: comprueba que la política sea válida y pide confirmación; el guardado real es el segundo.
  function askConfirmation() {
    if (jsonError) {
      setFeedback({ kind: "error", text: "El JSON de la política no es válido." });
      return;
    }
    setFeedback(undefined);
    setConfirming(true);
  }

  async function save() {
    setConfirming(false);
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
        {catalog ? <FormularioPolitica policy={policy} profiles={catalog.profiles} rightLabel={rightLabel} onChange={fromForm} /> : <Loading what="el formulario" />}
        <div className="stack">
          <div className="field">
            <label htmlFor="politica-texto">Procedimiento interno (Markdown, indexado en el RAG)</label>
            <textarea id="politica-texto" rows={16} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <details>
            <summary>Avanzado: reglas en JSON</summary>
            <div className="field">
              <label htmlFor="politica-json">Reglas estructuradas (JSON)</label>
              <textarea id="politica-json" className="mono" rows={14} value={json} onChange={(e) => fromJson(e.target.value)}
                        spellCheck={false} aria-invalid={jsonError || undefined} />
              {jsonError && <span className="small overdue">El JSON no es válido: el formulario conserva la última política válida.</span>}
            </div>
          </details>
        </div>
      </div>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      {confirming ? (
        <Notice kind="warn">
          Se guardará esta política y la versión actual (v{String(initial.policy?.version)}) pasará al historial. Aplica a los
          expedientes que se creen desde ahora; los ya creados conservan la que se les aplicó.
          Si cambiaste plazos o aprobadores, actualiza también el campo <code>version</code>.
        </Notice>
      ) : null}
      <div className="row">
        {confirming ? (
          <>
            <button type="button" className="primary" onClick={() => void save()}>Confirmar y guardar</button>
            <button type="button" onClick={() => setConfirming(false)}>Cancelar</button>
          </>
        ) : (
          <button type="button" className="primary" onClick={askConfirmation}>Validar y guardar</button>
        )}
      </div>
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
