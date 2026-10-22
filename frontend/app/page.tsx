"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Icon } from "@/components/Icon";
import { Loading, Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, errorMessage } from "@/lib/api";
import { demoRequest, type DemoCase } from "@/lib/requests";

export default function HomePage() {
  const { catalog, error, rightLabel, profileLabel } = useCatalog();
  const router = useRouter();
  const [busy, setBusy] = useState<string>();
  const [failure, setFailure] = useState<string>();

  async function load(demo: DemoCase) {
    setBusy(demo.id);
    setFailure(undefined);
    try {
      const created = await api.createCase(demoRequest(demo));
      router.push(`/casos/${created.case.case_id}`);
    } catch (reason) {
      setFailure(errorMessage(reason));
      setBusy(undefined);
    }
  }

  return (
    <div className="stack">
      <h1>Agente de Derechos DSAR</h1>
      <p className="lead">
        Convierte una solicitud de derechos en un expediente trazable y un borrador de respuesta. Las decisiones las toma una persona.
      </p>
      <div className="row">
        <Link className="button primary" href="/solicitudes/nueva"><Icon name="edit" /> Registrar solicitud</Link>
        <Link className="button" href="/casos"><Icon name="folder" /> Expedientes</Link>
        <Link className="button" href="/asistente"><Icon name="chat" /> Asistente</Link>
      </div>
      <h2>Casos de demostración</h2>
      {error && <Notice kind="error">{error}</Notice>}
      {failure && <Notice kind="error">{failure}</Notice>}
      {!catalog && !error && <Loading what="el catálogo" />}
      <div className="grid">
        {catalog?.demo_cases.map((demo) => (
          <article key={demo.id} className="card stack" data-testid={`demo-${demo.id}`}>
            <h3 style={{ margin: 0 }}>{demo.title}</h3>
            <p className="small muted" style={{ margin: 0 }}>
              {demo.request_types.map(rightLabel).join(" + ")} · {profileLabel(demo.policy_id)} ·{" "}
              {demo.verified ? "identidad verificada" : "identidad pendiente"}
            </p>
            <p className="small" style={{ margin: 0 }}>{demo.lesson}</p>
            <p className="small muted" style={{ margin: 0 }}>Resultado esperado: <code>{demo.expected}</code></p>
            <button type="button" className="primary" onClick={() => void load(demo)} disabled={busy !== undefined}>
              {busy === demo.id ? "Registrando…" : "Cargar caso"}
            </button>
          </article>
        ))}
      </div>
    </div>
  );
}
