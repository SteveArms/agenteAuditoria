// Etiquetas en español de valores que la API devuelve como códigos.
const IDENTITY: Record<string, string> = { verified: "verificada", pending: "pendiente" };

export function identityLabel(status: string): string {
  return IDENTITY[status] ?? status;
}

const MAIL_STATES: Record<string, string> = {
  recibido: "En cola",
  en_analisis: "En análisis",
  registrado: "Registrado",
  triaje: "En triaje",
  descartado: "Descartado",
  asociado: "Respuesta del titular",
};
const OUTBOX_KINDS: Record<string, string> = {
  identidad: "Verificación de identidad",
  subsanacion: "Información pendiente",
  respuesta: "Respuesta al titular",
};
const OUTBOX_STATES: Record<string, string> = { borrador: "Borrador", enviado: "Enviado", descartado: "Descartado" };
const ORIGINS: Record<string, string> = { API: "Formulario", MCP: "Otro agente (MCP)", EMAIL: "Correo" };

export const mailStateLabel = (status: string): string => MAIL_STATES[status] ?? status;
export const outboxKindLabel = (kind: string): string => OUTBOX_KINDS[kind] ?? kind;
export const outboxStateLabel = (status: string): string => OUTBOX_STATES[status] ?? status;
export const originLabel = (origin: string): string => ORIGINS[origin] ?? origin;

/** Canal de entrada según el identificador que asigna el backend (DSAR-<origen>-…). */
export function originOf(caseId: string): string {
  return caseId.split("-")[1] ?? "";
}
