// ESLint flat config used only by `pnpm lint:design`. Every rule runs as a ratchet there:
// existing violations are baselined per file and per rule, new ones fail.
import tseslint from "typescript-eslint";
import silverLining, { designRules } from "./index.mjs";

export default [
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "silver-lining": silverLining },
    // the ratchet cannot be bypassed with eslint-disable comments
    linterOptions: { reportUnusedDisableDirectives: "off", noInlineConfig: true },
    rules: {
      "silver-lining/no-raw-color": "error",
      "silver-lining/no-offscale-font": "error",
      "silver-lining/no-palette-color": "error",
      ...designRules,
    },
  },
  {
    files: ["apps/web/components/**/*.{ts,tsx}"],
    rules: { "silver-lining/async-states": "error" },
  },
];
