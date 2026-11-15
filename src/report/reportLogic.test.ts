import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  buildReport,
  deriveHazardRating,
  hazardOrder,
  nearestWaterIce,
} from "./reportLogic";
import { greatCircleKm, MARS_RADIUS_KM } from "../geo/geodesy";
import type { FeatureCollection, HazardSample, LonLat } from "../types";

const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

function fcOf(points: LonLat[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map((p, i) => ({
      type: "Feature",
      properties: { name: `f${i}` },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

describe("Feature: interplanetary-survival-guide-martian-map, Property 10: nearest water-ice is a true nearest neighbour", () => {
  it("returns a member with minimal great-circle distance", () => {
    fc.assert(
      fc.property(lonLat, fc.array(lonLat, { minLength: 1, maxLength: 30 }), (click, pts) => {
        const r = nearestWaterIce(click, fcOf(pts));
        expect(r).toBeDefined();
        const minDist = Math.min(
          ...pts.map((p) => greatCircleKm(click, p, MARS_RADIUS_KM)),
        );
        expect(r!.distanceKm).toBeCloseTo(minDist, 6);
      }),
      { numRuns: 200 },
    );
  });
  it("undefined only for empty collection", () => {
    expect(nearestWaterIce({ lon: 0, lat: 0 }, fcOf([]))).toBeUndefined();
  });
});

describe("Feature: interplanetary-survival-guide-martian-map, Property 11: hazard rating is valid and monotonic", () => {
  const sev = fc.integer({ min: 0, max: 2 });
  const sample = fc.record({ slopeSeverity: sev, dustSeverity: sev, coldSeverity: sev });
  it("always returns a valid category", () => {
    fc.assert(
      fc.property(sample, (s: HazardSample) => {
        expect(["Low", "Moderate", "High"]).toContain(deriveHazardRating(s));
      }),
      { numRuns: 200 },
    );
  });
  it("is monotonic under componentwise dominance", () => {
    fc.assert(
      fc.property(sample, sample, (a: HazardSample, b: HazardSample) => {
        const dominates =
          a.slopeSeverity >= b.slopeSeverity &&
          a.dustSeverity >= b.dustSeverity &&
          a.coldSeverity >= b.coldSeverity;
        if (dominates) {
          expect(hazardOrder(deriveHazardRating(a))).toBeGreaterThanOrEqual(
            hazardOrder(deriveHazardRating(b)),
          );
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("Feature: interplanetary-survival-guide-martian-map, Property 12: report assembly preserves present fields and flags absent ones", () => {
  it("one entry per field; present->available, absent->unavailable", () => {
    fc.assert(
      fc.property(
        fc.option(fc.double({ min: -8000, max: 25000, noNaN: true }), { nil: undefined }),
        fc.option(fc.constantFrom("Low", "Moderate", "High"), { nil: undefined }),
        fc.option(fc.double({ min: -150, max: 30, noNaN: true }), { nil: undefined }),
        (elevation, hazardRating, temperatureC) => {
          const v = buildReport({ location: { lon: 0, lat: 0 }, elevation, hazardRating: hazardRating as any, temperatureC });
          expect(v.elevation.status).toBe(elevation !== undefined ? "available" : "unavailable");
          expect(v.hazard.status).toBe(hazardRating !== undefined ? "available" : "unavailable");
          expect(v.temperature.status).toBe(temperatureC !== undefined ? "available" : "unavailable");
        },
      ),
      { numRuns: 200 },
    );
  });
});
