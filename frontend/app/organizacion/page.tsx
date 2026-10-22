"use client";

import { useId, useState } from "react";

import { ListaEditable } from "@/components/ListaEditable";
import { Markdown } from "@/components/Markdown";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, errorMessage, type OrgPolicy } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import {
  OVERRIDE_APPROVERS, deadlineStatus, fromForm, parseHistory, toForm, validateForm,
  type LegalProfile, type ListField, type PolicyForm,
} from "@/lib/org-policy";

type Tab = "reglas" | "procedimiento" | "historial";
type Feedback = { kind: "ok" | "error"; text: string } | undefined;

function Summary({ data, profile }: { data: OrgPolicy; profile?: LegalProfile }) {
  const policy = data.policy ?? {};
  return (
    <section className="card org-summary" aria-label="Política vigente">
      <div className="org-summary-main">
        <p className="eyebrow">Política vigente</p>
        <p className="org-name">{String(policy.name ?? "Sin nombre")}</p>
        <p className="small muted">Afecta a los expedientes nuevos; los existentes conservan la política con la que se tramitaron.</p>
      </div>
      <dl className="org-facts">
        <div><dt>Perfil legal</dt><dd>{profile?.label ?? String(policy.legal_profile ?? "—")}</dd></div>
        <div><dt>Versión</dt><dd className="num">v{String(policy.version ?? "—")}</dd></div>
        <div><dt>Vigente desde</dt><dd className="num">{String(policy.effective_date ?? "—")}</dd></div>
        <div className="org-hash"><dt>Huella SHA-256</dt><dd className="hash">{data.sha256 ?? "—"}</dd></div>
      </dl>
    </section>
  );
}

function FieldError({ id, error }: { id: string; error?: string }) {
  return error ? <p className="field-error" id={`${id}-error`}>{error}</p> : null;
}

function TextField({ id, label, value, onChange, error, hint, type = "text", readOnly = false }: {
  id: string; label: string; value: string; onChange?: (value: string) => void; error?: string; hint?: string;
  type?: string; readOnly?: boolean;
}) {
  const described = [hint ? `${id}-ayuda` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value} readOnly={readOnly} aria-invalid={error ? true : undefined}
             aria-describedby={described} onChange={(event) => onChange?.(event.target.value)} />
      {hint && <p className="field-hint" id={`${id}-ayuda`}>{hint}</p>}
      <FieldError id={id} error={error} />
    </div>
  );
}

function RulesPanel({ form, setForm, errors, profiles }: {
  form: PolicyForm; setForm: (next: PolicyForm) => void; errors: Record<string, string>; profiles: LegalProfile[];
}) {
  const { rightLabel } = useCatalog();
  const [json, setJson] = useState<string>();
  const [jsonError, setJsonError] = useState<string>();
  const profile = profiles.find((item) => item.id === form.legal_profile);
  // Derechos del perfil y, si los hay, plazos de derechos que el perfil no admite (para poder quitarlos).
  const rights = [...(profile?.supported_rights ?? []),
    ...Object.keys(form.deadlines).filter((right) => !profile?.supported_rights.includes(right))];
  const setList = (field: ListField) => (items: string[]) => setForm({ ...form, lists: { ...form.lists, [field]: items } });

  function applyJson() {
    try {
      setForm(toForm(JSON.parse(json ?? "") as Record<string, unknown>));
      setJson(undefined);
      setJsonError(undefined);
    } catch {
      setJsonError("El JSON no es válido; revisa comas, comillas y llaves.");
    }
  }

  return (
    <div className="stack org-sections">
      <section className="card stack" aria-labelledby="sec-datos">
        <div><h2 id="sec-datos">Datos de la política</h2><p className="section-desc">Identifican la versión que se aplicará a los expedientes nuevos.</p></div>
        <div className="form-grid">
          <TextField id="org-name" label="Organización" value={form.name} error={errors["org-name"]}
                     onChange={(name) => setForm({ ...form, name })} />
          <TextField id="org-id" label="Identificador" value={form.org_id} readOnly hint="Lo asigna el sistema; no se edita." />
          <TextField id="org-version" label="Versión" value={form.version} error={errors["org-version"]}
                     hint="Súbela en cada cambio, por ejemplo de 1.0 a 1.1." onChange={(version) => setForm({ ...form, version })} />
          <TextField id="org-date" label="Vigente desde" type="date" value={form.effective_date}
                     onChange={(effective_date) => setForm({ ...form, effective_date })} />
          <div className="field form-grid-wide">
            <label htmlFor="org-profile">Perfil legal</label>
            <select id="org-profile" value={form.legal_profile} aria-invalid={errors["org-profile"] ? true : undefined}
                    aria-describedby={`org-profile-ayuda${errors["org-profile"] ? " org-profile-error" : ""}`}
                    onChange={(event) => setForm({ ...form, legal_profile: event.target.value })}>
              {!profile && <option value={form.legal_profile}>{form.legal_profile || "Elige un perfil"}</option>}
              {profiles.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
            </select>
            <p className="field-hint" id="org-profile-ayuda">La política solo se aplica a los expedientes de este perfil; sus plazos son el límite.</p>
            <FieldError id="org-profile" error={errors["org-profile"]} />
          </div>
        </div>
      </section>

      <section className="card stack" aria-labelledby="sec-plazos">
        <div>
          <h2 id="sec-plazos">Plazos de respuesta</h2>
          <p className="section-desc">Pueden ser más cortos que la ley, nunca más largos. Déjalo vacío para usar el plazo legal.</p>
        </div>
        <div className="deadline-table org-deadlines">
          <table>
            <caption className="sr-only">Plazo interno por derecho frente al plazo legal</caption>
            <thead><tr><th scope="col">Derecho</th><th scope="col">Plazo legal</th><th scope="col">Plazo interno</th><th scope="col">Comparación</th></tr></thead>
            <tbody>
              {rights.map((right) => {
                const id = `plazo-${right}`;
                const value = form.deadlines[right] ?? "";
                const legal = profile?.legal_days_by_right[right];
                const status = deadlineStatus(value, legal, errors[id]);
                return (
                  <tr key={right}>
                    <th scope="row" data-label="Derecho">{rightLabel(right)}</th>
                    <td data-label="Plazo legal" className="num">{legal !== undefined ? `${legal} ${profile?.day_type_label}` : "—"}</td>
                    <td data-label="Plazo interno">
                      <div className="days-input">
                        <input id={id} type="number" inputMode="numeric" min={1} step={1} value={value}
                               placeholder={legal !== undefined ? String(legal) : ""} aria-label={`Plazo interno de ${rightLabel(right)}, en días`}
                               aria-invalid={errors[id] ? true : undefined} aria-describedby={`${id}-estado`}
                               onChange={(event) => setForm({ ...form, deadlines: { ...form.deadlines, [right]: event.target.value } })} />
                        <span className="muted small">días</span>
                      </div>
                    </td>
                    <td data-label="Comparación">
                      <span id={`${id}-estado`} className={status.kind === "error" ? "field-error" : `badge ${status.kind}`}>{status.text}</span>
                      {legal === undefined && value && (
                        <button type="button" className="link-button" onClick={() => setForm({
                          ...form, deadlines: Object.fromEntries(Object.entries(form.deadlines).filter(([key]) => key !== right)),
                        })}>Quitar</button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="card stack" aria-labelledby="sec-aprobadores">
        <div>
          <h2 id="sec-aprobadores">Quién aprueba</h2>
          <p className="section-desc">Persona o cargo que toma la decisión humana. Los derechos que modifican datos pueden tener su propio aprobador.</p>
        </div>
        <div className="form-grid">
          <div className="form-grid-wide">
            <TextField id="aprobador-default" label="Aprobador por defecto" value={form.approvers.default}
                       error={errors["aprobador-default"]} onChange={(value) => setForm({ ...form, approvers: { ...form.approvers, default: value } })} />
          </div>
          {OVERRIDE_APPROVERS.map((right) => (
            <TextField key={right} id={`aprobador-${right}`} label={rightLabel(right)} value={form.approvers[right]}
                       hint="Vacío: aprobador por defecto."
                       onChange={(value) => setForm({ ...form, approvers: { ...form.approvers, [right]: value } })} />
          ))}
        </div>
      </section>

      <section className="card stack" aria-labelledby="sec-datos-sistemas">
        <div><h2 id="sec-datos-sistemas">Datos y sistemas</h2><p className="section-desc">Qué no se entrega nunca y dónde buscar los datos del titular.</p></div>
        <div className="form-grid">
          <ListaEditable id="lista-confidenciales" label="Datos que nunca se entregan" mono items={form.lists.always_confidential_fields}
                         onChange={setList("always_confidential_fields")} placeholder="nombre_del_campo"
                         description="Se retiran de la respuesta aunque estén en los registros." />
          <ListaEditable id="lista-sistemas" label="Sistemas a consultar" mono items={form.lists.systems_to_query}
                         onChange={setList("systems_to_query")} placeholder="sistema-demo"
                         description="Si un sistema no tiene datos del titular, el expediente lo señala." />
        </div>
      </section>

      <section className="card stack" aria-labelledby="sec-atencion">
        <div><h2 id="sec-atencion">Atención al titular</h2><p className="section-desc">Información del procedimiento que el asistente puede explicar.</p></div>
        <div className="form-grid">
          <ListaEditable id="lista-canales" label="Canales de recepción" items={form.lists.channels}
                         onChange={setList("channels")} placeholder="correo o formulario"
                         description="Dónde se reciben las solicitudes." />
          <ListaEditable id="lista-identidad" label="Métodos de verificación de identidad" items={form.lists.identity_methods}
                         onChange={setList("identity_methods")} placeholder="método de verificación"
                         description="Cómo se confirma que quien solicita es el titular." />
        </div>
      </section>

      <details className="card disclosure">
        <summary>Modo avanzado (JSON)</summary>
        <div className="disclosure-body stack">
          <p className="section-desc">La misma política en JSON. Útil para revisar el resultado o pegar una versión completa.</p>
          <label htmlFor="politica-json" className="sr-only">Política en JSON</label>
          <textarea id="politica-json" className="mono" rows={16} spellCheck={false}
                    value={json ?? JSON.stringify(fromForm(form), null, 2)}
                    aria-invalid={jsonError ? true : undefined} aria-describedby={jsonError ? "politica-json-error" : undefined}
                    onChange={(event) => { setJson(event.target.value); setJsonError(undefined); }} />
          <FieldError id="politica-json" error={jsonError} />
          <div className="row">
            <button type="button" onClick={applyJson} disabled={json === undefined}>Aplicar al formulario</button>
            {json !== undefined && <button type="button" className="link-button" onClick={() => { setJson(undefined); setJsonError(undefined); }}>Deshacer cambios del JSON</button>}
          </div>
        </div>
      </details>
    </div>
  );
}

function ProcedurePanel({ text, setText, error }: { text: string; setText: (value: string) => void; error?: string }) {
  const [view, setView] = useState<"editar" | "vista">("editar");
  const id = useId();
  return (
    <section className="card stack" aria-labelledby="sec-procedimiento">
      <div>
        <h2 id="sec-procedimiento">Procedimiento interno</h2>
        <p className="section-desc">El mismo procedimiento explicado para personas. El asistente lo consulta para responder (RAG). Debe empezar por un título con «#».</p>
      </div>
      <div className="tabs" role="tablist" aria-label="Procedimiento">
        <button role="tab" type="button" aria-selected={view === "editar"} aria-controls={`${id}-editar`} onClick={() => setView("editar")}>Editar</button>
        <button role="tab" type="button" aria-selected={view === "vista"} aria-controls={`${id}-vista`} onClick={() => setView("vista")}>Vista previa</button>
      </div>
      {view === "editar" ? (
        <div id={`${id}-editar`} role="tabpanel" className="field">
          <label htmlFor="procedimiento">Texto en Markdown</label>
          <textarea id="procedimiento" rows={20} value={text} aria-invalid={error ? true : undefined}
                    aria-describedby={error ? "procedimiento-error" : undefined} onChange={(event) => setText(event.target.value)} />
          <FieldError id="procedimiento" error={error} />
        </div>
      ) : (
        <div id={`${id}-vista`} role="tabpanel">{text.trim() ? <Markdown text={text} /> : <p className="muted">El procedimiento está vacío.</p>}</div>
      )}
    </section>
  );
}

function HistoryPanel({ files }: { files: string[] }) {
  const entries = parseHistory(files);
  return (
    <section className="card stack" aria-labelledby="sec-historial">
      <div>
        <h2 id="sec-historial">Historial de versiones</h2>
        <p className="section-desc">Cada vez que se guarda, la versión anterior queda archivada en <code>config/historial/</code>.</p>
      </div>
      {entries.length === 0 ? <div className="empty-state"><p className="empty-title">Sin versiones anteriores</p><p className="muted small">Aparecerán aquí cuando guardes cambios.</p></div> : (
        <ol className="history-list">
          {entries.map((entry) => (
            <li key={entry.stamp}>
              <span className="num">{entry.date}</span>
              <span className="row tags">{entry.parts.map((part) => <span key={part} className="badge neutral">{part}</span>)}</span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// La pestaña y el aviso viven en la página: el editor se vuelve a montar al guardar (cambia la huella).
function PolicyEditor({ data, onSaved, tab, setTab, feedback, setFeedback }: {
  data: OrgPolicy; onSaved: (value: OrgPolicy) => void; tab: Tab; setTab: (tab: Tab) => void;
  feedback: Feedback; setFeedback: (feedback: Feedback) => void;
}) {
  const { catalog } = useCatalog();
  const profiles = (catalog?.profiles ?? []) as LegalProfile[];
  const initialForm = toForm(data.policy);
  const [form, setForm] = useState(initialForm);
  const [text, setText] = useState(data.text ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const id = useId();
  const profile = profiles.find((item) => item.id === form.legal_profile);
  const dirty = JSON.stringify(fromForm(form)) !== JSON.stringify(fromForm(initialForm)) || text !== (data.text ?? "");
  const textError = errors.procedimiento;

  function discard() {
    setForm(initialForm);
    setText(data.text ?? "");
    setErrors({});
    setFeedback(undefined);
  }

  async function save() {
    const found = validateForm(form, profiles.length ? profile : undefined);
    if (text.trim() && !text.trim().startsWith("#")) found.procedimiento = "El procedimiento debe empezar por un título, por ejemplo «# Política interna».";
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      setFeedback({ kind: "error", text: "Revisa los campos marcados antes de guardar." });
      setTab(first === "procedimiento" ? "procedimiento" : "reglas");
      requestAnimationFrame(() => document.getElementById(first)?.focus());
      return;
    }
    setSaving(true);
    setFeedback(undefined);
    try {
      const saved = await api.saveOrgPolicy(fromForm(form), text);
      onSaved(saved);
      setFeedback({ kind: "ok", text: `Política v${String(saved.policy?.version)} validada y guardada. La versión anterior quedó en el historial.` });
    } catch (reason) {
      setFeedback({ kind: "error", text: errorMessage(reason) });
    } finally {
      setSaving(false);
    }
  }

  const tabs: { id: Tab; label: string }[] = [
    { id: "reglas", label: "Reglas" },
    { id: "procedimiento", label: "Procedimiento" },
    { id: "historial", label: `Historial (${parseHistory(data.history).length})` },
  ];

  return (
    <div className="stack org-editor">
      <div className="tabs org-tabs" role="tablist" aria-label="Política de la organización">
        {tabs.map((item) => (
          <button key={item.id} role="tab" type="button" id={`${id}-${item.id}-tab`} aria-selected={tab === item.id}
                  aria-controls={`${id}-${item.id}`} onClick={() => setTab(item.id)}>{item.label}</button>
        ))}
      </div>
      {feedback && <Notice kind={feedback.kind}>{feedback.text}</Notice>}
      <div id={`${id}-${tab}`} role="tabpanel" aria-labelledby={`${id}-${tab}-tab`}>
        {tab === "reglas" && <RulesPanel form={form} setForm={setForm} errors={errors} profiles={profiles} />}
        {tab === "procedimiento" && <ProcedurePanel text={text} setText={setText} error={textError} />}
        {tab === "historial" && <HistoryPanel files={data.history} />}
      </div>
      {tab !== "historial" && (
        <div className="save-bar" role="region" aria-label="Guardar la política">
          <p className={dirty ? "save-state dirty" : "save-state"} role="status">
            <span className="dot" aria-hidden="true" />{dirty ? "Hay cambios sin guardar" : "Sin cambios"}
          </p>
          <div className="row">
            <button type="button" onClick={discard} disabled={!dirty || saving}>Descartar</button>
            <button type="button" className="primary" onClick={() => void save()} disabled={!dirty || saving}>
              {saving ? "Guardando…" : "Validar y guardar"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrganizationPage() {
  const { catalog } = useCatalog();
  const current = useApi(api.orgPolicy);
  const profiles = (catalog?.profiles ?? []) as LegalProfile[];
  const [tab, setTab] = useState<Tab>("reglas");
  const [feedback, setFeedback] = useState<Feedback>();

  if (current.error && !current.data) return <Notice kind="error">{current.error}</Notice>;
  if (!current.data) return <Loading what="la política" />;
  const profile = profiles.find((item) => item.id === current.data?.policy?.legal_profile);

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <h1>Política de la organización</h1>
          <p className="lead">Reglas internas que el agente aplica a cada expediente nuevo, siempre dentro de los límites de la ley.</p>
        </div>
      </header>
      <Summary data={current.data} profile={profile} />
      <PolicyEditor key={current.data.sha256 ?? "sin-politica"} data={current.data} onSaved={current.setData}
                    tab={tab} setTab={setTab} feedback={feedback} setFeedback={setFeedback} />
    </div>
  );
}
