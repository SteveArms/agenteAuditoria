// API real para Playwright: base de datos, handoffs y exportaciones en un directorio temporal nuevo.
import { spawn } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";

import { backendDir, backendEnv, backendPython, frontendDir } from "./python.mjs";

const data = join(frontendDir, ".e2e-data");
rmSync(data, { recursive: true, force: true });
mkdirSync(data, { recursive: true });

const child = spawn(backendPython(), ["-m", "uvicorn", "dsar.api.main:app", "--host", "127.0.0.1", "--port", "8000"], {
  cwd: backendDir,
  stdio: "inherit",
  env: backendEnv({
    DSAR_DB_PATH: join(data, "dsar.sqlite3"),
    DSAR_HANDOFF_DIR: join(data, "handoffs"),
    DSAR_EXPORT_DIR: join(data, "exports"),
    DSAR_MAIL_INBOX_DIR: join(data, "entrada"),
    DSAR_ENV: "development",
    // Ollama apagado a propósito: las pruebas usan el modo guiado.
    OLLAMA_URL: "http://127.0.0.1:9",
  }),
});
const stop = () => child.kill();
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
child.on("exit", (code) => process.exit(code ?? 1));
