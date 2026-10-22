import type { ReactNode } from "react";

type Kind = "error" | "warn" | "info" | "ok";

export function Notice({ kind = "info", children }: { kind?: Kind; children: ReactNode }) {
  return (
    <div className={`notice ${kind}`} role={kind === "error" || kind === "warn" ? "alert" : "status"}>
      {children}
    </div>
  );
}

export function Loading({ what = "datos" }: { what?: string }) {
  return <p className="muted" role="status">Cargando {what}…</p>;
}
