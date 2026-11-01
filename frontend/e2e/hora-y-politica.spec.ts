import { expect, test, type Page } from "@playwright/test";

// Hora local (la API habla en UTC), política de la organización, errores de pantalla y seguridad del navegador.
test.use({ timezoneId: "America/Lima", locale: "es-PE" });

let problems: string[] = [];

test.beforeEach(async ({ page }) => {
  problems = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("404")) problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(String(error)));
});

test.afterEach(() => {
  // Incluye las violaciones de la política de contenido (CSP), que el navegador informa como errores de consola.
  expect(problems, "sin errores de consola ni violaciones de CSP").toEqual([]);
});

async function loadDemo(page: Page, id: string): Promise<string> {
  await page.goto("/demostracion");
  await page.getByTestId(`demo-${id}`).getByRole("button", { name: "Cargar caso" }).click();
  await page.waitForURL(/\/casos\/DSAR-API-[0-9A-F]{12}$/);
  return page.url().split("/").pop() ?? "";
}

async function localDay(timeZone: string): Promise<string> {
  const { now } = (await (await fetch("http://127.0.0.1:8000/api/sistema/salud")).json()) as { now: string };
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
}

test("la recepción por defecto es el día de hoy en la zona del navegador", async ({ page, browser }) => {
  await page.goto("/solicitudes/nueva");
  await expect(page.getByLabel("Fecha de recepción")).toHaveValue(await localDay("America/Lima"));
  // Desde el otro lado del mundo el mismo reloj UTC puede ser otro día.
  const auckland = await browser.newContext({ timezoneId: "Pacific/Auckland", locale: "es" });
  const remote = await auckland.newPage();
  await remote.goto("/solicitudes/nueva");
  await expect(remote.getByLabel("Fecha de recepción")).toHaveValue(await localDay("Pacific/Auckland"));
  await auckland.close();
});

test("la decisión humana y la prórroga se muestran en la hora del navegador", async ({ page, browser }) => {
  const caseId = await loadDemo(page, "pe-acceso-y-rectificacion");
  await page.goto(`/casos/${caseId}/revision`);
  await page.getByText("Solicitar prórroga (D.S. 016-2024-JUS, art. 71)").click();
  await page.locator("#pro-quien").fill("Oficial DPO");
  await page.locator("#pro-motivo").fill("Complejidad de la solicitud");
  await page.getByRole("button", { name: "Registrar prórroga" }).click();
  await expect(page.getByText("Prórroga registrada.")).toBeVisible();

  await page.goto(`/casos/${caseId}`);
  await expect(page.getByTestId("nota-prorroga").first()).toHaveText(/Decidida por Oficial DPO el \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(UTC−5\)/);

  const tokyo = await browser.newContext({ timezoneId: "Asia/Tokyo", locale: "es" });
  const remote = await tokyo.newPage();
  await remote.goto(`/casos/${caseId}`);
  await expect(remote.getByTestId("nota-prorroga").first()).toHaveText(/\(UTC\+9\)/);
  await tokyo.close();

  await page.goto(`/casos/${caseId}/revision`);
  const panel = page.getByTestId("panel-decision");
  await panel.getByLabel("Persona que decide").fill("Oficial de Datos Personales");
  await panel.getByRole("radio", { name: "Rechazar" }).check();
  await panel.getByLabel("Justificación").fill("Prueba de la hora local");
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Registrar decisión" }).click();
  await expect(page.getByRole("heading", { name: "Decisión registrada" })).toBeVisible();
  await expect(page.getByText(/Rechazada por Oficial de Datos Personales, el \d{2}\/\d{2}\/\d{4} \d{2}:\d{2} \(UTC\u22125\)\. Justificación: Prueba de la hora local/)).toBeVisible();
});

test("la política pide confirmación antes de guardar y Cancelar no guarda nada", async ({ page }) => {
  await page.goto("/organizacion");
  const before = await page.locator(".hash").first().textContent();
  await page.getByRole("button", { name: "Validar y guardar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "pasará al historial" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar" }).click();
  await expect(page.getByRole("button", { name: "Confirmar y guardar" })).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".hash").first()).toHaveText(before ?? "");
});

test("una dirección desconocida muestra la página propia", async ({ page }) => {
  await page.goto("/ruta-que-no-existe");
  await expect(page.getByRole("heading", { name: "Página no encontrada" })).toBeVisible();
  await page.getByRole("link", { name: "Ver expedientes" }).click();
  await page.waitForURL("**/casos");
});

test("un fallo al dibujar la pantalla muestra el aviso y permite volver", async ({ page }) => {
  // La API devuelve un expediente incompleto: la pantalla falla al dibujarlo.
  await page.route(/\/api\/casos\/DSAR-API-[0-9A-F]{12}$/, (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ case_id: "DSAR-API-AAAAAAAAAAAA", status: "REVIEW" }) }));
  await page.goto("/casos/DSAR-API-AAAAAAAAAAAA");
  await expect(page.getByTestId("error-pantalla")).toContainText("Los datos del expediente no se han modificado");
  problems = []; // el error de renderizado provocado a propósito también llega a la consola
  await page.getByRole("link", { name: "Volver al inicio" }).click();
  await page.waitForURL("/");
});

test("«¿Qué fuentes usaste?» muestra las fuentes de la respuesta anterior", async ({ page }) => {
  await page.goto("/asistente");
  await page.getByRole("button", { name: "¿Qué es una solicitud DSAR?" }).click();
  await expect(page.getByTestId("respuesta-asistente")).toHaveCount(1);
  // La relevancia sale de la similitud con la pregunta: la primera fuente responde la pregunta.
  await expect(page.getByTestId("respuesta-asistente").first().getByTestId("fuentes-rag").locator(".relevance").first())
    .toContainText("Relevancia alta");
  await page.getByRole("button", { name: "¿Qué fuentes usaste para responder?" }).click();
  await expect(page.getByTestId("respuesta-asistente")).toHaveCount(2);
  const answer = page.getByTestId("respuesta-asistente").last();
  await expect(answer).toContainText("La respuesta anterior se apoyó en estos fragmentos");
  await expect(answer.locator(".sources-block")).toContainText("Fuentes consultadas");
  await expect(page.locator(".chat").getByRole("alert")).toHaveCount(0); // ningún error del servidor en el chat
});

test("un borrador con HTML, scripts e imágenes remotas se muestra inerte", async ({ page }) => {
  const caseId = await loadDemo(page, "acceso-con-terceros");
  await page.goto(`/casos/${caseId}/revision`);
  await page.getByRole("tab", { name: "Editar Markdown" }).click();
  await page.getByLabel("Borrador de respuesta (no se envía)").fill([
    "# Borrador", "<script>window.__pwned = 1</script>",
    '<img src="http://evil.example.test/x.png" onerror="window.__pwned = 2">',
    "![remota](http://evil.example.test/y.png)", "[clic](javascript:window.__pwned=3)", "**texto normal**",
  ].join("\n\n"));
  await page.getByRole("tab", { name: "Vista previa" }).click();
  await expect(page.locator(".markdown strong")).toHaveText("texto normal");
  const state = await page.evaluate(() => ({
    pwned: (window as unknown as { __pwned?: number }).__pwned ?? null,
    scripts: document.querySelectorAll(".markdown script").length,
    images: document.querySelectorAll(".markdown img").length,
    unsafeLinks: [...document.querySelectorAll(".markdown a")].filter((a) => /^javascript:/i.test(a.getAttribute("href") ?? "")).length,
  }));
  expect(state).toEqual({ pwned: null, scripts: 0, images: 0, unsafeLinks: 0 });
});

test("el teclado llega al contenido y cada pantalla tiene un solo encabezado principal", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Saltar al contenido" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#contenido")).toBeFocused();
  for (const route of ["/", "/demostracion", "/solicitudes/nueva", "/casos", "/asistente", "/organizacion", "/auditoria"]) {
    await page.goto(route);
    await page.waitForLoadState("networkidle");
    await expect(page.getByRole("heading", { level: 1 }), route).toHaveCount(1);
  }
});

test("la bandeja cuenta los días de los expedientes abiertos y no los de los decididos", async ({ page }) => {
  const open = await loadDemo(page, "identidad-pendiente");
  const decided = await loadDemo(page, "supresion-y-conservacion");
  await page.goto(`/casos/${decided}/revision`);
  const panel = page.getByTestId("panel-decision");
  await panel.getByLabel("Persona que decide").fill("Oficial DPO");
  await panel.getByRole("radio", { name: "Aprobar" }).check();
  await panel.getByLabel("Justificación").fill("Procede");
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Registrar decisión" }).click();
  await expect(page.getByRole("heading", { name: "Decisión registrada" })).toBeVisible();
  await page.goto("/casos");
  const rowOf = (id: string) => page.getByTestId("bandeja").getByRole("row").filter({ hasText: id });
  await expect(rowOf(open).getByTestId("dias-restantes")).toHaveText(/^(en \d+ días?|vence hoy|vencido hace \d+ días?)$/);
  await expect(rowOf(decided).getByTestId("dias-restantes")).toHaveCount(0);
});

test("los datos se muestran en español y los handoffs indican su expediente", async ({ page }) => {
  await loadDemo(page, "identidad-pendiente");
  await expect(page.getByText("Identidad", { exact: true }).locator("xpath=following-sibling::dd[1]")).toContainText("pendiente");
  const erasure = await loadDemo(page, "supresion-y-conservacion");
  await page.goto(`/casos/${erasure}/revision`);
  const panel = page.getByTestId("panel-decision");
  await panel.getByLabel("Persona que decide").fill("Oficial DPO");
  await panel.getByRole("radio", { name: "Aprobar" }).check();
  await panel.getByLabel("Justificación").fill("Procede");
  await panel.getByRole("checkbox").check();
  await panel.getByRole("button", { name: "Registrar decisión" }).click();
  await expect(page.getByText(/Aprobada por Oficial DPO, el /)).toBeVisible();
  await page.goto("/auditoria");
  const handoffs = page.getByTestId("handoffs");
  await expect(handoffs.getByRole("columnheader", { name: "Caso" })).toBeVisible();
  await expect(handoffs.getByRole("link", { name: erasure })).toHaveCount(2); // evidencia y terceros (perfil LAB-15-REVIEW)
});

test("la prórroga muestra sus límites (art. 71) y la ficha solo lo necesario para validarla", async ({ page }) => {
  const caseId = await loadDemo(page, "pe-acceso-y-rectificacion");
  await page.goto(`/casos/${caseId}/revision`);
  await page.getByText("Solicitar prórroga (D.S. 016-2024-JUS, art. 71)").click();
  const limits = page.getByTestId("prorroga-limites");
  // Acceso: plazo interno de 15 días hábiles y prórroga máxima igual al plazo legal (20).
  await expect(limits).toContainText("15 días hábiles");
  await expect(limits).toContainText("20 días hábiles");
  await expect(page.locator("#pro-dias")).toHaveValue("15");
  await expect(page.getByTestId("prorroga-resultado")).toContainText("tope legal");
  // Pasarse del máximo avisa y no deja registrar.
  await page.locator("#pro-dias").fill("21");
  await expect(page.getByRole("alert").filter({ hasText: "de 1 a 20 dias" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar prórroga" })).toBeDisabled();
  // Rectificación: otro plazo y otro máximo (10).
  await page.getByLabel("Derecho").selectOption("rectification");
  await expect(limits).toContainText("10 días hábiles");
  await expect(page.locator("#pro-dias")).toHaveValue("7");
  await page.getByLabel("Derecho").selectOption("access");
  await page.locator("#pro-dias").fill("10");
  await expect(page.getByTestId("prorroga-resultado")).toContainText("Nuevo vencimiento");
  await page.locator("#pro-quien").fill("Oficial DPO");
  await page.locator("#pro-motivo").fill("Complejidad");
  await page.getByRole("button", { name: "Registrar prórroga" }).click();
  await expect(page.getByText("Prórroga registrada.")).toBeVisible();

  await page.goto(`/casos/${caseId}`);
  const card = page.getByTestId("plazo-access");
  await expect(card.getByTestId("prorroga-resumen")).toContainText("+10 días hábiles (máximo 20)");
  await expect(card.getByTestId("plazo-legal")).toContainText("art. 71");
  await expect(card.getByTestId("nota-prorroga")).toContainText("Decidida por Oficial DPO");
  await expect(card).not.toContainText("Complejidad");
});

test("el formulario de la política muestra el plazo legal y la API rechaza uno interno más largo (sin guardar nada)", async ({ page }) => {
  await page.goto("/organizacion");
  const form = page.getByTestId("formulario-politica");
  await expect(form).toBeVisible();
  const before = await page.locator(".hash").first().textContent();
  // Acceso: el perfil peruano fija 20 días hábiles; el formulario lo muestra junto al plazo interno.
  await expect(form.getByTestId("legal-access")).toContainText("Plazo legal: 20 días hábiles");
  await form.getByLabel("Acceso", { exact: true }).fill("99");
  await expect(form.getByTestId("legal-access")).toContainText("El plazo interno lo supera");
  // El JSON avanzado refleja el cambio del formulario.
  await page.getByText("Avanzado: reglas en JSON").click();
  await expect(page.getByLabel("Reglas estructuradas (JSON)")).toHaveValue(/"access": 99/);
  await page.getByRole("button", { name: "Validar y guardar" }).click();
  await page.getByRole("button", { name: "Confirmar y guardar" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "supera el legal" })).toBeVisible();
  problems = problems.filter((text) => !text.includes("422")); // el rechazo de la API es lo que se espera
  await page.reload();
  await expect(page.locator(".hash").first()).toHaveText(before ?? "");
});
