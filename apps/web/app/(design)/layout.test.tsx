import { afterEach, describe, expect, it, vi } from "vitest";
import DesignLayout from "./layout";

describe("(design) layout", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("renders its children outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(DesignLayout({ children: "mock" })).toBe("mock");
  });

  it("calls notFound() in production, which covers every child route", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(() => DesignLayout({ children: "mock" })).toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
  });
});
