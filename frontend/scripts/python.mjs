// Ruta al Python del entorno virtual del backend (Windows o POSIX).
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const backendDir = resolve(frontendDir, "..", "backend");

export function backendPython() {
  const candidates = [join(backendDir, ".venv", "Scripts", "python.exe"), join(backendDir, ".venv", "bin", "python")];
  const found = candidates.find((path) => existsSync(path));
  if (!found) {
    throw new Error(`No se encontró el entorno virtual del backend en ${backendDir}/.venv`);
  }
  return found;
}
