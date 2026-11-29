import { classInfo, tagName } from "./_util.mjs";

// Counts and times render in tabular numerals: through the kit Table, or inside an element
// that carries tabular-nums. "Renders" means the known formatters: RelativeTime and the
// number and date formatters below.
const FORMATTER_CALLS = new Set(["toLocaleString", "toLocaleTimeString", "toLocaleDateString", "formatDate", "formatBytes", "formatNumber", "formatCount", "formatDuration"]);
const FORMATTER_COMPONENTS = new Set(["RelativeTime"]);
const TABULAR_COMPONENTS = new Set(["Table"]);

function coveredByAncestor(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (n.type !== "JSXElement") continue;
    const open = n.openingElement;
    if (TABULAR_COMPONENTS.has(tagName(open))) return true;
    const { bases, dynamic } = classInfo(open);
    if (bases.some((b) => b === "tabular-nums" || b === "font-mono")) return true;
    // a class built at runtime cannot be judged: do not guess
    if (dynamic) return true;
  }
  return false;
}

function calleeName(callee) {
  if (callee.type === "Identifier") return callee.name;
  if (callee.type === "MemberExpression" && callee.property.type === "Identifier") return callee.property.name;
  return "";
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      tabular: "{{what}} renders a count or time without tabular numerals: put it in the kit Table or an element with tabular-nums.",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const name = tagName(node);
        if (!FORMATTER_COMPONENTS.has(name)) return;
        const self = classInfo(node);
        if (self.bases.includes("tabular-nums")) return;
        if (!coveredByAncestor(node.parent)) context.report({ node, messageId: "tabular", data: { what: name } });
      },
      JSXExpressionContainer(node) {
        if (node.parent.type !== "JSXElement" || node.expression.type !== "CallExpression") return;
        const name = calleeName(node.expression.callee);
        if (!FORMATTER_CALLS.has(name)) return;
        if (!coveredByAncestor(node)) context.report({ node, messageId: "tabular", data: { what: `${name}()` } });
      },
    };
  },
};
