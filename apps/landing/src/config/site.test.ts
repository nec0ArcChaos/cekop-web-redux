import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { site } from "./site";

/** Where the page may send requests, by the policy in public/_headers. */
function allowedConnections(): string[] {
  const headers = readFileSync(
    new URL("../../public/_headers", import.meta.url),
    "utf8",
  );
  const policy = headers.match(/Content-Security-Policy:(.*)/)?.[1] ?? "";
  const directives = new Map(
    policy.split(";").map((directive) => {
      const [name, ...sources] = directive.trim().split(/\s+/);
      return [name, sources];
    }),
  );
  return directives.get("connect-src") ?? directives.get("default-src") ?? [];
}

test("the live website may send requests to its gateway", () => {
  const { gateway } = site.reservation;
  const needed = gateway ? [new URL(gateway).origin] : [];
  expect(allowedConnections()).toEqual(expect.arrayContaining(needed));
});
