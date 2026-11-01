"""Esquemas Pydantic de la API: validan la forma de la entrada y documentan las respuestas."""

from __future__ import annotations

from datetime import date
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field

from dsar.services.errors import CASE_ID_PATTERN

Right = Literal["information", "access", "portability", "rectification", "erasure", "objection"]
Mode = Literal["guided", "ollama", "gemini", "claude_code"]
Decision = Literal["APPROVED", "REJECTED", "CANCELLED"]
ReviewOption = Literal["Observado", "Borrador revisado"]
ShortText = Annotated[str, Field(min_length=1, max_length=200)]
LongText = Annotated[str, Field(min_length=1, max_length=2000)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Output(BaseModel):
    model_config = ConfigDict(extra="allow")


# --- Entradas ---

class IdentityIn(Input):
    status: Literal["verified", "pending"]
    method: str = Field(default="declaración de verificación externa", max_length=200)
    reference: str = Field(default="sin-referencia", max_length=200)


class CaseCreate(Input):
    principal_id: str = Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9._-]+$")
    request_types: list[Right] = Field(min_length=1, max_length=6)
    policy_id: str = Field(min_length=1, max_length=50)
    received_at: date
    identity_verification: IdentityIn
    request_text: str = Field(default="", max_length=2000)


class HistoryTurn(Input):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=2000)


class ChatRequest(Input):
    question: LongText
    case_id: str | None = None
    mode: Mode = "guided"
    model: str | None = Field(default=None, max_length=100)
    history: list[HistoryTurn] = Field(default_factory=list, max_length=20)


class DraftRequest(Input):
    mode: Mode = "guided"
    model: str | None = Field(default=None, max_length=100)
    letter: bool = Field(default=False, description="En modo guiado, añade la carta al titular que redacta el motor")


class WarningsRequest(Input):
    text: str = Field(max_length=200_000)


class ReviewRequest(Input):
    reviewer: ShortText
    note: LongText
    decision: ReviewOption


class DecisionRequest(Input):
    reviewer: ShortText
    decision: Decision
    note: LongText


class IdentityVerificationRequest(Input):
    reviewer: ShortText
    method: ShortText
    reference: str = Field(default="", max_length=200)


class TriageConfirm(Input):
    reviewer: ShortText
    request_types: list[Right] = Field(min_length=1, max_length=6)
    subject_email: str = Field(min_length=3, max_length=254)


class TriageDiscard(Input):
    reviewer: ShortText
    reason: LongText


class MailSimulation(Input):
    sender: str = Field(default="titular.demo@example.test", min_length=3, max_length=254)
    subject: str = Field(default="Solicitud de derechos", max_length=300)
    body: str = Field(min_length=1, max_length=4000)


class MailReopen(Input):
    reviewer: ShortText
    ids: list[int] = Field(min_length=1, max_length=200)


class MailDemo(Input):
    count: int = Field(default=50, ge=1, le=500)
    seed: int | None = Field(default=None, ge=0)


class MailSync(Input):
    limit: int = Field(default=10, ge=1, le=200)


class OutboxCreate(Input):
    case_id: str = Field(pattern=CASE_ID_PATTERN)
    kind: Literal["identidad", "subsanacion", "respuesta"]
    to_address: str | None = Field(default=None, max_length=254)
    missing: str | None = Field(default=None, max_length=500)


class OutboxEdit(Input):
    reviewer: ShortText
    subject: ShortText
    body: str = Field(min_length=1, max_length=20_000)


class OutboxSend(Input):
    reviewer: ShortText


class ResumeRequest(Input):
    reviewer: ShortText
    note: LongText


class ExtensionRequest(Input):
    right: Right
    reason: LongText
    reviewer: ShortText
    days: int | None = Field(default=None, ge=1, le=60)


class ExtensionOptions(BaseModel):
    right: str
    day_type: str
    current_days: int
    current_deadline_at: str
    legal_days: int
    communicate_before: str | None = None
    legal_ceiling_at: str | None = None
    max_days: int
    proposed_days: int
    days: int | None = None
    new_deadline_at: str | None = None
    allowed: bool
    reason: str | None = None


class ExportRequest(Input):
    draft: str = Field(max_length=200_000)
    conversation: list[dict[str, Any]] = Field(default_factory=list, max_length=200)


class OrgPolicyUpdate(Input):
    policy: dict[str, Any]
    text: str | None = Field(default=None, max_length=50_000)


# --- Salidas ---

class ErrorBody(BaseModel):
    codigo: str
    mensaje: str
    detalles: list[dict[str, Any]] | None = None


class ErrorResponse(BaseModel):
    error: ErrorBody


class Deadline(Output):
    days: int
    day_type: Literal["business", "calendar"]
    deadline_at: str
    legal_basis: str | None = None
    legal_days: int | None = None
    legal_deadline_at: str | None = None
    source: str | None = None
    extended: bool | None = None
    extension: dict[str, Any] | None = None
    suspended_days: int | None = None


class Record(Output):
    record_id: str
    source_system: str
    category: str
    sensitive: bool
    data: dict[str, Any]
    redacted_fields: list[str]
    confidential_fields: list[str] = Field(default_factory=list)
    restrictions: list[str]


class Hitl(Output):
    required: bool
    reasons: list[str]
    approver: str


class ProposedAction(Output):
    type: Right
    description: str
    executed: Literal[False]


class AuditEvent(Output):
    sequence: int
    state: str
    description: str


class RagChunk(Output):
    rank: int
    score: float
    chunk_id: str
    source: str
    section: str
    sha256: str
    excerpt: str
    similarity: float | None = None
    relevance: Literal["alta", "media", "baja"] | None = None


class RagContext(Output):
    enabled: bool
    method: str
    query: str
    retrieval_method: str | None = None
    requested_method: str | None = None
    fallback_reason: str | None = None
    embedding_model: str | None = None
    retrieved_chunks: list[RagChunk]


class HumanDecision(Output):
    reviewer: str
    decision: Decision
    note: str
    at: str
    approver_required: str | None = None


class HandoffSummary(Output):
    to_agent: str
    control_ref: str
    action: str
    sha256: str


class CasePackage(Output):
    case_id: str
    principal_id: str
    request_type: Right
    request_types: list[Right]
    received_at: str
    status: str
    policy: dict[str, Any]
    deadlines: dict[str, Deadline]
    deadline_at: str
    organization: dict[str, Any] | None
    identity_verification: dict[str, Any]
    discovered_records: list[Record]
    source_systems: list[str]
    coverage: dict[str, Any] | None = None
    hitl: Hitl
    proposed_action: ProposedAction
    proposed_actions: list[ProposedAction]
    audit_trail: list[AuditEvent]
    source_hashes: dict[str, str]
    rag: RagContext
    generated_at: str
    disclaimer: str
    skill_applied: dict[str, Any] | None = None
    human_decision: HumanDecision | None = None
    human_reviews: list[dict[str, Any]] | None = None
    handoffs: list[HandoffSummary] | None = None
    suspension: dict[str, Any] | None = None
    suspensions: list[dict[str, Any]] | None = None


class AppliedControl(BaseModel):
    control: str
    title: str
    reason: str


class CaseCreated(BaseModel):
    case: CasePackage
    draft: str


class CaseRow(BaseModel):
    case_id: str
    status: str
    request_types: list[str]
    policy_id: str
    org_version: str | None
    deadline_at: str
    approver: str | None
    updated_at: str
    open: bool = True
    origin: Literal["API", "MCP", "EMAIL"] = "API"


class DraftResponse(BaseModel):
    case_id: str
    draft: str
    warnings: list[str]
    llm_call: dict[str, Any] | None


class WarningsResponse(BaseModel):
    warnings: list[str]


class Handoff(Output):
    case_ref: str | None = None
    case_id: str | None = None
    from_agent: str | None = None
    to_agent: str
    control_ref: str
    action: str
    payload: dict[str, Any]
    requires_hitl: bool
    sha256: str
    created_at: str
    status: str | None = None


class DecisionResponse(BaseModel):
    case: CasePackage
    handoffs: list[Handoff]


class ExportResponse(BaseModel):
    case_id: str
    folder: str
    files: list[str]
    warnings: list[str]


class ChatResponse(BaseModel):
    question: str
    answer: str
    mode: str
    scope: str
    scope_basis: str
    evasion_category: str | None
    redirect: str | None
    task: str | None
    sources: list[RagChunk]
    rag: dict[str, Any] | None
    model: str | None
    computed_deadlines: dict[str, Any] | None
    llm_call: dict[str, Any] | None
    warnings: list[str]
    draft: str | None


class DeadlinesResponse(Output):
    policy_id: str
    request_types: list[str]
    received_at: str
    counted_from: str
    day_type: str
    deadlines: dict[str, Deadline]
    deadline_at: str
    organization_applied: bool
    warnings: list[str]
    disclaimer: str


class SearchResponse(Output):
    enabled: bool
    method: str
    retrieval_method: str
    fallback_reason: str | None
    embedding_model: str
    query: str
    retrieved_chunks: list[RagChunk]


class OrgPolicyResponse(BaseModel):
    policy: dict[str, Any] | None
    text: str | None
    sha256: str | None
    history: list[str]


class RagStatus(BaseModel):
    method: Literal["hybrid", "bm25"]
    fallback_reason: str | None


class MailStatus(BaseModel):
    source: Literal["folder", "imap"]
    send_enabled: bool


class HealthResponse(BaseModel):
    status: str
    version: str
    environment: str
    now: str
    mail: MailStatus
    rag: RagStatus


class ProviderOption(BaseModel):
    id: str
    label: str
    cloud: bool
    default_model: str | None


class OllamaStatus(BaseModel):
    available: bool
    models: list[str]
    reason: str | None


class ModelsResponse(BaseModel):
    providers: list[ProviderOption]
    ollama: OllamaStatus


class DemoCase(BaseModel):
    id: str
    title: str
    request_types: list[Right]
    principal_id: str
    verified: bool
    policy_id: str
    request_text: str
    expected: str
    lesson: str


class RightOption(BaseModel):
    id: Right
    label: str


class ProfileOption(BaseModel):
    id: str
    label: str
    jurisdiction: str
    day_type: Literal["business", "calendar"]
    day_type_label: str
    supported_rights: list[Right]
    extension: bool
    legal_days: dict[str, int | None]


class StateOption(BaseModel):
    id: str
    label: str
    human_only: bool


class CatalogResponse(BaseModel):
    demo_cases: list[DemoCase]
    rights: list[RightOption]
    profiles: list[ProfileOption]
    states: list[StateOption]
    quick_questions: list[str]
    review_options: list[ReviewOption]


class SkillResponse(BaseModel):
    name: str
    path: str
    sha256: str


class LlmCall(Output):
    provider: str
    prompt_sha256: str
    ok: bool
    at: str
    case_id: str | None = None
    task: str | None = None
    model: str | None = None
    latency_s: float | None = None
    error: str | None = None


MailState = Literal["recibido", "en_analisis", "registrado", "triaje", "descartado", "asociado"]


class InboundRow(BaseModel):
    id: int
    message_id: str
    sender: str
    subject: str
    received_at: str
    status: MailState
    reason: str | None = None
    case_id: str | None = None
    attempts: int
    analysis_s: float | None = None
    decided_by: str | None = None
    updated_at: str


class InboundMessage(InboundRow):
    body: str
    in_reply_to: str | None = None
    attachments: list[dict[str, Any]]
    proposal: dict[str, Any] | None = None


class MailSummary(BaseModel):
    recibido: int
    en_analisis: int
    registrado: int
    triaje: int
    descartado: int
    asociado: int


class MailSyncResponse(BaseModel):
    fetched: dict[str, int]
    processed: dict[str, int]
    pending: int


class MailSimulationResponse(BaseModel):
    status: str
    pending: int


class OutboxItem(BaseModel):
    id: int
    case_id: str
    kind: Literal["identidad", "subsanacion", "respuesta"]
    to_address: str
    subject: str
    body: str
    status: Literal["borrador", "enviado", "descartado"]
    in_reply_to: str | None = None
    message_id: str | None = None
    sha256: str | None = None
    decided_by: str | None = None
    reason: str | None = None
    sent_at: str | None = None
    created_at: str
    updated_at: str
    warnings: list[str] = Field(default_factory=list)


class MailDemoResponse(BaseModel):
    seed: int
    queued: dict[str, int]
    pending: int


class CountItem(BaseModel):
    key: str
    count: int


class DeadlineIndicators(BaseModel):
    open: int
    on_time: int
    due_soon: int
    overdue: int
    decided: int
    decided_within: int
    within_pct: float | None
    avg_resolution_days: float | None
    extensions: int
    suspensions: int


class HitlIndicators(BaseModel):
    verified: int
    required: int
    required_pct: float | None
    top_reasons: list[CountItem]
    decisions: list[CountItem]


class IdentityIndicators(BaseModel):
    pending: int
    avg_age_days: float | None


class MailIndicators(BaseModel):
    by_status: list[CountItem]
    auto_registered: int
    triage_registered: int
    model_confirmed: int
    model_corrected: int
    discard_reasons: list[CountItem]
    avg_analysis_s: float | None


class OutboxIndicators(BaseModel):
    drafts: int
    sent: int
    discarded: int


class LlmIndicators(BaseModel):
    calls: int
    errors: int
    avg_latency_s: float | None
    by_task: list[CountItem]


class Indicators(BaseModel):
    as_of: str
    cases_total: int
    by_status: list[CountItem]
    by_right: list[CountItem]
    by_origin: list[CountItem]
    by_week: list[CountItem]
    deadlines: DeadlineIndicators
    hitl: HitlIndicators
    identity: IdentityIndicators
    mail: MailIndicators
    outbox: OutboxIndicators
    llm: LlmIndicators
