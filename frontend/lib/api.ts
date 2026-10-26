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
  502: "El modelo de lenguaje no respondió.",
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
};

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  if (error instanceof Error) return error.message;
  return "Error desconocido.";
}
