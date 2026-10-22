import { defineConfig } from "@playwright/test";

// Pruebas de extremo a extremo contra la API real (BD temporal) y el frontend en modo producción.
// Usa el Chrome instalado (channel "chrome"); no descarga navegadores.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3000",
    channel: "chrome",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node scripts/e2e-backend.mjs",
      url: "http://127.0.0.1:8000/api/sistema/salud",
      timeout: 240_000,
      reuseExistingServer: false,
    },
    {
      command: "pnpm run build && pnpm run start",
      url: "http://127.0.0.1:3000",
      timeout: 300_000,
      reuseExistingServer: false,
    },
  ],
});
