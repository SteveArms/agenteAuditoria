// Regenera openapi.json desde el backend y lib/api-types.ts con openapi-typescript (tipos generados, nunca a mano).
import { execFileSync } from "node:child_process";
import { join } from "node:path";

import { backendDir, backendEnv, backendPython, frontendDir } from "./python.mjs";

const schema = join(frontendDir, "openapi.json");
const output = join(frontendDir, "lib", "api-types.ts");

execFileSync(backendPython(), ["-m", "dsar.api.openapi", "--out", schema], { cwd: backendDir, stdio: "inherit", env: backendEnv() });
const cli = join(frontendDir, "node_modules", "openapi-typescript", "bin", "cli.js");
execFileSync(process.execPath, [cli, schema, "-o", output], { cwd: frontendDir, stdio: "inherit" });
