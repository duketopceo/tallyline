import { readFileSync } from "node:fs";
import { classInfo, propKey, readStrings } from "./_util.mjs";

const TOKENS = JSON.parse(readFileSync(new URL("../../tokens.json", import.meta.url), "utf8"));
const MOTION = TOKENS.motion;
const SHEET_MS = Number.parseFloat(TOKENS.materials?.durationSheet ?? "");

// Motion budget (DESIGN.md v2, R13): 120/150/180 ms for state changes plus the governed
// 240 ms sheet token on overlays, all on the token easing. No bounce, ping or springs.
const OK_DURATIONS = new Set([
  ...Object.values(MOTION.duration).map((d) => Number.parseFloat(d)),
  ...(Number.isFinite(SHEET_MS) ? [SHEET_MS] : []),
]);
const OK_DURATION_VARS = new Set([
  ...Object.keys(MOTION.duration).map((name) => `--duration-${name}`),
  "--sl-duration-sheet",
]);
const BAD_EASE = /^ease-(?:in|out|in-out|linear)$/;
const BAD_ANIMATE = /^animate-(?:bounce|ping)$/;

function msOf(value) {
  if (typeof value === "number") return value;
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(String(value).trim());
  if (!m) return null;
  return m[2] === "s" ? Number(m[1]) * 1000 : Number(m[1]);
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      duration:
        "{{value}} is off the motion budget: use duration-(--duration-fast|base|slow) (120, 150 or 180 ms) or duration-(--sl-duration-sheet) (240 ms, overlays only).",
      easing: "{{value}} is not the token easing: use ease-standard.",
      bounce: "{{value}}: no bounce or ping motion. Nothing animates on mount except an opacity skeleton pulse.",
      spring: "Spring motion ({{value}}) is banned: state changes use the token curve.",
    },
  },
  create(context) {
    return {
      JSXOpeningElement(node) {
        const { bases } = classInfo(node);
        for (const b of bases) {
          let m = /^duration-(\d+)$/.exec(b);
          if (m && Number(m[1]) !== 0 && !OK_DURATIONS.has(Number(m[1]))) context.report({ node, messageId: "duration", data: { value: b } });
          m = /^duration-\((--[a-z0-9-]+)\)$/.exec(b);
          if (m && !OK_DURATION_VARS.has(m[1])) context.report({ node, messageId: "duration", data: { value: b } });
          m = /^duration-\[(.+)\]$/.exec(b);
          if (m) context.report({ node, messageId: "duration", data: { value: b } });
          if (BAD_EASE.test(b)) context.report({ node, messageId: "easing", data: { value: b } });
          if (/^ease-\[(?!var\()/.test(b)) context.report({ node, messageId: "easing", data: { value: b } });
          if (BAD_ANIMATE.test(b)) context.report({ node, messageId: "bounce", data: { value: b } });
        }
      },
      Property(node) {
        const key = propKey(node);
        if (key === "transitionDuration" || key === "animationDuration") {
          const v = node.value;
          if (v.type === "Literal") {
            const ms = msOf(v.value);
            if (ms !== null && !OK_DURATIONS.has(ms) && ms !== 0) context.report({ node, messageId: "duration", data: { value: `${key}: ${v.value}` } });
          }
        } else if (key === "transitionTimingFunction" || key === "animationTimingFunction") {
          const { text } = readStrings(node.value);
          if (text.trim() && !/var\(--ease-standard\)|cubic-bezier\(\s*0?\.2\s*,\s*0\s*,\s*0\s*,\s*1\s*\)/.test(text)) {
            context.report({ node, messageId: "easing", data: { value: text.trim() } });
          }
        } else if (key === "type" && node.value.type === "Literal" && node.value.value === "spring") {
          context.report({ node, messageId: "spring", data: { value: "type: spring" } });
        } else if (key === "stiffness" || key === "damping") {
          context.report({ node, messageId: "spring", data: { value: key } });
        }
      },
    };
  },
};
