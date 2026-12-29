import { classInfo, propKey, readStrings, tagName } from "./_util.mjs";

// Raw gradients and glass stay banned. Material utilities emitted by Silver Lining are
// the only way to opt into blur, gold sheen or ambient bloom (DESIGN.md v2, M0-M4).
const MATTE_HOSTS = new Set(["Row", "Table", "BoardCard"]);
const GLASS_MATERIAL = new Set(["sl-glass-chrome", "sl-glass-overlay", "sl-glass-popover"]);
const SAFE_MATERIAL = new Set([
  "sl-glass-chrome",
  "sl-glass-overlay",
  "sl-glass-popover",
  "sl-sheen-gold",
  "sl-bezel-deco",
  "sl-ambient-bloom",
]);
const GRADIENT_CLASS = /^(?:bg-(?:gradient-to-\w+|linear-.+|radial(?:-.+)?|conic(?:-.+)?)|(?:from|via|to)-.+)$/;
const GRADIENT_STOP = /^(?:from|via|to)-/;
const GLASS_CLASS = /^backdrop-(?:blur|filter|brightness|saturate|contrast|opacity|hue-rotate|grayscale|invert|sepia)(?:-.+)?$/;
const GRADIENT_FN = /(?:linear|radial|conic)-gradient\(/;
const TOKEN_BACKDROP = /^(?:blur\(var\(--sl-blur-(?:chrome|overlay)\)\)|saturate\([0-9.]+\)|\s)+$/;
const TOKEN_GRADIENT_VAR = /^var\(--sl-(?:sheen-gold|ambient-bloom)\)$/;

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      gradient:
        "Gradient {{value}}: use only Silver Lining material utilities (sl-sheen-gold, sl-ambient-bloom, sl-bezel-deco) (DESIGN.md, M0-M4).",
      glass:
        "Backdrop filter {{value}}: use only sl-glass-chrome/overlay/popover or var(--sl-blur-chrome|overlay) on structural chrome and overlays (DESIGN.md, M2-M3).",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { bases } = classInfo(node);
        const matte = MATTE_HOSTS.has(tagName(node));
        const hasGradient = bases.some((b) => /^bg-(?:gradient|linear|radial|conic)/.test(b));
        for (const b of bases) {
          if (SAFE_MATERIAL.has(b)) {
            if (matte && GLASS_MATERIAL.has(b)) context.report({ node, messageId: "glass", data: { value: b } });
            continue;
          }
          if (GLASS_CLASS.test(b) && !/-none$/.test(b)) context.report({ node, messageId: "glass", data: { value: b } });
          else if (GRADIENT_CLASS.test(b) && (!GRADIENT_STOP.test(b) || hasGradient)) {
            context.report({ node, messageId: "gradient", data: { value: b } });
          }
        }
      },
      Property(node) {
        const key = propKey(node);
        if (key === "backdropFilter" || key === "WebkitBackdropFilter") {
          if (node.value.type === "Literal" && typeof node.value.value === "string") {
            const v = node.value.value.trim();
            if (v === "none" || TOKEN_BACKDROP.test(v)) return;
          }
          context.report({ node, messageId: "glass", data: { value: key } });
        } else if (key === "background" || key === "backgroundImage") {
          const { text } = readStrings(node.value);
          const value = text.trim();
          if (TOKEN_GRADIENT_VAR.test(value)) return;
          if (GRADIENT_FN.test(value)) context.report({ node, messageId: "gradient", data: { value: key } });
        }
      },
    };
  },
};
