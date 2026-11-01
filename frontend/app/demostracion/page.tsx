"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { EstadoCaso } from "@/components/EstadoCaso";
import { Loading, Notice } from "@/components/Notice";
import { SimularCorreo } from "@/components/SimularCorreo";
import { useCatalog } from "@/components/Providers";
import { api, errorMessage } from "@/lib/api";
import { demoRequest, today, type DemoCase } from "@/lib/requests";

export default function DemoPage() {
  const { catalog, error, rightLabel, profileLabel } = useCatalog();
  const router = useRouter();
  const [busy, setBusy] = useState<string>();
  const [failure, setFailure] = useState<string>();

  async function load(demo: DemoCase) {
    setBusy(demo.id);
    setFailure(undefined);
    try {
      // La recepción es el día de hoy en la zona del navegador, contado desde el reloj UTC de la API.
      const { now } = await api.health();
      const created = await api.createCase(demoRequest(demo, today(now)));
      router.push(`/casos/${created.case.case_id}`);
    } catch (reason) {
      setFailure(errorMessage(reason));
      setBusy(undefined);
    }
  }

  return (
    <div className="stack page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Datos sintéticos</p>
          <h1>Demostración</h1>
          <p className="lead">
            Deja correos sintéticos en el buzón del agente o carga un expediente de ejemplo sin pasar por el correo.
          </p>
        </div>
      </header>
      <SimularCorreo />
      <section className="stack" aria-labelledby="demos">
        <h2 id="demos">Casos de demostración</h2>
        {error && <Notice kind="error">{error}</Notice>}
        {failure && <Notice kind="error">{failure}</Notice>}
        {!catalog && !error && <Loading what="el catálogo" />}
        <div className="demo-grid">
          {catalog?.demo_cases.map((demo) => (
            <article key={demo.id} className="card demo-card" data-testid={`demo-${demo.id}`}>
              <div className="demo-body">
                <h3>{demo.title}</h3>
                <dl className="demo-facts">
                  <div>
                    <dt>Categoría y estado</dt>
                    <dd>
                      {demo.request_types.map(rightLabel).join(" + ")} · {profileLabel(demo.policy_id)} ·{" "}
                      {demo.verified ? "identidad verificada" : "identidad pendiente"}
                    </dd>
                  </div>
                  <div>
                    <dt>Escenario</dt>
                    <dd>{demo.lesson}</dd>
                  </div>
                  <div>
                    <dt>Resultado esperado</dt>
                    <dd><EstadoCaso status={demo.expected} /></dd>
                  </div>
                </dl>
              </div>
              <button type="button" className="primary" onClick={() => void load(demo)} disabled={busy !== undefined}>
                {busy === demo.id ? "Registrando…" : "Cargar caso"}
              </button>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
