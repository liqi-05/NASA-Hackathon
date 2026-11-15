import { describe, it, expect, vi } from "vitest";
import fc from "fast-check";
import { createPOISystem } from "./POISystem";
import type { POI } from "../types";

const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

// A well-formed POI set: ids are distinct (a POI is identified by its id).
const poiList = fc
  .uniqueArray(
    fc.record({
      id: fc.string({ minLength: 1, maxLength: 12 }),
      title: fc.string(),
      description: fc.string(),
      location: lonLat,
    }),
    { selector: (p) => p.id, minLength: 1, maxLength: 10 },
  )
  .map((ps) => ps as POI[]);

type Op = { kind: "select"; poiId: string } | { kind: "dismiss" };

// A sequence of operations drawn from the given POI set. select targets are a
// mix of real POI ids and arbitrary (possibly unknown) ids so selection of a
// non-existent POI is also exercised.
function opsArb(pois: POI[]): fc.Arbitrary<Op[]> {
  const knownId = fc.constantFrom(...pois.map((p) => p.id));
  const selectOp = fc
    .oneof(knownId, fc.string({ minLength: 1, maxLength: 12 }))
    .map((poiId): Op => ({ kind: "select", poiId }));
  const dismissOp = fc.constant<Op>({ kind: "dismiss" });
  return fc.array(fc.oneof(selectOp, dismissOp), { maxLength: 40 });
}

describe("Feature: interplanetary-survival-guide-martian-map, Property 9: At most one POI popup is open", () => {
  it("after any select/dismiss sequence at most one popup is open, and dismiss leaves zero", () => {
    fc.assert(
      fc.property(
        poiList.chain((pois) => fc.tuple(fc.constant(pois), opsArb(pois))),
        ([pois, ops]) => {
          // Stub the camera-framing hook: select may call GlobeRenderer.flyTo
          // via onFrame, which has no bearing on the popup invariant here.
          const onFrame = vi.fn();
          const system = createPOISystem(pois, { onFrame });

          const known = new Set(pois.map((p) => p.id));

          // No popup is open before any operation.
          expect(system.openPopupCount()).toBe(0);

          for (const op of ops) {
            if (op.kind === "select") {
              system.select(op.poiId);
            } else {
              system.dismiss();
            }

            const count = system.openPopupCount();

            // Invariant: never more than one popup open after any operation.
            expect(count === 0 || count === 1).toBe(true);

            if (op.kind === "dismiss") {
              // A dismiss always results in zero open popups.
              expect(count).toBe(0);
            } else if (known.has(op.poiId)) {
              // Selecting a real POI opens exactly its popup.
              expect(count).toBe(1);
              expect(system.openPopupId()).toBe(op.poiId);
            }

            // The open-popup count and id stay consistent at every step.
            if (count === 0) {
              expect(system.openPopupId()).toBeUndefined();
            } else {
              expect(system.openPopupId()).toBeDefined();
            }
          }
        },
      ),
      { numRuns: 200 },
    );
  });
});
