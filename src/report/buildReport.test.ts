import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { buildReport } from "./reportLogic";
import type { Feature, HazardRating, ReportInput } from "../types";

// --- Generators: each report field is independently present or absent. ---

const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

const elevationGen = fc.option(
  fc.double({ min: -8000, max: 25000, noNaN: true }),
  { nil: undefined },
);

const waterIceFeature: fc.Arbitrary<Feature> = fc.record({
  name: fc.string(),
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
}).map(({ name, lon, lat }) => ({
  type: "Feature",
  properties: { name },
  geometry: { type: "Point", coordinates: [lon, lat] },
}));

const nearestWaterIceGen = fc.option(
  fc.record({
    feature: waterIceFeature,
    distanceKm: fc.double({ min: 0, max: 20000, noNaN: true }),
  }),
  { nil: undefined },
);

const hazardRatingGen = fc.option(
  fc.constantFrom<HazardRating>("Low", "Moderate", "High"),
  { nil: undefined },
);

const resourceHintsGen = fc.option(
  fc.array(fc.string(), { maxLength: 6 }),
  { nil: undefined },
);

const temperatureGen = fc.option(
  fc.double({ min: -150, max: 30, noNaN: true }),
  { nil: undefined },
);

const reportInputGen: fc.Arbitrary<ReportInput> = fc.record({
  location: lonLat,
  elevation: elevationGen,
  nearestWaterIce: nearestWaterIceGen,
  hazardRating: hazardRatingGen,
  resourceHints: resourceHintsGen,
  temperatureC: temperatureGen,
});

/** The five data fields the view must always carry, one entry each. */
const VIEW_FIELDS = [
  "elevation",
  "nearestWaterIce",
  "hazard",
  "resources",
  "temperature",
] as const;

describe("Feature: interplanetary-survival-guide-martian-map, Property 12: Report assembly preserves available fields and flags unavailable ones", () => {
  it("one entry per field; present -> available (value preserved), absent -> unavailable, nothing omitted", () => {
    fc.assert(
      fc.property(reportInputGen, (input) => {
        const view = buildReport(input);

        // Location passes through unchanged.
        expect(view.location).toEqual(input.location);

        // Every report field is present exactly once, never omitted.
        for (const field of VIEW_FIELDS) {
          expect(Object.prototype.hasOwnProperty.call(view, field)).toBe(true);
          expect(view[field]).toBeDefined();
          expect(["available", "unavailable"]).toContain(view[field].status);
        }

        // elevation: available iff input present, carrying its value.
        if (input.elevation !== undefined) {
          expect(view.elevation).toEqual({
            status: "available",
            value: input.elevation,
          });
        } else {
          expect(view.elevation).toEqual({ status: "unavailable" });
        }

        // nearestWaterIce: available iff input present, carrying name + distance.
        if (input.nearestWaterIce !== undefined) {
          expect(view.nearestWaterIce.status).toBe("available");
          const value = (view.nearestWaterIce as { status: "available"; value: { name: string; distanceKm: number } }).value;
          expect(value.distanceKm).toBe(input.nearestWaterIce.distanceKm);
          const name = input.nearestWaterIce.feature.properties?.["name"];
          expect(value.name).toBe(typeof name === "string" ? name : "Unnamed deposit");
        } else {
          expect(view.nearestWaterIce).toEqual({ status: "unavailable" });
        }

        // hazard: available iff input present, carrying its rating.
        if (input.hazardRating !== undefined) {
          expect(view.hazard).toEqual({
            status: "available",
            value: input.hazardRating,
          });
        } else {
          expect(view.hazard).toEqual({ status: "unavailable" });
        }

        // resources: available iff input present, carrying its hints.
        if (input.resourceHints !== undefined) {
          expect(view.resources).toEqual({
            status: "available",
            value: input.resourceHints,
          });
        } else {
          expect(view.resources).toEqual({ status: "unavailable" });
        }

        // temperature: available iff input present, carrying its value.
        if (input.temperatureC !== undefined) {
          expect(view.temperature).toEqual({
            status: "available",
            value: input.temperatureC,
          });
        } else {
          expect(view.temperature).toEqual({ status: "unavailable" });
        }
      }),
      { numRuns: 300 },
    );
  });
});
