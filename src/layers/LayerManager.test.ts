import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { createLayerManager, DEFAULT_LAYERS } from "./LayerManager";
import type { DataProvider } from "../data/DataProvider";
import type { FeatureCollection } from "../types";

// The visibility state under test is pure in-memory state when no Cesium Viewer
// is supplied, so a minimal DataProvider stub is sufficient — the operations
// exercised here (register/setVisible/isVisible/toggle) never call load().
const stubDataProvider: DataProvider = {
  getLayerData: async (): Promise<FeatureCollection> => ({
    type: "FeatureCollection",
    features: [],
  }),
  resolveImagerySource: () => ({ kind: "fallback", ref: { sample: "", kind: "imagery" } }),
  resolveTerrainSource: () => ({ kind: "fallback", ref: { sample: "", kind: "terrain" } }),
};

const LAYER_IDS = DEFAULT_LAYERS.map((d) => d.id);

// A visibility operation on a specific layer: show, hide, or toggle.
type Op =
  | { kind: "show"; layerId: string }
  | { kind: "hide"; layerId: string }
  | { kind: "toggle"; layerId: string };

const opArb: fc.Arbitrary<Op> = fc.record({
  kind: fc.constantFrom("show", "hide", "toggle") as fc.Arbitrary<Op["kind"]>,
  layerId: fc.constantFrom(...LAYER_IDS),
});

/** Reference model: fold operations over the initial default-visibility map. */
function expectedVisibility(ops: Op[]): Map<string, boolean> {
  const state = new Map<string, boolean>();
  for (const d of DEFAULT_LAYERS) state.set(d.id, d.defaultVisible);
  for (const op of ops) {
    if (op.kind === "show") state.set(op.layerId, true);
    else if (op.kind === "hide") state.set(op.layerId, false);
    else state.set(op.layerId, !(state.get(op.layerId) ?? false));
  }
  return state;
}

describe("Feature: interplanetary-survival-guide-martian-map, Property 5: Layer visibility reflects the last toggle", () => {
  it("reported visibility equals the state produced by the last operation", () => {
    fc.assert(
      fc.property(fc.array(opArb, { maxLength: 50 }), (ops) => {
        const lm = createLayerManager(stubDataProvider);
        lm.register(DEFAULT_LAYERS);

        for (const op of ops) {
          if (op.kind === "show") lm.setVisible(op.layerId, true);
          else if (op.kind === "hide") lm.setVisible(op.layerId, false);
          else lm.toggle(op.layerId);
        }

        const expected = expectedVisibility(ops);
        for (const id of LAYER_IDS) {
          expect(lm.isVisible(id)).toBe(expected.get(id));
        }
      }),
      { numRuns: 200 },
    );
  });

  it("setting the same visibility state twice is idempotent", () => {
    fc.assert(
      fc.property(
        fc.array(opArb, { maxLength: 50 }),
        fc.constantFrom(...LAYER_IDS),
        fc.boolean(),
        (ops, layerId, visible) => {
          const lm = createLayerManager(stubDataProvider);
          lm.register(DEFAULT_LAYERS);
          for (const op of ops) {
            if (op.kind === "show") lm.setVisible(op.layerId, true);
            else if (op.kind === "hide") lm.setVisible(op.layerId, false);
            else lm.toggle(op.layerId);
          }

          lm.setVisible(layerId, visible);
          const after1 = lm.isVisible(layerId);
          lm.setVisible(layerId, visible);
          const after2 = lm.isVisible(layerId);

          // Applying the same visibility state a second time changes nothing.
          expect(after1).toBe(visible);
          expect(after2).toBe(after1);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("two toggles return a layer to its prior visibility", () => {
    fc.assert(
      fc.property(fc.constantFrom(...LAYER_IDS), (layerId) => {
        const lm = createLayerManager(stubDataProvider);
        lm.register(DEFAULT_LAYERS);
        const before = lm.isVisible(layerId);
        lm.toggle(layerId);
        expect(lm.isVisible(layerId)).toBe(!before);
        lm.toggle(layerId);
        expect(lm.isVisible(layerId)).toBe(before);
      }),
      { numRuns: 100 },
    );
  });
});
