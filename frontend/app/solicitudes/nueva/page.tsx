"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Notice } from "@/components/Notice";
import { useCatalog } from "@/components/Providers";
import { api, errorMessage, type CaseCreate } from "@/lib/api";
import { useApi } from "@/lib/hooks";
import { today } from "@/lib/requests";

type Right = CaseCreate["request_types"][number];

export default function NewRequestPage() {
  const { catalog } = useCatalog();
  const router = useRouter();
  const [principal, setPrincipal] = useState("person-001");
  const [rights, setRights] = useState<Right[]>(["access"]);
  const [profileId, setProfileId] = useState("PE-LEY29733");
  // Por defecto, hoy en la zona del navegador calculado desde el reloj UTC de la API; la persona puede cambiarlo.
  const health = useApi(api.health);
  const [chosenDate, setReceived] = useState<string>();
  const received = chosenDate ?? today(health.data?.now);
  const [verified, setVerified] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const [sending, setSending] = useState(false);
  const profile = catalog?.profiles.find((item) => item.id === profileId);
  const supported: string[] = profile?.supported_rights ?? [];

  function toggle(right: Right) {
    setRights((current) => (current.includes(right) ? current.filter((item) => item !== right) : [...current, right]));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSending(true);
    setError(undefined);
    try {
      const created = await api.createCase({
        principal_id: principal.trim(), request_types: rights, policy_id: profileId, received_at: received,
        request_text: text, identity_verification: {
          status: verified ? "verified" : "pending", method: "declaración de verificación externa en simulación",
          reference: "formulario-web",
        },
      });
      router.push(`/casos/${created.case.case_id}`);
    } catch (reason) {
      setError(errorMessage(reason));
      setSending(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit} style={{ maxWidth: 760 }}>
      <header className="page-header">
        <div>
          <h1>Nueva solicitud</h1>
          <p className="lead">Solo datos sintéticos. El texto libre se guarda como contexto: nunca se interpreta como instrucción.</p>
        </div>
      </header>
      <div className="field">
        <label htmlFor="titular">Titular (identificador sintético)</label>
        <input id="titular" list="titulares" value={principal} onChange={(e) => setPrincipal(e.target.value)}
               pattern="[A-Za-z0-9._\-]+" maxLength={100} required />
        <datalist id="titulares"><option value="person-001" /><option value="person-002" /><option value="person-999" /></datalist>
      </div>
      <div className="field">
        <label htmlFor="perfil">Perfil de jurisdicción</label>
        <select id="perfil" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
          {catalog?.profiles.map((item) => (
            <option key={item.id} value={item.id}>{item.label} · {item.day_type_label}</option>
          ))}
        </select>
      </div>
      <fieldset>
        <legend>Derechos solicitados</legend>
        <div className="checks">
          {catalog?.rights.map((right) => {
            const allowed = supported.includes(right.id);
            return (
              <label key={right.id}>
                <input type="checkbox" checked={rights.includes(right.id)} disabled={!allowed}
                       onChange={() => toggle(right.id)} />
                {right.label}{!allowed && <span className="muted small"> (no admitido por el perfil)</span>}
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor="recepcion">Fecha de recepción</label>
        <input id="recepcion" type="date" value={received} onChange={(e) => setReceived(e.target.value)} required />
      </div>
      <label className="inline">
        <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
        Identidad verificada por el canal autorizado (simulación de una comprobación externa)
      </label>
      <div className="field">
        <label htmlFor="texto">Descripción de la solicitud</label>
        <textarea id="texto" value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} />
      </div>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="row">
        <button type="submit" className="primary" disabled={sending || rights.length === 0}>
          {sending ? "Registrando…" : "Registrar y tramitar"}
        </button>
      </div>
    </form>
  );
}
