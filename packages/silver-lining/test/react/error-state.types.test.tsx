// Compile-time contract (U5): ErrorState requires a reason and a retry callback.
// `pnpm typecheck` type-checks this file. Each @ts-expect-error below must keep
// failing to compile: if ErrorState ever makes `onRetry` or `reason` optional,
// the directive becomes unused and tsc reports an error, which fails the gate.
import { describe, expect, it } from "vitest";
import { ErrorState } from "../../src/react/index.ts";

export const valid = <ErrorState title="Could not load" reason="The server answered 503." onRetry={() => undefined} />;
export const validLink = <ErrorState title="Could not load" reason="The server answered 503." retryHref="/issues" />;

// @ts-expect-error a retry is required (onRetry or retryHref): an error state without one must not compile
export const missingRetry = <ErrorState title="Could not load" reason="The server answered 503." />;

// @ts-expect-error reason is required: no bare failure without a plain-words reason
export const missingReason = <ErrorState title="Could not load" onRetry={() => undefined} />;

// @ts-expect-error onRetry and retryHref are alternatives, not both
export const bothRetries = <ErrorState title="t" reason="x" onRetry={() => undefined} retryHref="/x" />;

// @ts-expect-error onRetry must be a function, not a boolean flag
export const wrongRetry = <ErrorState title="Could not load" reason="x" onRetry={true} />;

describe("ErrorState types", () => {
  it("the compile-time assertions above are enforced by tsc, and the valid form renders", () => {
    expect(valid.props.onRetry).toBeTypeOf("function");
    expect(validLink.props.retryHref).toBe("/issues");
  });
});
