"use client";

import { useId, useState, type FormEvent } from "react";

import { api, errorMessage, type ChatResponse, type HistoryTurn } from "@/lib/api";
import { linkCitations } from "@/lib/excerpt";

import { FuentesCitadas, RespuestaFormateada } from "./FuentesCitadas";
import { Notice } from "./Notice";
import { useCatalog, useSettings } from "./Providers";
import { TablaPlazos } from "./TablaPlazos";

type Message =
  | { role: "user"; text: string }
  | { role: "assistant"; result: ChatResponse }
  | { role: "error"; text: string };

const TASKS: Record<string, string> = {
  T1: "T1 · Tramitar caso", T2: "T2 · Consultar norma", T3: "T3 · Redactar respuesta",
  T4: "T4 · Plazos", T5: "T5 · Explicar caso",
};

function AssistantMessage({ result }: { result: ChatResponse }) {
  const computed = result.computed_deadlines as { deadlines?: Record<string, never>; deadline_at?: string; error?: string } | null;
  // Ancla única por mensaje para enlazar cada cita numerada con su tarjeta.
  const prefix = useId().replace(/:/g, "");
  const anchor = (index: number) => `${prefix}-fuente-${index + 1}`;
  const answer = linkCitations(result.answer, result.sources.map((chunk) => chunk.chunk_id), anchor);
  return (
    <div className="bubble stack" data-testid="respuesta-asistente" data-scope={result.scope}>
      <div className="row small muted">
        <span className={`badge ${result.scope === "blocked" ? "danger" : result.scope === "dsar" ? "" : "neutral"}`}>{result.scope}</span>
        {result.task && <span>{TASKS[result.task] ?? result.task}</span>}
        <span>· {result.mode}{result.model ? ` · ${result.model}` : ""}</span>
      </div>
      <RespuestaFormateada text={answer} />
      {result.warnings.length > 0 && (
        <Notice kind="warn">La respuesta afirma acciones como ejecutadas: {result.warnings.join(" · ")}</Notice>
      )}
      {computed?.deadlines && computed.deadline_at && (
        <details open><summary>Plazos calculados por el motor</summary>
          <TablaPlazos deadlines={computed.deadlines} nearest={computed.deadline_at} />
        </details>
      )}
      {result.sources.length > 0 && (
        <section className="sources-block" aria-labelledby={`${prefix}-fuentes`}>
          <p className="sources-title" id={`${prefix}-fuentes`}>Fuentes consultadas <span className="count">{result.sources.length}</span></p>
          <FuentesCitadas chunks={result.sources} anchor={anchor} />
        </section>
      )}
      {result.controls.length > 0 && (
        <section className="controls-block" aria-labelledby={`${prefix}-controles`} data-testid="controles-respuesta">
          <p className="sources-title" id={`${prefix}-controles`}>Controles ISO/IEC 27701 aplicados <span className="count">{result.controls.length}</span></p>
          <ul className="reasons">{result.controls.map((item) => (
            <li key={item.control}><strong>{item.control}</strong> {item.title}<div className="small muted">{item.reason}</div></li>
          ))}</ul>
        </section>
      )}
      <p className="small muted">Base del control de alcance: {result.scope_basis}</p>
    </div>
  );
}

export function Chat({ caseId }: { caseId?: string }) {
  const { catalog } = useCatalog();
  const { mode, model } = useSettings();
  const [messages, setMessages] = useState<Message[]>([]);
  const [question, setQuestion] = useState("");
  const [sending, setSending] = useState(false);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    // La API admite turnos de hasta 2000 caracteres (un borrador guiado puede ser más largo).
    const history = messages.flatMap((item): HistoryTurn[] =>
      item.role === "user" ? [{ role: "user", content: item.text.slice(0, 2000) }]
        : item.role === "assistant" ? [{ role: "assistant", content: item.result.answer.slice(0, 2000) }] : []);
    setMessages((current) => [...current, { role: "user", text: trimmed }]);
    setQuestion("");
    setSending(true);
    try {
      const result = await api.chat({ question: trimmed, case_id: caseId ?? null, mode, model: model || null,
                                      history: history.slice(-8) });
      setMessages((current) => [...current, { role: "assistant", result }]);
    } catch (reason) {
      // El error del modelo se muestra; no se sustituye por otra respuesta.
      setMessages((current) => [...current, { role: "error", text: errorMessage(reason) }]);
    } finally {
      setSending(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void ask(question);
  }

  return (
    <div className="stack">
      <div className="row" role="group" aria-label="Preguntas rápidas">
        {(catalog?.quick_questions ?? []).map((item) => (
          <button key={item} type="button" onClick={() => void ask(item)} disabled={sending}>{item}</button>
        ))}
      </div>
      <div className="chat" aria-live="polite">
        {messages.map((item, index) =>
          item.role === "user" ? <div key={index} className="bubble user">{item.text}</div>
            : item.role === "error" ? <Notice key={index} kind="error">{item.text}</Notice>
              : <AssistantMessage key={index} result={item.result} />)}
        {sending && <p className="muted" role="status">Consultando…</p>}
      </div>
      <form className="row" onSubmit={submit}>
        <label htmlFor="pregunta" className="sr-only">Pregunta</label>
        <input id="pregunta" style={{ flex: 1, minWidth: "16rem" }} value={question} maxLength={2000}
               placeholder="Pregunta por identidad, plazos, acceso, fuentes o el siguiente paso…"
               onChange={(event) => setQuestion(event.target.value)} />
        <button type="submit" className="primary" disabled={sending || !question.trim()}>Preguntar</button>
        {messages.length > 0 && <button type="button" onClick={() => setMessages([])}>Limpiar</button>}
      </form>
    </div>
  );
}
