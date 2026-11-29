import { enclosingComponent, tagName } from "./_util.mjs";

// A component that loads data (a data hook, or a GET fetch) renders the kit EmptyState itself,
// always. Loading and error may come from the component (Skeleton, ErrorState) or from the
// route's loading.tsx and error.tsx; a missing empty state fails even when the route supplies
// the other two. Apply this rule to apps/web/components only.
const DATA_HOOKS = /^(?:useSWR\w*|useQuery|useInfiniteQuery|useSuspenseQuery|useLiveQuery)$/;

function isGetFetch(call) {
  const c = call.callee;
  const name = c.type === "Identifier" ? c.name : c.type === "MemberExpression" ? c.property.name : "";
  if (name !== "fetch") return false;
  const init = call.arguments[1];
  if (!init || init.type !== "ObjectExpression") return true;
  const method = init.properties.find((p) => p.type === "Property" && (p.key.name ?? p.key.value) === "method");
  if (!method) return !init.properties.some((p) => p.type === "SpreadElement");
  return method.value.type === "Literal" && String(method.value.value).toUpperCase() === "GET";
}

export default {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      empty: "{{name}} loads data but never renders EmptyState. Every async view owns an explicit empty state, even when loading.tsx and error.tsx exist.",
    },
  },
  create(context) {
    const loads = new Map();
    const empties = new Set();
    return {
      CallExpression(node) {
        const callee = node.callee;
        const hook = callee.type === "Identifier" && DATA_HOOKS.test(callee.name);
        if (!hook && !isGetFetch(node)) return;
        const comp = enclosingComponent(node);
        if (comp && !loads.has(comp)) loads.set(comp, node);
      },
      JSXOpeningElement(node) {
        if (tagName(node) !== "EmptyState") return;
        const comp = enclosingComponent(node);
        if (comp) empties.add(comp);
      },
      "Program:exit"() {
        for (const [comp, call] of loads) {
          if (empties.has(comp)) continue;
          // a nested component's empty state also covers the component that owns it
          let covered = false;
          for (const e of empties) {
            for (let n = e.parent; n && !covered; n = n.parent) if (n === comp) covered = true;
          }
          if (covered) continue;
          const name = comp.id?.name ?? comp.parent?.id?.name ?? "component";
          context.report({ node: call, messageId: "empty", data: { name } });
        }
      },
    };
  },
};
