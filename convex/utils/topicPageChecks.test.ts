import { expect, test } from "vitest";

import { pageChecksFormat, TOPICAL_FIXED, TRIED_CHECKS } from "./topicPageChecks";

/** What the Topical Authority specialist was told to write: the checks made on a page. */

test("a shop has its own checks, with none about work for a client", () => {
  expect(pageChecksFormat("SHOP")).toContain("online shop");
  expect(pageChecksFormat("SHOP")).not.toContain("client");
});

test("a business that sells its work is told the tried checks are asked already", () => {
  for (const check of TRIED_CHECKS) expect(pageChecksFormat("SERVICE")).toContain(check.asks);
  expect(TOPICAL_FIXED).toContain(pageChecksFormat("SERVICE"));
});
