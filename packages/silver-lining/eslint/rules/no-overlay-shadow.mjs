import { attrString, classInfo, getAttr, propKey, tagName } from "./_util.mjs";

// Shadows are tokenized material on overlays/chrome, never depth on matte operational rows.
// Allowed: shadow-glass/lift/overlay/tooltip on overlays, sticky chrome, glass/bezel containers
// and DragOverlay descendants, plus tokenized var(--sl-shadow-*) inline values.
const OVERLAY_ROLES = new Set(["dialog", "alertdialog", "menu", "listbox", "tooltip", "combobox"]);
const SHADOW = /^(?:inset-|drop-|text-)?shadow(?:-.+)?$/;
const OVERLAY_TOKEN = /^shadow-(?:overlay|tooltip|glass|lift)$/;
const OVERLAY_ARB_TOKEN = /^shadow-\[var\(--(?:sl-)?shadow-(?:overlay|tooltip|glass|lift)\)\]$/;
const MATERIAL_HOST = new Set([
  "sticky",
  "fixed",
  "absolute",
  "sl-glass-chrome",
  "sl-glass-overlay",
  "sl-glass-popover",
  "sl-bezel-deco",
]);
const TOKEN_SHADOW_VAR = /^var\(--(?:shadow-(?:overlay|tooltip)|sl-shadow-(?:overlay|tooltip|glass|lift))\)$/;
const SPECULAR_RIM = /^inset 0 1px 0 var\(--sl-specular-top\)$/;

function insideDragOverlay(node) {
  for (let p = node.parent; p; p = p.parent) {
    if (p.type === "JSXElement" && tagName(p.openingElement) === "DragOverlay") return true;
  }
  return false;
}

function isOverlay(node) {
  let opening = node.type === "JSXOpeningElement" ? node : null;
  if (!opening) {
    for (let p = node.parent; p; p = p.parent) {
      if (p.type === "JSXOpeningElement") {
        opening = p;
        break;
      }
    }
  }
  if (!opening) return false;
  if (tagName(opening) === "DragOverlay" || insideDragOverlay(opening)) return true;
  const { bases } = classInfo(opening);
  if (bases.some((b) => MATERIAL_HOST.has(b))) return true;
  if (tagName(opening) === "dialog") return true;
  if (getAttr(opening, "popover")) return true;
  const role = attrString(opening, "role");
  return role !== null && OVERLAY_ROLES.has(role);
}

function isTokenShadowValue(value) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  return trimmed.split(",").every((layer) => {
    const l = layer.trim();
    return TOKEN_SHADOW_VAR.test(l) || SPECULAR_RIM.test(l);
  });
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      shadow:
        "Shadow {{value}} outside a tokenized overlay/chrome host. Use hairlines on matte rows; use shadow-glass/lift/overlay/tooltip only on overlays, sticky chrome, sl-glass-* or sl-bezel-deco (DESIGN.md, M1-M3).",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { bases } = classInfo(node);
        for (const b of bases) {
          if (!SHADOW.test(b) || b === "shadow-none") continue;
          const token = OVERLAY_TOKEN.test(b) || OVERLAY_ARB_TOKEN.test(b);
          if (token && isOverlay(node)) continue;
          context.report({ node, messageId: "shadow", data: { value: b } });
        }
      },
      Property(node) {
        const key = propKey(node);
        if (key !== "boxShadow" && key !== "filter") return;
        const v = node.value;
        if (v.type !== "Literal" || typeof v.value !== "string") return;
        if (key === "filter" && !/drop-shadow\(/.test(v.value)) return;
        if (v.value === "none") return;
        if (isOverlay(node) && isTokenShadowValue(v.value)) return;
        context.report({ node, messageId: "shadow", data: { value: `${key}: ${v.value}` } });
      },
    };
  },
};
