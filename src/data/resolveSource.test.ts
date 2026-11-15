import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { resolveSource } from "./resolveSource";
import type { SourceSpec } from "../types";

const fallbackRef = fc.record({
  sample: fc.string(),
  kind: fc.constantFrom("geojson", "imagery", "terrain") as fc.Arbitrary<
    "geojson" | "imagery" | "terrain"
  >,
});

// A valid source spec: fallback is always present, remoteUrl is optional.
const sourceSpec: fc.Arbitrary<SourceSpec> = fc.record(
  {
    id: fc.string(),
    remoteUrl: fc.option(fc.webUrl(), { nil: undefined }),
    requiresIonToken: fc.option(fc.boolean(), { nil: undefined }),
    fallback: fallbackRef,
  },
  { requiredKeys: ["id", "fallback"] },
);

describe("Feature: interplanetary-survival-guide-martian-map, Property 1: Source resolution falls back when remote is unavailable", () => {
  it("returns remote only when a remote url is configured and available, otherwise falls back; never throws", () => {
    fc.assert(
      fc.property(sourceSpec, fc.boolean(), (spec, remoteAvailable) => {
        let descriptor: ReturnType<typeof resolveSource>;
        // Never throws for a valid spec.
        expect(() => {
          descriptor = resolveSource(spec, remoteAvailable);
        }).not.toThrow();

        const hasRemote = spec.remoteUrl !== undefined;

        if (hasRemote && remoteAvailable) {
          expect(descriptor!).toEqual({ kind: "remote", url: spec.remoteUrl });
        } else {
          // Remote unavailable, or no remote configured -> bundled fallback.
          expect(descriptor!).toEqual({ kind: "fallback", ref: spec.fallback });
        }
      }),
      { numRuns: 200 },
    );
  });
});
