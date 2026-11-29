import silverLining from "@tallyline/silver-lining/eslint";
import base from "../../eslint.config.mjs";

export default [
  ...base,
  {
    files: ["components/**/*.{ts,tsx}", "app/**/*.{ts,tsx}"],
    ignores: ["components/app/icons.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@phosphor-icons/react",
              message:
                "Import product icons from components/app/icons.ts — the single icon facade (Silver Lining section 17).",
            },
          ],
          patterns: [
            {
              group: ["@phosphor-icons/react/*"],
              message:
                "Import product icons from components/app/icons.ts — the single icon facade (Silver Lining section 17).",
            },
          ],
        },
      ],
    },
  },
  // Design v1 rules at full strength on surfaces already on the kit. Everything else is
  // baselined per file and rule by `pnpm lint:design` (apps/web/lint-design-allowlist.json);
  // a screen joins this list when its baseline reaches zero.
  {
    files: ["components/design-mocks/**/*.{ts,tsx}", "app/(design)/**/*.{ts,tsx}"],
    plugins: { "silver-lining": silverLining },
    rules: {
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
];
