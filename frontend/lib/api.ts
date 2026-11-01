// Cliente de la API del Agente DSAR. Solo transporta datos: ninguna regla de negocio vive aquí.
import type { components } from "./api-types";

type Schemas = components["schemas"];
export type CasePackage = Schemas["CasePackage"];
export type CaseCreate = Schemas["CaseCreate"];
export type CaseCreated = Schemas["CaseCreated"];
export type CaseRow = Schemas["CaseRow"];
export type Catalog = Schemas["CatalogResponse"];
export type ChatRequest = Schemas["ChatRequest"];
export type ChatResponse = Schemas["ChatResponse"];
export type Deadline = Schemas["Deadline"];
export type DeadlinesResponse = Schemas["DeadlinesResponse"];
export type DecisionRequest = Schemas["DecisionRequest"];
export type DecisionResponse = Schemas["DecisionResponse"];
export type DraftResponse = Schemas["DraftResponse"];
export type ExportResponse = Schemas["ExportResponse"];
export type ExtensionRequest = Schemas["ExtensionRequest"];
export type ExtensionOptions = Schemas["ExtensionOptions"];
export type Handoff = Schemas["Handoff"];
export type Health = Schemas["HealthResponse"];
export type LlmCall = Schemas["LlmCall"];
export type Models = Schemas["ModelsResponse"];
export type OrgPolicy = Schemas["OrgPolicyResponse"];
export type RagChunk = Schemas["RagChunk"];
export type RecordItem = Schemas["Record"];
export type ReviewRequest = Schemas["ReviewRequest"];
export type SearchResponse = Schemas["SearchResponse"];
export type AppliedControl = Schemas["AppliedControl"];
export type Skill = Schemas["SkillResponse"];
export type Mode = ChatRequest["mode"];
export type HistoryTurn = Schemas["HistoryTurn"];
export type InboundRow = Schemas["InboundRow"];
export type InboundMessage = Schemas["InboundMessage"];
export type MailSummary = Schemas["MailSummary"];
export type MailSyncResponse = Schemas["MailSyncResponse"];
export type MailState = InboundRow["status"];
export type OutboxItem = Schemas["OutboxItem"];
export type OutboxKind = OutboxItem["kind"];
export type Indicators = Schemas["Indicators"];
export type CountItem = Schemas["CountItem"];

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000").replace(/\/$/, "");

/** Error devuelto por la API con su código y mensaje en español. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const STATUS_MESSAGES: Record<number, string> = {
  404: "No se encontró el recurso pedido.",
  409: "La operación no está permitida en el estado actual del expediente.",
  422: "Los datos enviados no son válidos.",
  502: "El modelo de lenguaje o el servidor de correo no respondió.",
  500: "Error interno del servidor.",
};

async function toError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as { error?: { codigo?: string; mensaje?: string } };
    if (body.error?.mensaje) {
      return new ApiError(response.status, body.error.codigo ?? "error", body.error.mensaje);
    }
  } catch {
    // Respuesta sin JSON: se usa el mensaje genérico del código HTTP.
  }
  return new ApiError(response.status, "error", STATUS_MESSAGES[response.status] ?? `Error HTTP ${response.status}.`);
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: init?.body ? { "Content-Type": "application/json", ...init.headers } : init?.headers,
      cache: "no-store",
    });
  } catch {
    throw new ApiError(0, "sin_conexion", `No se pudo conectar con la API en ${API_URL}. ¿Está iniciado el backend?`);
  }
  if (!response.ok) {
    throw await toError(response);
  }
  return (await response.json()) as T;
}

const post = <T>(path: string, body: unknown) => request<T>(path, { method: "POST", body: JSON.stringify(body) });
const put = <T>(path: string, body: unknown) => request<T>(path, { method: "PUT", body: JSON.stringify(body) });
const caseUrl = (id: string) => `/api/casos/${encodeURIComponent(id)}`;
const query = (params: Record<string, string | undefined>) => {
  const entries = Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1]));
  return entries.length ? `?${new URLSearchParams(entries).toString()}` : "";
};

export const api = {
  health: () => request<Health>("/api/sistema/salud"),
  models: () => request<Models>("/api/sistema/modelos"),
  catalog: () => request<Catalog>("/api/catalogo"),
  createCase: (body: CaseCreate) => post<CaseCreated>("/api/casos", body),
  listCases: (status?: string) => request<CaseRow[]>(`/api/casos${status ? `?estado=${encodeURIComponent(status)}` : ""}`),
  getCase: (id: string) => request<CasePackage>(caseUrl(id)),
  controls: (id: string) => request<AppliedControl[]>(`${caseUrl(id)}/controles`),
  // `letter`: en modo guiado, el motor añade su carta al titular (sin LLM).
  draft: (id: string, mode: Mode, model?: string | null, letter = false) =>
    post<DraftResponse>(`${caseUrl(id)}/borrador`, { mode, model: model ?? null, letter }),
  draftWarnings: (text: string) => post<{ warnings: string[] }>("/api/borradores/avisos", { text }),
  review: (id: string, body: ReviewRequest) => post<CasePackage>(`${caseUrl(id)}/revision`, body),
  decide: (id: string, body: DecisionRequest) => post<DecisionResponse>(`${caseUrl(id)}/decision`, body),
  extend: (id: string, body: ExtensionRequest) => post<CasePackage>(`${caseUrl(id)}/prorroga`, body),
  extensionOptions: (id: string, right: string, days?: number) =>
    request<ExtensionOptions>(`${caseUrl(id)}/prorroga/opciones?derecho=${encodeURIComponent(right)}${days ? `&dias=${days}` : ""}`),
  exportCase: (id: string, draft: string, conversation: Record<string, unknown>[]) =>
    post<ExportResponse>(`${caseUrl(id)}/exportar`, { draft, conversation }),
  chat: (body: ChatRequest) => post<ChatResponse>("/api/chat", body),
  deadlines: (rights: string[], received: string, profile?: string) =>
    request<DeadlinesResponse>(
      `/api/plazos?derechos=${encodeURIComponent(rights.join(","))}&recepcion=${encodeURIComponent(received)}` +
        (profile ? `&perfil=${encodeURIComponent(profile)}` : ""),
    ),
  search: (query: string, topK = 3) =>
    request<SearchResponse>(`/api/rag/buscar?q=${encodeURIComponent(query)}&top_k=${topK}`),
  orgPolicy: () => request<OrgPolicy>("/api/organizacion/politica"),
  saveOrgPolicy: (policy: Record<string, unknown>, text?: string | null) =>
    put<OrgPolicy>("/api/organizacion/politica", { policy, text: text ?? null }),
  llmLog: (limit = 50) => request<LlmCall[]>(`/api/auditoria/llm?limite=${limit}`),
  skill: () => request<Skill>("/api/auditoria/skill"),
  handoffs: (caseId?: string) =>
    request<Handoff[]>(`/api/handoffs${caseId ? `?caso=${encodeURIComponent(caseId)}` : ""}`),
  resume: (id: string, body: { reviewer: string; note: string }) => post<CasePackage>(`${caseUrl(id)}/reanudar`, body),
  verifyIdentity: (id: string, body: { reviewer: string; method: string; reference?: string }) =>
    post<CaseCreated>(`${caseUrl(id)}/identidad`, body),
  listInbound: (status?: MailState, caseId?: string) =>
    request<InboundRow[]>(`/api/correos${query({ estado: status, caso: caseId })}`),
  inbound: (id: number) => request<InboundMessage>(`/api/correos/${id}`),
  inboundSummary: () => request<MailSummary>("/api/correos/resumen"),
  syncMail: (limit = 20) => post<MailSyncResponse>("/api/correos/sincronizar", { limit }),
  indicators: () => request<Indicators>("/api/indicadores"),
  reopenInbound: (ids: number[], reviewer: string) => post<InboundMessage[]>("/api/correos/reabrir", { ids, reviewer }),
  loadDemoMail: (count = 50) => post<{ seed: number; queued: Record<string, number>; pending: number }>("/api/correos/demo", { count }),
  simulateMail: (body: { sender: string; subject: string; body: string }) =>
    post<{ status: string; pending: number }>("/api/correos/simular", body),
  confirmInbound: (id: number, body: { reviewer: string; request_types: string[]; subject_email: string }) =>
    post<InboundMessage>(`/api/correos/${id}/confirmar`, body),
  discardInbound: (id: number, body: { reviewer: string; reason: string }) =>
    post<InboundMessage>(`/api/correos/${id}/descartar`, body),
  listOutbox: (status?: OutboxItem["status"], caseId?: string) =>
    request<OutboxItem[]>(`/api/salida${query({ estado: status, caso: caseId })}`),
  outbox: (id: number) => request<OutboxItem>(`/api/salida/${id}`),
  prepareOutbox: (body: { case_id: string; kind: OutboxKind; missing?: string }) => post<OutboxItem>("/api/salida", body),
  editOutbox: (id: number, body: { reviewer: string; subject: string; body: string }) =>
    put<OutboxItem>(`/api/salida/${id}`, body),
  sendOutbox: (id: number, reviewer: string) => post<OutboxItem>(`/api/salida/${id}/enviar`, { reviewer }),
  discardOutbox: (id: number, body: { reviewer: string; reason: string }) =>
    post<OutboxItem>(`/api/salida/${id}/descartar`, body),
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Error desconocido.";
}
