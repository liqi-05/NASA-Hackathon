import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { nearestWaterIce } from "./reportLogic";
import { featurePoint, greatCircleKm, MARS_RADIUS_KM } from "../geo/geodesy";
import type { FeatureCollection, LonLat } from "../types";

// Arbitrary lon/lat point. Latitude kept just inside the poles to avoid
// degenerate antipodal artefacts; the function itself handles any valid input.
const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

/** Build a point FeatureCollection from a list of lon/lat positions. */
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

/** Non-empty collection plus a click; the click sometimes coincides with a feature. */
const collectionAndClick = fc
  .array(lonLat, { minLength: 1, maxLength: 40 })
  .chain((pts) =>
    fc.record({
      pts: fc.constant(pts),
      // Click is either an arbitrary (often far) point, or exactly one of the
      // existing features (coincident case), so both extremes are exercised.
      click: fc.oneof(lonLat, fc.constantFrom(...pts)),
    }),
  );

describe("Feature: interplanetary-survival-guide-martian-map, Property 10: Nearest water-ice is a true nearest neighbor", () => {
  it("returns a dataset member that minimizes great-circle distance, with a matching reported distance", () => {
    fc.assert(
      fc.property(collectionAndClick, ({ pts, click }) => {
        const collection = fcOf(pts);
        const result = nearestWaterIce(click, collection);

        // Non-empty dataset => a result is always produced.
        expect(result).toBeDefined();
        const { feature, distanceKm } = result!;

        // The returned feature is a member of the dataset.
        expect(collection.features).toContain(feature);

        // The reported distance equals the great-circle distance from the
        // click to that feature's representative point.
        const actual = greatCircleKm(click, featurePoint(feature), MARS_RADIUS_KM);
        expect(distanceKm).toBeCloseTo(actual, 9);

        // No other member has a strictly smaller great-circle distance.
        for (const other of collection.features) {
          const d = greatCircleKm(click, featurePoint(other), MARS_RADIUS_KM);
          expect(d).toBeGreaterThanOrEqual(distanceKm);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("reports (near) zero distance when the click coincides with a feature", () => {
    fc.assert(
      fc.property(fc.array(lonLat, { minLength: 1, maxLength: 20 }), lonLat, (rest, hit) => {
        // Place a feature exactly at `hit` among other arbitrary features.
        const collection = fcOf([...rest, hit]);
        const result = nearestWaterIce(hit, collection);
        expect(result).toBeDefined();
        // Distance to the coincident feature is zero, so the minimum is zero.
        expect(result!.distanceKm).toBeCloseTo(0, 9);
      }),
      { numRuns: 200 },
    );
  });

  it("returns undefined only for an empty collection", () => {
    expect(nearestWaterIce({ lon: 0, lat: 0 }, fcOf([]))).toBeUndefined();
  });
});
