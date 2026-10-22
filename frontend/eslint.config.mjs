import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypescript from "eslint-config-next/typescript";

const config = [
  ...nextVitals,
  ...nextTypescript,
  {
    ignores: [".next/**", "node_modules/**", "lib/api-types.ts", "test-results/**", "playwright-report/**", "next-env.d.ts"],
  },
  {
    rules: {
      // Regla del proyecto: nunca HTML crudo en el DOM.
      "react/no-danger": "error",
    },
  },
];

export default config;
