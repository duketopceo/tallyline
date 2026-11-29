import { attrString, classInfo, getAttr, tagName } from "./_util.mjs";

// Depth is hairlines. The only shadows are shadow-overlay and shadow-tooltip, and only on
// an overlay: a positioned element, a dialog/menu/listbox/tooltip role, or a popover.
const OVERLAY_ROLES = new Set(["dialog", "alertdialog", "menu", "listbox", "tooltip", "combobox"]);
const SHADOW = /^(?:inset-|drop-|text-)?shadow(?:-.+)?$/;
const OVERLAY_TOKEN = /^shadow-(?:overlay|tooltip)$/;
const OVERLAY_VAR = /var\(--(?:shadow-(?:overlay|tooltip))\)/;

function isOverlay(opening) {
  const { bases } = classInfo(opening);
  if (bases.includes("fixed") || bases.includes("absolute")) return true;
  if (tagName(opening) === "dialog") return true;
  if (getAttr(opening, "popover")) return true;
  const role = attrString(opening, "role");
  return role !== null && OVERLAY_ROLES.has(role);
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      shadow: "Shadow {{value}} outside an overlay. Use a hairline; only shadow-overlay and shadow-tooltip on overlays (DESIGN.md, rule 1).",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { bases } = classInfo(node);
        for (const b of bases) {
          if (!SHADOW.test(b) || b === "shadow-none") continue;
          if (OVERLAY_TOKEN.test(b) && isOverlay(node)) continue;
          context.report({ node, messageId: "shadow", data: { value: b } });
        }
      },
      Property(node) {
        const key = node.key.type === "Identifier" ? node.key.name : node.key.value;
        if (key !== "boxShadow" && key !== "filter") return;
        const v = node.value;
        if (v.type !== "Literal" || typeof v.value !== "string") return;
        if (key === "filter" && !/drop-shadow\(/.test(v.value)) return;
        if (v.value === "none" || OVERLAY_VAR.test(v.value)) return;
        context.report({ node, messageId: "shadow", data: { value: `${key}: ${v.value}` } });
      },
    };
  },
};
