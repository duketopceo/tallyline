import { classInfo, propKey, readStrings } from "./_util.mjs";

// No gradients and no glass (backdrop-filter) in content.
const GRADIENT_CLASS = /^(?:bg-(?:gradient-to-\w+|linear-.+|radial(?:-.+)?|conic(?:-.+)?)|(?:from|via|to)-.+)$/;
const GRADIENT_STOP = /^(?:from|via|to)-/;
const GLASS_CLASS = /^backdrop-(?:blur|filter|brightness|saturate|contrast|opacity|hue-rotate|grayscale|invert|sepia)(?:-.+)?$/;
const GRADIENT_FN = /(?:linear|radial|conic)-gradient\(/;

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      gradient: "Gradient {{value}}: surfaces are flat tokens, saturated colour is for actions and status only (DESIGN.md, rule 3).",
      glass: "Backdrop filter {{value}}: no glassmorphism in content (DESIGN.md, rule 3).",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { bases } = classInfo(node);
        const hasGradient = bases.some((b) => /^bg-(?:gradient|linear|radial|conic)/.test(b));
        for (const b of bases) {
          if (GLASS_CLASS.test(b) && !/-none$/.test(b)) context.report({ node, messageId: "glass", data: { value: b } });
          else if (GRADIENT_CLASS.test(b) && (!GRADIENT_STOP.test(b) || hasGradient)) {
            context.report({ node, messageId: "gradient", data: { value: b } });
          }
        }
      },
      Property(node) {
        const key = propKey(node);
        if (key === "backdropFilter" || key === "WebkitBackdropFilter") {
          if (node.value.type === "Literal" && node.value.value === "none") return;
          context.report({ node, messageId: "glass", data: { value: key } });
        } else if (key === "background" || key === "backgroundImage") {
          const { text } = readStrings(node.value);
          if (GRADIENT_FN.test(text)) context.report({ node, messageId: "gradient", data: { value: key } });
        }
      },
    };
  },
};
