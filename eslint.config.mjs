import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";

// ESLint reads our code and warns about common mistakes. This uses Next.js's
// recommended rules for plain JavaScript (the TypeScript rules were removed).
const eslintConfig = defineConfig([
  ...nextVitals,
  globalIgnores([".next/**", "out/**", "build/**"]),
]);

export default eslintConfig;
