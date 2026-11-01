"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { api, type Mode } from "@/lib/api";
import { useApi } from "@/lib/hooks";

import { Icon, type IconName } from "./Icon";
import { useSettings } from "./Providers";

const NAV: { href: string; label: string; icon: IconName; development?: boolean }[] = [
  { href: "/", label: "Bandeja", icon: "home" },
  { href: "/casos", label: "Expedientes", icon: "folder" },
  { href: "/indicadores", label: "Indicadores", icon: "chart" },
  { href: "/asistente", label: "Asistente", icon: "chat" },
  { href: "/organizacion", label: "Organización", icon: "network" },
  { href: "/auditoria", label: "Auditoría", icon: "archive" },
  { href: "/demostracion", label: "Demostración", icon: "edit", development: true },
];

function isCurrent(pathname: string, href: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

function StatusPanel() {
  const health = useApi(api.health);
  const models = useApi(api.models);
  const { mode, model, setMode, setModel } = useSettings();
  const ollama = models.data?.ollama;
  const providers = models.data?.providers ?? [{ id: "guided", label: "Modo guiado (sin LLM)" }];
  const rag = health.data?.rag;
  const ollamaModels = ollama?.models ?? [];

  // Fragmento: los indicadores y ajustes ocupan la fila superior; los avisos, una fila completa debajo.
  return (
    <>
      <div className="topbar-status">
        <span className="status-line" role="status">
          <span className={`dot ${health.error ? "off" : health.data ? "ok" : ""}`} />
          API {health.error ? "sin conexión" : health.data ? "conectada" : "…"}
        </span>
        <span className="status-line" role="status">
          <span className={`dot ${ollama?.available ? "ok" : "off"}`} />
          Ollama {ollama?.available ? `(${ollamaModels.length} modelos)` : "no disponible"}
        </span>
        <div className="field inline-field">
          <label htmlFor="modo">Respuestas</label>
          <select id="modo" value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
            {providers.map((provider) => (
              <option key={provider.id} value={provider.id}>{provider.label}</option>
            ))}
          </select>
        </div>
        {mode === "ollama" && (
          <div className="field inline-field">
            <label htmlFor="modelo">Modelo local</label>
            <select id="modelo" value={model} onChange={(event) => setModel(event.target.value)}>
              <option value="">Por defecto</option>
              {ollamaModels.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </div>
        )}
      </div>
      {(rag?.method === "bm25" || (mode !== "guided" && mode !== "ollama")) && (
        <div className="topbar-notes">
          {rag?.method === "bm25" && (
            <p className="notice warn small" role="alert">
              RAG en modo BM25: {rag.fallback_reason}
            </p>
          )}
          {mode !== "guided" && mode !== "ollama" && (
            <p className="hint">Los modelos en la nube solo reciben hechos minimizados y fragmentos normativos.</p>
          )}
        </div>
      )}
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const health = useApi(api.health);
  const development = health.data?.environment === "development";
  return (
    <div className="shell">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand"><Icon name="shield" /> Agente de Derechos DSAR</div>
          <StatusPanel />
          <nav className="nav" aria-label="Navegación principal">
            {NAV.filter((item) => !item.development || development).map((item) => (
              <Link key={item.href} href={item.href} aria-current={isCurrent(pathname, item.href) ? "page" : undefined}>
                <Icon name={item.icon} /> {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="main" id="contenido" tabIndex={-1}>{children}</main>
      <footer className="footer">
        <p className="hint">Demostración académica con datos sintéticos. No ejecuta cambios; un correo solo sale cuando una persona lo envía. No constituye asesoramiento legal.</p>
      </footer>
    </div>
  );
}
