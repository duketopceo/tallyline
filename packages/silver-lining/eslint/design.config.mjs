// ESLint flat config used only by `pnpm lint:design`. Every rule runs as a ratchet there:
// existing violations are baselined per file and per rule, new ones fail.
import tseslint from "typescript-eslint";
import silverLining from "./index.mjs";

export default [
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "silver-lining": silverLining },
    linterOptions: { reportUnusedDisableDirectives: "off" },
    rules: {
      "silver-lining/no-raw-color": "error",
      "silver-lining/no-offscale-font": "error",
      "silver-lining/no-palette-color": "error",
      "silver-lining/no-nested-card": "error",
      "silver-lining/no-overlay-shadow": "error",
      "silver-lining/no-gradient-glass": "error",
      "silver-lining/no-banned-font": "error",
      "silver-lining/numeric-tabular": "error",
      "silver-lining/focus-visible": "error",
      "silver-lining/motion-budget": "error",
      "silver-lining/kit-controls-only": "error",
    },
  },
  {
    files: ["apps/web/components/**/*.{ts,tsx}"],
    rules: { "silver-lining/async-states": "error" },
  },
];
