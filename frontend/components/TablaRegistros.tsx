import type { RecordItem } from "@/lib/api";

import { CamposRedactados } from "./CamposRedactados";

export function TablaRegistros({ records, identityStatus }: { records: RecordItem[]; identityStatus: string }) {
  if (records.length === 0) {
    return (
      <div data-testid="registros-vacios">
        <table>
          <caption className="sr-only">Registros localizados</caption>
          <thead><tr><th scope="col">Sistema</th><th scope="col">Registro</th><th scope="col">Datos</th></tr></thead>
          <tbody><tr><td colSpan={3} className="muted">Sin registros.</td></tr></tbody>
        </table>
        <p className="muted small">
          {identityStatus !== "verified"
            ? "La búsqueda de datos no se inició: la identidad no está verificada."
            : "No se localizaron registros para el identificador en las fuentes consultadas."}
        </p>
      </div>
    );
  }
  return (
    <table data-testid="tabla-registros">
      <caption className="sr-only">Registros localizados</caption>
      <thead>
        <tr><th scope="col">Sistema</th><th scope="col">Registro</th><th scope="col">Categoría</th><th scope="col">Datos preparados</th></tr>
      </thead>
      <tbody>
        {records.map((record) => (
          <tr key={`${record.source_system}/${record.record_id}`}>
            <td><code>{record.source_system}</code></td>
            <td><code>{record.record_id}</code></td>
            <td>{record.category} {record.sensitive && <span className="badge warn">Sensible</span>}</td>
            <td>
              <dl className="kv small">
                {Object.entries(record.data).map(([field, value]) => (
                  <div key={field} style={{ display: "contents" }}>
                    <dt>{field}</dt><dd>{typeof value === "string" ? value : JSON.stringify(value)}</dd>
                  </div>
                ))}
              </dl>
              <CamposRedactados redacted={record.redacted_fields} confidential={record.confidential_fields ?? []} />
              {record.restrictions.map((item) => <div key={item} className="small badge warn">{item}</div>)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
