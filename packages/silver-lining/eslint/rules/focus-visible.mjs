import { classInfo, getAttr, hasSpread, tagName } from "./_util.mjs";

// Every interactive control shows a focus-visible ring (DESIGN.md, rule 8). The base layer
// supplies one for native controls, so this rule fails what breaks it:
//   - outline or ring removed with no focus-visible replacement
//   - a focus: ring, outline or border that also fires on mouse click
//   - a click handler on a non-focusable element (nothing to focus, no keyboard path)
const REMOVES = /^(?:outline-none|outline-hidden|outline-0|ring-0)$/;
const FOCUS_ONLY = /^focus:(?:ring|outline|border|shadow)/;
// a focus indicator that actually draws: a ring, a border, a shadow or an outline with a width or style
// (offset-only and colour-only utilities draw nothing)
const DRAWS_FOCUS = /^(?:ring|border|shadow|outline-(?:\d+|solid|dashed|dotted|double|\[))/;
const NATIVE = new Set(["button", "a", "input", "select", "textarea", "summary", "label", "option", "form"]);

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      removed: "{{value}} removes the focus ring with no focus-visible replacement.",
      focusOnly: "{{value}} shows on mouse click too: use the focus-visible: variant.",
      unfocusable: "Click handler on a non-focusable <{{tag}}>: use a kit control, or add role and tabIndex with a focus-visible ring.",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const tag = tagName(node);
        const { tokens, bases } = classInfo(node);
        // a replacement is a focus-visible ring, outline or border that is itself not a removal
        const hasVisible = tokens.some((t, i) => /(?:^|:)focus-visible:/.test(t) && DRAWS_FOCUS.test(bases[i]) && !REMOVES.test(bases[i]));
        for (let i = 0; i < tokens.length; i++) {
          const token = tokens[i];
          if (REMOVES.test(bases[i])) {
            if (!hasVisible && !/^(?:disabled|print|motion-reduce):/.test(token)) {
              context.report({ node, messageId: "removed", data: { value: token } });
            }
          } else if (FOCUS_ONLY.test(token)) {
            context.report({ node, messageId: "focusOnly", data: { value: token } });
          }
        }
        if (/^[a-z]/.test(tag) && !NATIVE.has(tag) && getAttr(node, "onClick") && !hasSpread(node)) {
          // a role does not make an element focusable: it needs a tabIndex
          if (!getAttr(node, "tabIndex")) context.report({ node, messageId: "unfocusable", data: { tag } });
        }
      },
    };
  },
};
