import type { CasePackage } from "@/lib/api";

export function MotivosHitl({ hitl }: { hitl: CasePackage["hitl"] }) {
  return (
    <div className="stack" data-testid="motivos-hitl">
      <p>
        {hitl.required ? <span className="badge warn">Requiere aprobación humana</span> : <span className="badge">Revisión ordinaria</span>}{" "}
        Aprobador designado: <strong>{hitl.approver}</strong>
      </p>
      {hitl.reasons.length > 0 && (
        <ul>{hitl.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      )}
    </div>
  );
}
