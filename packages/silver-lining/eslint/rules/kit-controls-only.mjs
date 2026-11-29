import { attrString, getAttr, tagName } from "./_util.mjs";

// No raw <button>, <input>, <select> or <textarea> outside the kit. The kit is recognised two
// ways: a control carrying data-sl-control (or sitting inside an element that does), which is
// what every kit control renders, and imports from the public subpath
// @tallyline/silver-lining/react. Reaching into the kit's source through a deep import is
// flagged too, so the subpath stays the only door.
const RAW = new Set(["button", "input", "select", "textarea"]);
const KIT = "@tallyline/silver-lining/react";
const DEEP = /^@tallyline\/silver-lining\/(?:src|dist)(?:\/|$)/;

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      raw: "Raw <{{tag}}>: use the kit control from @tallyline/silver-lining/react (it renders data-sl-control).",
      deep: "Import the kit from {{kit}}, not {{source}}.",
    },
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        const src = String(node.source.value);
        if (DEEP.test(src)) context.report({ node, messageId: "deep", data: { kit: KIT, source: src } });
      },
      JSXOpeningElement(node) {
        const tag = tagName(node);
        if (!RAW.has(tag) || node.name.type !== "JSXIdentifier") return;
        if (getAttr(node, "data-sl-control")) return;
        // the same fact the design gate checks: a data-sl-control ancestor
        for (let n = node.parent?.parent; n; n = n.parent) {
          if (n.type === "JSXElement" && getAttr(n.openingElement, "data-sl-control")) return;
        }
        if (tag === "input" && attrString(node, "type") === "hidden") return;
        context.report({ node, messageId: "raw", data: { tag } });
      },
    };
  },
};
