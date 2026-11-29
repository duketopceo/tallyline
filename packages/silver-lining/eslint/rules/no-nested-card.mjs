import { classInfo, tagName } from "./_util.mjs";

// A card is a container with a box border and a card-sized radius (or the Card component).
// Hairline sections (border-t / divide-y, no radius) are not cards.
const CONTAINERS = new Set(["div", "section", "article", "aside", "li", "Section", "Card"]);
const RADIUS = /^rounded(?:-(?:md|lg|xl|2xl|3xl|\[[^\]]+\]))?$/;
const BOX_BORDER = /^border(?:-\d+)?$/;

export function isCard(opening) {
  const tag = tagName(opening);
  if (tag === "Card") return true;
  if (!CONTAINERS.has(tag)) return false;
  const { bases } = classInfo(opening);
  return bases.some((b) => RADIUS.test(b)) && bases.some((b) => BOX_BORDER.test(b));
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      nested: "A card inside a card. Flatten it: separate with a hairline (divide-y, border-t) and whitespace (DESIGN.md, rule 1).",
    },
  },
  create(context) {
    const stack = [];
    return {
      JSXElement(node) {
        if (!isCard(node.openingElement)) return;
        if (stack.length > 0) context.report({ node: node.openingElement, messageId: "nested" });
        stack.push(node);
      },
      "JSXElement:exit"(node) {
        if (stack[stack.length - 1] === node) stack.pop();
      },
    };
  },
};
