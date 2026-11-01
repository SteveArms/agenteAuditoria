import { expect, test } from "@playwright/test";

// Flujo de correo contra la API real con Ollama apagado: el agente manda el correo a triaje y una persona sigue.
test("un correo llega a triaje, una persona lo registra, verifica la identidad, decide y la respuesta queda por enviar", async ({ page }) => {
  await page.goto("/demostracion");
  const simulator = page.getByTestId("simular-correo");
  await simulator.getByRole("button", { name: "Acceso claro" }).click();
  await simulator.getByLabel("Asunto").fill(`Solicitud de acceso ${Date.now()}`);
  await simulator.getByRole("button", { name: "Dejar en el buzón" }).click();
  await expect(simulator.getByRole("status")).toContainText("Correo en la cola");
  await simulator.getByRole("button", { name: "Revisar buzón ahora" }).click();
  await expect(simulator.getByRole("status")).toContainText("El agente analizó 1 correo");

  await page.goto("/");
  await page.getByTestId("pestana-triaje").click();
  const subject = page.getByTestId("bandeja-solicitudes").getByRole("link", { name: /Solicitud de acceso/ }).first();
  await subject.click();
  await expect(page.getByTestId("estado-correo")).toHaveText("En triaje");
  await expect(page.getByText(/El modelo no pudo analizar el correo/)).toBeVisible();

  const triage = page.getByTestId("triaje");
  await triage.getByLabel("Persona que revisa").fill("Revisora Demo");
  await triage.getByLabel("Acceso").check();
  await triage.getByLabel("Correo del titular").fill("persona@example.test");
  await triage.getByRole("button", { name: "Registrar solicitud" }).click();
  await page.waitForURL(/\/casos\/DSAR-EMAIL-[0-9A-F]{12}$/);
  const caseId = page.url().split("/").pop() ?? "";

  await expect(page.getByTestId("estado-caso").first()).toHaveAttribute("data-status", "IDENTITY_PENDING");
  await expect(page.getByTestId("correos-caso")).toContainText("Verificación de identidad");
  const verify = page.getByTestId("verificar-identidad");
  await expect(verify.getByLabel("Persona que verifica")).toHaveValue("Revisora Demo");
  await verify.getByLabel("Método").selectOption("Documento de identidad cotejado");
  await verify.getByRole("checkbox").check();
  await verify.getByRole("button", { name: "Marcar identidad como verificada" }).click();
  await expect(page.getByTestId("estado-caso").first()).toHaveAttribute("data-status", "APPROVAL_REQUIRED");
  await expect(page.getByTestId("verificar-identidad")).toHaveCount(0);

  await page.goto(`/casos/${caseId}/revision`);
  const panel = page.getByTestId("panel-decision");
  await panel.getByLabel("Persona que decide").fill("Oficial DPO");
  await panel.getByRole("radio", { name: "Aprobar" }).check();
  await panel.getByLabel("Justificación").fill("Procede la entrega revisada.");
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Registrar decisión" }).click();
  await expect(page.getByRole("heading", { name: "Decisión registrada" })).toBeVisible();

  await page.goto("/");
  await page.getByTestId("pestana-enviar").click();
  const row = page.getByTestId("bandeja-solicitudes").getByRole("row", { name: new RegExp(caseId) });
  await row.getByRole("link", { name: "Respuesta al titular" }).click();
  await expect(page.getByTestId("estado-salida")).toHaveText("Borrador");
  await expect(page.getByTestId("envio-desactivado")).toBeVisible();
  await expect(page.getByRole("button", { name: "Enviar correo" })).toBeDisabled();
});

test("en la bandeja la portada ya no muestra los casos de demostración", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Bandeja de solicitudes" })).toBeVisible();
  await expect(page.getByTestId("demo-acceso-con-terceros")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Navegación principal" }).getByRole("link", { name: "Demostración" })).toBeVisible();
});
