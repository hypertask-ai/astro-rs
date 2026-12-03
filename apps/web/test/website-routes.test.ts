import { describe, expect, it } from "@effect/vitest";

import { siteRoutesFor } from "../src/website.js";

describe("website routes", () => {
  it("serves both live domains at the origin root", () => {
    expect(siteRoutesFor("")).toEqual([
      { pattern: "hypertask.ai/*", zoneName: "hypertask.ai" },
      { pattern: "www.hypertask.ai/*", zoneName: "hypertask.ai" },
    ]);
  });

  it("limits the preview to its base path on the apex domain", () => {
    expect(siteRoutesFor("/ratstack")).toEqual([
      { pattern: "hypertask.ai/ratstack*", zoneName: "hypertask.ai" },
    ]);
  });
});
