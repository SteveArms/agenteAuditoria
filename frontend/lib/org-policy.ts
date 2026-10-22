// Formulario de la política de la organización. Solo presenta y ayuda a rellenar: la validación que
// cuenta (la política nunca alarga un plazo legal) la hace dsar.core al guardar.

export const OVERRIDE_APPROVERS = ["rectification", "erasure", "objection"] as const;
const LISTS = ["always_confidential_fields", "systems_to_query", "channels", "identity_methods"] as const;
const KNOWN = new Set<string>([
  "org_id", "name", "version", "effective_date", "legal_profile", "internal_response_days_by_right", "approvers", ...LISTS,
]);

export type ListField = (typeof LISTS)[number];
export type OverrideRight = (typeof OVERRIDE_APPROVERS)[number];

export interface PolicyForm {
  org_id: string;
  name: string;
  version: string;
  effective_date: string;
  legal_profile: string;
  /** Plazo interno por derecho como texto del campo; vacío = se usa el plazo legal. */
  deadlines: Record<string, string>;
  approvers: { default: string } & Record<OverrideRight, string>;
  lists: Record<ListField, string[]>;
  /** Campos que el formulario no edita: se conservan al guardar. */
  extra: Record<string, unknown>;
  extraApprovers: Record<string, string>;
}

/** Datos del perfil legal que necesita el formulario (de /api/catalogo). */
export interface LegalProfile {
  id: string;
  label: string;
  day_type_label: string;
  supported_rights: string[];
  legal_days_by_right: Record<string, number>;
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function toForm(policy: Record<string, unknown> | null): PolicyForm {
  const source = policy ?? {};
  const days = record(source.internal_response_days_by_right);
  const approvers = record(source.approvers);
  const extraApprovers = Object.fromEntries(Object.entries(approvers)
    .filter(([key]) => key !== "default" && !(OVERRIDE_APPROVERS as readonly string[]).includes(key))
    .map(([key, value]) => [key, text(value)]));
  return {
    org_id: text(source.org_id),
    name: text(source.name),
    version: text(source.version),
    effective_date: text(source.effective_date),
    legal_profile: text(source.legal_profile),
    deadlines: Object.fromEntries(Object.entries(days).map(([right, value]) => [right, String(value)])),
    approvers: {
      default: text(approvers.default),
      rectification: text(approvers.rectification),
      erasure: text(approvers.erasure),
      objection: text(approvers.objection),
    },
    lists: Object.fromEntries(LISTS.map((field) => [field, strings(source[field])])) as Record<ListField, string[]>,
    extra: Object.fromEntries(Object.entries(source).filter(([key]) => !KNOWN.has(key))),
    extraApprovers,
  };
}

export function fromForm(form: PolicyForm): Record<string, unknown> {
  const deadlines = Object.fromEntries(Object.entries(form.deadlines)
    .filter(([, value]) => value.trim() !== "")
    .map(([right, value]) => [right, Number(value)]));
  const overrides = Object.fromEntries(OVERRIDE_APPROVERS
    .map((right) => [right, form.approvers[right].trim()] as const)
    .filter(([, value]) => value));
  return {
    org_id: form.org_id,
    name: form.name.trim(),
    version: form.version.trim(),
    ...(form.effective_date ? { effective_date: form.effective_date } : {}),
    legal_profile: form.legal_profile,
    internal_response_days_by_right: deadlines,
    approvers: { default: form.approvers.default.trim(), ...overrides, ...form.extraApprovers },
    ...Object.fromEntries(LISTS.map((field) => [field, form.lists[field]])),
    ...form.extra,
  };
}

/** Errores por identificador de campo, en el orden en que aparecen en pantalla. */
export function validateForm(form: PolicyForm, profile: LegalProfile | undefined): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!form.name.trim()) errors["org-name"] = "Escribe el nombre de la organización.";
  if (!form.version.trim()) errors["org-version"] = "Indica la versión de la política.";
  if (!profile) errors["org-profile"] = "Elige un perfil legal.";
  for (const [right, value] of Object.entries(form.deadlines)) {
    if (!value.trim()) continue;
    const days = Number(value);
    const legal = profile?.legal_days_by_right[right];
    if (!Number.isInteger(days) || days < 1) errors[`plazo-${right}`] = "Escribe un número entero de días, desde 1.";
    else if (profile && legal === undefined) errors[`plazo-${right}`] = "El perfil legal elegido no admite este derecho.";
    else if (legal !== undefined && days > legal) errors[`plazo-${right}`] = `Supera el plazo legal (${legal} ${profile?.day_type_label}).`;
  }
  if (!form.approvers.default.trim()) errors["aprobador-default"] = "Indica quién aprueba por defecto.";
  return errors;
}

export type DeadlineStatus = { kind: "error" | "ok" | "neutral"; text: string };

/** Lectura del plazo interno frente al legal, para la columna de estado. */
export function deadlineStatus(value: string, legal: number | undefined, error?: string): DeadlineStatus {
  if (error) return { kind: "error", text: error };
  if (!value.trim() || legal === undefined) return { kind: "neutral", text: "Usa el plazo legal" };
  const gap = legal - Number(value);
  if (gap === 0) return { kind: "neutral", text: "Igual que la ley" };
  return { kind: "ok", text: `${gap} ${gap === 1 ? "día" : "días"} antes que la ley` };
}

export type HistoryEntry = { stamp: string; date: string; parts: string[] };

/** Agrupa los archivos archivados («20261022T052427Z-politica-organizacion.json») por momento de guardado. */
export function parseHistory(files: string[]): HistoryEntry[] {
  const groups = new Map<string, Set<string>>();
  for (const file of files) {
    const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z-(.+)$/.exec(file);
    if (!match) continue;
    const [, year, month, day, hour, minute, second, name] = match;
    const stamp = `${year}-${month}-${day} ${hour}:${minute}:${second} UTC`;
    const part = name?.endsWith(".md") ? "Procedimiento" : "Reglas";
    groups.set(stamp, (groups.get(stamp) ?? new Set()).add(part));
  }
  return [...groups.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([stamp, parts]) => ({ stamp, date: stamp, parts: [...parts].sort((a, b) => b.localeCompare(a)) }));
}
