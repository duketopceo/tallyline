// ESLint flat config used only by `pnpm lint:design`. Every rule runs at zero
// tolerance there: any violation fails.
import tseslint from "typescript-eslint";
import silverLining, { designRules } from "./index.mjs";

export default [
  {
    files: ["**/*.{ts,tsx}"],
    languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
    plugins: { "silver-lining": silverLining },
    // the gate cannot be bypassed with eslint-disable comments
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
