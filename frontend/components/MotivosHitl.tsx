import type { CasePackage } from "@/lib/api";

// El estado (p. ej. «Requiere aprobación humana») ya figura en la cabecera del expediente.
export function MotivosHitl({ hitl }: { hitl: CasePackage["hitl"] }) {
  return (
    <div className="stack" data-testid="motivos-hitl">
      <p className="small muted" style={{ margin: 0 }}>Aprobador designado: <strong className="text-ink">{hitl.approver}</strong></p>
      {hitl.reasons.length > 0 && (
        <ul className="reasons">{hitl.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      )}
    </div>
  );
}
