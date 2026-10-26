// Etiquetas en español de valores que la API devuelve como códigos.
const IDENTITY: Record<string, string> = { verified: "verificada", pending: "pendiente" };

export function identityLabel(status: string): string {
  return IDENTITY[status] ?? status;
}
