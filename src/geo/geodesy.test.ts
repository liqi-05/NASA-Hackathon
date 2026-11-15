import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { greatCircleKm, MARS_RADIUS_KM } from "./geodesy";
import type { LonLat } from "../types";

const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

// Groundwork for Property 10 (Nearest water-ice is a true nearest neighbor):
// the great-circle distance helper must be a well-behaved metric component —
// symmetric, non-negative, and zero for coincident points.
describe("Feature: interplanetary-survival-guide-martian-map, Property 10: nearest water-ice is a true nearest neighbor (great-circle helper groundwork)", () => {
  it("is symmetric: d(a,b) == d(b,a)", () => {
    fc.assert(
      fc.property(lonLat, lonLat, (a: LonLat, b: LonLat) => {
        expect(greatCircleKm(a, b, MARS_RADIUS_KM)).toBeCloseTo(
          greatCircleKm(b, a, MARS_RADIUS_KM),
          9,
        );
      }),
      { numRuns: 200 },
    );
  });

  it("is non-negative for any pair of points", () => {
    fc.assert(
      fc.property(lonLat, lonLat, (a: LonLat, b: LonLat) => {
        expect(greatCircleKm(a, b, MARS_RADIUS_KM)).toBeGreaterThanOrEqual(0);
      }),
      { numRuns: 200 },
    );
  });

  it("is zero for identical points", () => {
    fc.assert(
      fc.property(lonLat, (a: LonLat) => {
        expect(greatCircleKm(a, a, MARS_RADIUS_KM)).toBeCloseTo(0, 9);
      }),
      { numRuns: 200 },
    );
  });
});
