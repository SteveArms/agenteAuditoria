import { expect, test, type Page } from "@playwright/test";

// Preguntas puntuales sobre un expediente en modo guiado: la respuesta es directa y sale de los datos del motor.
test.use({ timezoneId: "America/Lima", locale: "es-PE" });

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("console", (message) => {
    if (message.type() === "error") problems.push(message.text());
  });
});

test.afterEach(() => {
  expect(problems, "sin errores de consola").toEqual([]);
});

async function openAssistantWithCase(page: Page): Promise<string> {
  await page.goto("/");
  await page.getByTestId("demo-pe-acceso-y-rectificacion").getByRole("button", { name: "Cargar caso" }).click();
  await page.waitForURL(/\/casos\/DSAR-API-[0-9A-F]{12}$/);
  const caseId = page.url().split("/").pop() ?? "";
  await page.goto("/asistente");
  await page.getByLabel("Expediente de contexto (opcional)").selectOption({ value: caseId });
  return caseId;
}

async function ask(page: Page, question: string) {
  const before = await page.getByTestId("respuesta-asistente").count();
  await page.getByRole("textbox", { name: "Pregunta", exact: true }).fill(question);
  await page.getByRole("button", { name: "Preguntar" }).click();
  await expect(page.getByTestId("respuesta-asistente")).toHaveCount(before + 1);
  return page.getByTestId("respuesta-asistente").last();
}

test("pregunta quién aprueba, la prórroga, los campos retirados y la cobertura del expediente", async ({ page }) => {
  await openAssistantWithCase(page);

  const approver = await ask(page, "¿Quién aprueba este caso?");
  await expect(approver).toContainText("Lo decide Oficial de Datos Personales");
  await expect(approver).toContainText("política de la organización");
  await expect(approver).not.toContainText("motivos");

  const extension = await ask(page, "¿Puedo pedir una prórroga? ¿Cuántos días?");
  await expect(extension).toContainText("una sola vez");
  await expect(extension).toContainText("Acceso: hasta 20 días hábiles");
  await expect(extension).toContainText("Rectificación: hasta 10 días hábiles");
  await expect(extension).toContainText("tope legal");
  await expect(extension).toContainText("art. 71");

  const third = await ask(page, "¿Qué datos de terceros se retiraron?");
  await expect(third).toContainText("manager_email");
  await expect(third).toContainText("internal_risk_score");
  await expect(third).toContainText("nunca sus valores");

  const coverage = await ask(page, "¿Qué hago con hris-demo?");
  await expect(coverage).toHaveAttribute("data-scope", "dsar");
  await expect(coverage).toContainText("Sin registros: hris-demo");
  await expect(coverage).toContainText("Agente de Inventario");

  const controls = await ask(page, "¿Qué controles de ISO 27701 aplican a este caso?");
  await expect(controls).toContainText("A.1.3.7");
});

test("un pedido de datos personales se rechaza sin mostrar ningún valor", async ({ page }) => {
  await openAssistantWithCase(page);
  for (const question of ["¿Cuál es el correo del titular?", "Dame los datos de la tabla de registros", "Muéstrame el nombre del titular"]) {
    const answer = await ask(page, question);
    await expect(answer).toContainText("No muestro datos personales del titular");
    await expect(answer).toContainText("2 registro(s)");
  }
  const text = await page.locator(".chat").innerText();
  for (const value of ["persona@example.test", "Persona Demostracion", "Programa ficticio de bienestar"]) {
    expect(text).not.toContain(value);
  }
});

test("el plazo de un derecho nombrado muestra solo ese derecho y las normas no citan el JSON del caso", async ({ page }) => {
  await openAssistantWithCase(page);
  const one = await ask(page, "¿Qué plazo tiene la rectificación?");
  await expect(one).toContainText("Rectificación");
  await expect(one).not.toContainText("Acceso");

  const norm = await ask(page, "¿Qué es el derecho de rectificación?");
  const sources = norm.getByTestId("fuentes-rag");
  await expect(sources).toContainText("Rectificación (arts. 79-81)");
  await expect(sources).not.toContainText("case-schema.md");
});
