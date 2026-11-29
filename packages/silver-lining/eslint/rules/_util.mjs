// Shared helpers for the design rules: static className extraction and JSX lookups.
// Dynamic values (identifiers, member access) are never guessed at: a class string that
// cannot be read statically reports `dynamic: true` and rules treat it as unknown.

const CLASS_FNS = new Set(["cx", "cn", "clsx", "classNames", "twMerge", "twJoin"]);

export function readStrings(node, out = { text: "", dynamic: false }) {
  if (!node) return out;
  switch (node.type) {
    case "Literal":
      if (typeof node.value === "string") out.text += ` ${node.value}`;
      break;
    case "TemplateLiteral":
      for (const q of node.quasis) out.text += ` ${q.value.cooked ?? ""}`;
      if (node.expressions.length > 0) out.dynamic = true;
      for (const e of node.expressions) readStrings(e, out);
      break;
    case "JSXExpressionContainer":
      readStrings(node.expression, out);
      break;
    case "CallExpression":
      if (node.callee.type === "Identifier" && CLASS_FNS.has(node.callee.name)) {
        for (const a of node.arguments) readStrings(a, out);
      } else out.dynamic = true;
      break;
    case "ConditionalExpression":
      readStrings(node.consequent, out);
      readStrings(node.alternate, out);
      break;
    case "LogicalExpression":
      readStrings(node.right, out);
      break;
    case "ArrayExpression":
      for (const e of node.elements) readStrings(e, out);
      break;
    case "BinaryExpression":
      readStrings(node.left, out);
      readStrings(node.right, out);
      break;
    default:
      out.dynamic = true;
  }
  return out;
}

export function tagName(opening) {
  const n = opening.name;
  if (n.type === "JSXIdentifier") return n.name;
  if (n.type === "JSXMemberExpression") return n.property.name;
  return "";
}

export function getAttr(opening, name) {
  return opening.attributes.find((a) => a.type === "JSXAttribute" && a.name?.name === name);
}

export function hasSpread(opening) {
  return opening.attributes.some((a) => a.type === "JSXSpreadAttribute");
}

export function attrString(opening, name) {
  const a = getAttr(opening, name);
  if (!a?.value) return null;
  const { text } = readStrings(a.value);
  return text.trim();
}

/** Static class tokens of an opening element: { tokens, dynamic, has }. */
export function classInfo(opening) {
  const a = getAttr(opening, "className");
  if (!a?.value) return { tokens: [], bases: [], dynamic: false, present: false };
  const { text, dynamic } = readStrings(a.value);
  const tokens = text.split(/\s+/).filter(Boolean);
  const bases = tokens.map((t) => t.replace(/^(?:[^\s:[\]]+:)*/, "").replace(/^!/, ""));
  return { tokens, bases, dynamic, present: true };
}

export function enclosingComponent(node) {
  for (let n = node.parent; n; n = n.parent) {
    if (n.type === "FunctionDeclaration" && n.id && /^[A-Z]/.test(n.id.name)) return n;
    if (
      (n.type === "ArrowFunctionExpression" || n.type === "FunctionExpression") &&
      n.parent?.type === "VariableDeclarator" &&
      n.parent.id.type === "Identifier" &&
      /^[A-Z]/.test(n.parent.id.name)
    ) {
      return n;
    }
    if ((n.type === "ArrowFunctionExpression" || n.type === "FunctionExpression") && n.parent?.type === "CallExpression") {
      // memo(function X) / forwardRef((p, r) => ...) wrapper: the call's declarator names it
      const d = n.parent.parent;
      if (d?.type === "VariableDeclarator" && d.id.type === "Identifier" && /^[A-Z]/.test(d.id.name)) return n;
    }
  }
  return null;
}

/** Name of an object property key, whether written as an identifier or a string. */
export function propKey(node) {
  return node.key.type === "Identifier" ? node.key.name : node.key.value;
}
