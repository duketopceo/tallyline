import { propKey } from "./_util.mjs";
// Inter and Roboto are banned (DESIGN.md, rule 6): Atkinson Hyperlegible Next for UI,
// Commit Mono for IDs, timestamps, code and numeric columns.
const BANNED = /(?<![\w-])(?:Inter|Roboto)(?![\w-])/i;
const FONT_CLASS = /(?<![\w-])font-\[[^\]]*(?:Inter|Roboto)[^\]]*\]/i;
const FONT_FAMILY_DECL = /font-family\s*:[^;]*(?:Inter|Roboto)/i;
const BANNED_IMPORT = /^(?:@fontsource(?:-variable)?\/(?:inter|roboto)(?:[-/].*)?|geist(?:\/.*)?)$/i;

const hasBannedFontText = (text) => FONT_CLASS.test(text) || FONT_FAMILY_DECL.test(text);

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      font: "Banned font {{value}}: use the Atkinson Hyperlegible Next and Commit Mono tokens (font-sans, font-mono).",
    },
  },
  create(context) {
    const report = (node, value) => context.report({ node, messageId: "font", data: { value } });
    return {
      Literal(node) {
        if (typeof node.value !== "string") return;
        const p = node.parent;
        const inFontProp = p?.type === "Property" && ["fontFamily", "font-family", "font"].includes(p.computed ? "" : propKey(p));
        if (inFontProp && BANNED.test(node.value)) report(node, node.value);
        else if (hasBannedFontText(node.value)) report(node, node.value);
      },
      TemplateElement(node) {
        const text = node.value.cooked ?? "";
        const prop = node.parent?.parent;
        const inFontProp = prop?.type === "Property" && !prop.computed && ["fontFamily", "font-family", "font"].includes(propKey(prop));
        if (hasBannedFontText(text) || (inFontProp && BANNED.test(text))) report(node, text.trim());
      },
      ImportDeclaration(node) {
        const src = String(node.source.value);
        if (BANNED_IMPORT.test(src)) report(node, src);
        if (src === "next/font/google") {
          for (const s of node.specifiers) {
            const name = s.imported?.name ?? "";
            if (/^(?:Inter|Roboto)(?:_|$)/.test(name)) report(s, name);
          }
        }
      },
    };
  },
};
