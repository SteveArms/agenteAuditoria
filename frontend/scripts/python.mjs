// Python del backend y entorno para ejecutarlo (Windows o POSIX).
// DSAR_PYTHON permite usar un entorno virtual ya existente (p. ej. el de otro proyecto) sin reinstalar librerías.
import { existsSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const frontendDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const backendDir = resolve(frontendDir, "..", "backend");

export function backendPython() {
  if (process.env.DSAR_PYTHON) {
    if (!existsSync(process.env.DSAR_PYTHON)) {
      throw new Error(`DSAR_PYTHON no existe: ${process.env.DSAR_PYTHON}`);
    }
    return process.env.DSAR_PYTHON;
  }
  const candidates = [join(backendDir, ".venv", "Scripts", "python.exe"), join(backendDir, ".venv", "bin", "python")];
  const found = candidates.find((path) => existsSync(path));
  if (!found) {
    throw new Error(`No se encontró el entorno virtual del backend en ${backendDir}/.venv; define DSAR_PYTHON con la ruta de otro Python.`);
  }
  return found;
}

/** Entorno del proceso del backend: añade backend/src al PYTHONPATH para que `dsar` se importe sin instalarlo. */
export function backendEnv(extra = {}) {
  const src = join(backendDir, "src");
  const current = process.env.PYTHONPATH;
  return { ...process.env, PYTHONPATH: current ? `${src}${delimiter}${current}` : src, ...extra };
}
