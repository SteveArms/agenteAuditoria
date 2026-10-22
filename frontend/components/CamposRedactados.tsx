export function CamposRedactados({ redacted, confidential }: { redacted: string[]; confidential: string[] }) {
  const third = redacted.filter((field) => !confidential.includes(field));
  if (redacted.length === 0) return null;
  return (
    <div className="stack tags" data-testid="campos-redactados">
      {third.length > 0 && (
        <div className="row tags">
          <span className="small muted">Campos de terceros retirados</span>
          {third.map((field) => <span key={field} className="badge danger"><code>{field}</code></span>)}
        </div>
      )}
      {confidential.length > 0 && (
        <div className="row tags">
          <span className="small muted">Confidenciales por política interna</span>
          {confidential.map((field) => <span key={field} className="badge neutral"><code>{field}</code></span>)}
        </div>
      )}
    </div>
  );
}
