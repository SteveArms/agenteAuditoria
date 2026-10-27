"use client";

import { useState, type FormEvent } from "react";

import { FuentesRag } from "@/components/FuentesRag";
import { Handoffs } from "@/components/Handoffs";
import { Notice } from "@/components/Notice";
import { api, errorMessage, type SearchResponse } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { formatInstant } from "@/lib/time";

function RagSearch() {
  const [query, setQuery] = useState("");
  const [topK, setTopK] = useState(3);
  const [result, setResult] = useState<SearchResponse>();
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(undefined);
    try {
      setResult(await api.search(query, topK));
    } catch (reason) {
      setError(errorMessage(reason));
    }
  }

  return (
    <form className="card stack" onSubmit={submit}>
      <div className="row">
        <div className="field" style={{ flex: 1 }}>
          <label htmlFor="consulta-rag">Consulta al RAG</label>
          <input id="consulta-rag" value={query} onChange={(e) => setQuery(e.target.value)} required maxLength={500} />
        </div>
        <div className="field">
          <label htmlFor="top-k">Fragmentos</label>
          <select id="top-k" value={topK} onChange={(e) => setTopK(Number(e.target.value))}>
            {[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}
          </select>
        </div>
        <button type="submit" className="primary" style={{ alignSelf: "end" }}>Consultar</button>
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      {result && <FuentesRag chunks={result.retrieved_chunks} method={result.method} fallbackReason={result.fallback_reason} />}
    </form>
  );
}

export default function AuditPage() {
  const skill = useApi(api.skill);
  const log = useApi(() => api.llmLog(100));
  const handoffs = useApi(() => api.handoffs());

  return (
    <div className="stack">
      <header className="page-header"><h1>Auditoría</h1></header>
      <section className="card" aria-labelledby="skill">
        <h2 id="skill">Huella del skill</h2>
        {skill.error && <Notice kind="error">{skill.error}</Notice>}
        {skill.data && <p><code>{skill.data.path}</code> · SHA-256 <span className="hash">{skill.data.sha256}</span></p>}
      </section>
      <section aria-labelledby="rag"><h2 id="rag">Consulta al RAG</h2><RagSearch /></section>
      <section aria-labelledby="bitacora">
        <h2 id="bitacora">Bitácora de llamadas a modelos</h2>
        {log.error && <Notice kind="error">{log.error}</Notice>}
        {log.data && log.data.length === 0 && <p className="muted">Sin llamadas registradas.</p>}
        {log.data && log.data.length > 0 && (
          <div className="table-wrap" role="region" aria-labelledby="bitacora" tabIndex={0}>
            <table>
              <caption className="sr-only">Llamadas a modelos</caption>
              <thead><tr><th scope="col">Fecha</th><th scope="col">Proveedor</th><th scope="col">Modelo</th><th scope="col">Tarea</th><th scope="col">Caso</th><th scope="col">Resultado</th><th scope="col">Latencia</th></tr></thead>
              <tbody>
                {log.data.map((call, index) => (
                  <tr key={`${call.at}-${index}`}>
                    <td className="small num">{formatInstant(call.at)}</td><td>{call.provider}</td><td>{call.model ?? "—"}</td><td>{call.task ?? "—"}</td>
                    <td className="small">{call.case_id ?? "—"}</td>
                    <td>{call.ok ? <span className="badge ok">correcta</span> : <span className="badge danger" title={call.error ?? ""}>error</span>}</td>
                    <td className="num">{call.latency_s ?? "—"} s</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <section aria-labelledby="handoffs">
        <h2 id="handoffs">Handoffs a otros agentes del PIMS</h2>
        {handoffs.error && <Notice kind="error">{handoffs.error}</Notice>}
        <Handoffs items={handoffs.data ?? []} showCase />
      </section>
    </div>
  );
}
