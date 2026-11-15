import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createPOISystem } from "./POISystem";
import type { POI } from "../types";

const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

// Distinct ids so the POI set is well-formed (a POI is identified by its id).
const poiList = fc
  .uniqueArray(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 12 }),
      title: fc.string(),
      description: fc.string(),
      location: lonLat,
    }),
    { selector: (p) => p.id, maxLength: 30 },
  )
  .map((ps) => ps as POI[]);

describe("Feature: interplanetary-survival-guide-martian-map, Property 7: Each POI produces exactly one marker", () => {
  it("buildMarkers is a one-to-one mapping by id with matching coordinates", () => {
    fc.assert(
      fc.property(poiList, (pois) => {
        const system = createPOISystem(pois);
        const markers = system.buildMarkers(pois);

        // Exactly one marker per POI.
        expect(markers).toHaveLength(pois.length);

        // Mapping is one-to-one by id: marker ids are unique and match POI ids.
        const markerIds = markers.map((m) => m.poiId);
        expect(new Set(markerIds).size).toBe(markerIds.length);
        expect(new Set(markerIds)).toEqual(new Set(pois.map((p) => p.id)));

        // Each marker's coordinates equal its POI's location.
        const byId = new Map(pois.map((p) => [p.id, p]));
        for (const marker of markers) {
          const poi = byId.get(marker.poiId);
          expect(poi).toBeDefined();
          expect(marker.location).toEqual(poi!.location);
        }
      }),
      { numRuns: 200 },
    );
  });
});
