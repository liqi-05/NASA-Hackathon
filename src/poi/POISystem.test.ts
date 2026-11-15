import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createPOISystem } from "./POISystem";
import type { POI } from "../types";

// Arbitrary POI. Titles and descriptions may be any text (including empty,
// whitespace, and unicode) so the containment property is exercised broadly.
const poiArb: fc.Arbitrary<POI> = fc.record({
  id: fc.string({ minLength: 1, maxLength: 24 }),
  title: fc.string({ maxLength: 80 }),
  description: fc.string({ maxLength: 200 }),
  location: fc.record({
    lon: fc.double({ min: -180, max: 180, noNaN: true }),
    lat: fc.double({ min: -89, max: 89, noNaN: true }),
  }),
});

describe("Feature: interplanetary-survival-guide-martian-map, Property 8: POI popups contain the POI title and description", () => {
  it("rendered popup content carries the POI's own title and description", () => {
    fc.assert(
      fc.property(poiArb, (poi) => {
        const system = createPOISystem([poi]);
        const content = system.renderPopup(poi);

        // The popup identifies the POI it was rendered for.
        expect(content.poiId).toBe(poi.id);

        // The popup contains the POI's title text verbatim.
        expect(content.title).toContain(poi.title);

        // The popup contains the POI's descriptive content verbatim.
        expect(content.description).toContain(poi.description);
      }),
      { numRuns: 200 },
    );
  });
});
