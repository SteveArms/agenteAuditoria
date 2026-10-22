import type { RecordItem } from "@/lib/api";

import { CamposRedactados } from "./CamposRedactados";

function display(value: unknown): string {
  return typeof value === "string" ? value : JSON.stringify(value);
}

export function TablaRegistros({ records, identityStatus }: { records: RecordItem[]; identityStatus: string }) {
  if (records.length === 0) {
    return (
      <div className="empty-state" data-testid="registros-vacios">
        <p className="empty-title">Sin registros</p>
        <p className="muted small">
          {identityStatus !== "verified"
            ? "La búsqueda de datos no se inició: la identidad no está verificada."
            : "No se localizaron registros para el identificador en las fuentes consultadas."}
        </p>
      </div>
    );
  }
  return (
    <ul className="record-list" data-testid="tabla-registros" aria-label="Registros localizados">
      {records.map((record) => (
        <li key={`${record.source_system}/${record.record_id}`} className="record">
          <div className="record-head">
            <span className="record-id"><code>{record.source_system}</code> / <code>{record.record_id}</code></span>
            <span className="badge neutral">{record.category}</span>
            {record.sensitive && <span className="badge warn">Sensible</span>}
          </div>
          <dl className="record-fields">
            {Object.entries(record.data).map(([field, value]) => (
              <div key={field} className="record-field">
                <dt>{field}</dt><dd>{display(value)}</dd>
              </div>
            ))}
          </dl>
          <CamposRedactados redacted={record.redacted_fields} confidential={record.confidential_fields ?? []} />
          {record.restrictions.length > 0 && (
            <div className="row tags">
              {record.restrictions.map((item) => <span key={item} className="badge warn">{item}</span>)}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
