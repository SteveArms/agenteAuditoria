// Ayudantes de Playwright que preparan datos por la API o el buzón, sin pantallas de demostración.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { Page } from "@playwright/test";

import type { Catalog } from "../lib/api";
import { demoRequest } from "../lib/requests";
import { localDate } from "../lib/time";

const API = "http://127.0.0.1:8000";
// La misma carpeta que scripts/e2e-backend.mjs da a la API como buzón (DSAR_MAIL_INBOX_DIR).
const INBOX = join(process.cwd(), ".e2e-data", "entrada");

/** Registra un caso de ejemplo del catálogo con la recepción de hoy y abre su expediente. */
export async function loadDemo(page: Page, id: string): Promise<string> {
  const catalog = (await (await page.request.get(`${API}/api/catalogo`)).json()) as Catalog;
  const demo = catalog.demo_cases.find((item) => item.id === id);
  if (!demo) throw new Error(`No existe el caso de ejemplo ${id}`);
  const { now } = (await (await page.request.get(`${API}/api/sistema/salud`)).json()) as { now: string };
  const response = await page.request.post(`${API}/api/casos`, { data: demoRequest(demo, localDate(now)) });
  const caseId = ((await response.json()) as { case: { case_id: string } }).case.case_id;
  await page.goto(`/casos/${caseId}`);
  return caseId;
}

/** Deja un correo en el buzón de la API, como si hubiera llegado por correo. */
export function deliverMail(subject: string, body: string, sender = "persona@example.test"): void {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const message = [`From: ${sender}`, "To: dsar@example.test", `Subject: ${subject}`, `Date: ${new Date().toUTCString()}`,
                   `Message-ID: <e2e-${id}@example.test>`, "Content-Type: text/plain; charset=utf-8", "", body, ""].join("\r\n");
  mkdirSync(INBOX, { recursive: true });
  writeFileSync(join(INBOX, `e2e-${id}.eml`), message, "utf-8");
}
