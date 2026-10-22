export function CamposRedactados({ redacted, confidential }: { redacted: string[]; confidential: string[] }) {
  const third = redacted.filter((field) => !confidential.includes(field));
  if (redacted.length === 0) return null;
  return (
    <div className="small" data-testid="campos-redactados">
      {third.length > 0 && <div>Campos de terceros retirados: <code>{third.join(", ")}</code></div>}
      {confidential.length > 0 && <div>Confidenciales por política interna: <code>{confidential.join(", ")}</code></div>}
    </div>
  );
}
