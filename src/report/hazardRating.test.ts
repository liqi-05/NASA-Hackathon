import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { deriveHazardRating, hazardOrder } from "./reportLogic";
import type { HazardRating, HazardSample } from "../types";

// Property 11: Hazard rating is valid and monotonic.
// Validates: Requirements 7.3.
//
// For any hazard sample, deriveHazardRating returns a valid category
// (Low, Moderate, or High); and for any two samples where one dominates the
// other componentwise, the dominating sample's rating is >= the other's.

const VALID_RATINGS: readonly HazardRating[] = ["Low", "Moderate", "High"];

/** Per-hazard severity on the documented 0..2 scale. */
const severity = fc.integer({ min: 0, max: 2 });

const hazardSample: fc.Arbitrary<HazardSample> = fc.record({
  slopeSeverity: severity,
  dustSeverity: severity,
  coldSeverity: severity,
});

function dominates(a: HazardSample, b: HazardSample): boolean {
  return (
    a.slopeSeverity >= b.slopeSeverity &&
    a.dustSeverity >= b.dustSeverity &&
    a.coldSeverity >= b.coldSeverity
  );
}

describe("Feature: interplanetary-survival-guide-martian-map, Property 11: Hazard rating is valid and monotonic", () => {
  it("returns a valid category for any hazard sample", () => {
    fc.assert(
      fc.property(hazardSample, (sample) => {
        expect(VALID_RATINGS).toContain(deriveHazardRating(sample));
      }),
      { numRuns: 200 },
    );
  });

  it("is monotonic under componentwise dominance", () => {
    fc.assert(
      fc.property(hazardSample, hazardSample, (a, b) => {
        if (dominates(a, b)) {
          expect(
            hazardOrder(deriveHazardRating(a)),
          ).toBeGreaterThanOrEqual(hazardOrder(deriveHazardRating(b)));
        }
      }),
      { numRuns: 200 },
    );
  });
});
