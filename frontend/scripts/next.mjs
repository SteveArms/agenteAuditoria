// Lanza Next.js sin telemetría y, en dev/start, solo en 127.0.0.1:3000 salvo que se indique otra cosa.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");
const args = process.argv.slice(2);
const [command] = args;

if ((command === "dev" || command === "start") && !args.includes("--hostname") && !args.includes("-H")) {
  args.push("--hostname", "127.0.0.1");
}
if ((command === "dev" || command === "start") && !args.includes("--port") && !args.includes("-p")) {
  args.push("--port", "3000");
}

const child = spawn(process.execPath, [nextBin, ...args], {
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
child.on("exit", (code) => process.exit(code ?? 1));
