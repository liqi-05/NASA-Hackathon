import { describe, it, expect } from "vitest";
import fc from "fast-check";
import {
  assembleReportInput,
  createReportController,
} from "./SurvivalReport";
import { buildReport } from "./reportLogic";
import type { FeatureCollection, LonLat, SurvivalReportView } from "../types";

const lonLat = fc.record({
  lon: fc.double({ min: -180, max: 180, noNaN: true }),
  lat: fc.double({ min: -89, max: 89, noNaN: true }),
});

/** Builds a point FeatureCollection carrying the given per-feature properties. */
function fcOf(points: Array<{ p: LonLat; props?: Record<string, unknown> }>): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: points.map(({ p, props }, i) => ({
      type: "Feature",
      properties: { name: `f${i}`, ...(props ?? {}) },
      geometry: { type: "Point", coordinates: [p.lon, p.lat] },
    })),
  };
}

/**
 * Arbitrary non-trivial datasets so each clicked location yields distinct
 * water-ice / hazard / resource / temperature fields — this makes carry-over
 * from a prior location observable if it ever happened.
 */
const datasets = fc
  .record({
    waterIce: fc.array(lonLat, { minLength: 1, maxLength: 6 }),
    slopes: fc.array(fc.record({ p: lonLat, sev: fc.integer({ min: 0, max: 2 }) }), { maxLength: 4 }),
    dustStorm: fc.array(fc.record({ p: lonLat, sev: fc.integer({ min: 0, max: 2 }) }), { maxLength: 4 }),
    extremeCold: fc.array(fc.record({ p: lonLat, sev: fc.integer({ min: 0, max: 2 }) }), { maxLength: 4 }),
    resources: fc.array(fc.record({ p: lonLat, hints: fc.array(fc.string(), { maxLength: 3 }) }), { maxLength: 4 }),
    temperature: fc.array(fc.record({ p: lonLat, t: fc.double({ min: -150, max: 30, noNaN: true }) }), { maxLength: 4 }),
  })
  .map((d) => ({
    waterIce: fcOf(d.waterIce.map((p) => ({ p }))),
    slopes: fcOf(d.slopes.map(({ p, sev }) => ({ p, props: { severity: sev } }))),
    dustStorm: fcOf(d.dustStorm.map(({ p, sev }) => ({ p, props: { severity: sev } }))),
    extremeCold: fcOf(d.extremeCold.map(({ p, sev }) => ({ p, props: { severity: sev } }))),
    resources: fcOf(d.resources.map(({ p, hints }) => ({ p, props: { hints } }))),
    temperature: fcOf(d.temperature.map(({ p, t }) => ({ p, props: { temperatureC: t } }))),
  }));

/** Deterministic elevation sampler keyed on the location so views differ. */
function makeSampler(): (p: LonLat) => Promise<number | undefined> {
  return (p: LonLat) => Promise.resolve(Math.round((p.lon + p.lat) * 10));
}

describe("Feature: interplanetary-survival-guide-martian-map, Property 13: A new click fully replaces the report", () => {
  it("final rendered view equals buildReport for the final location only", async () => {
    await fc.assert(
      fc.asyncProperty(
        datasets,
        fc.array(lonLat, { minLength: 1, maxLength: 8 }),
        async (ds, clicks) => {
          let rendered: SurvivalReportView | undefined;
          const controller = createReportController(ds, makeSampler(), (v) => {
            rendered = v;
          });

          // Process the whole sequence; each click awaited so the controller
          // renders in order (synchronous sampler => each is the latest).
          for (const c of clicks) {
            await controller(c);
          }

          const last = clicks[clicks.length - 1]!;
          const expectedInput = await assembleReportInput(last, ds, makeSampler());
          const expected = buildReport(expectedInput);

          expect(rendered).toEqual(expected);
          // Location carries nothing from prior clicks.
          expect(rendered!.location).toEqual(last);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("discards late async results from superseded clicks (out-of-order resolution)", async () => {
    await fc.assert(
      fc.asyncProperty(
        datasets,
        fc.array(lonLat, { minLength: 2, maxLength: 6 }),
        async (ds, clicks) => {
          // Sampler that resolves earlier clicks LATER (reverse delays) so a
          // superseded click's async result arrives after the final click's.
          const total = clicks.length;
          let callIndex = 0;
          const sampleElevation = (p: LonLat): Promise<number | undefined> => {
            const idx = callIndex++;
            // Earlier clicks (small idx) get longer delays.
            const delay = (total - idx) * 2;
            return new Promise((resolve) =>
              setTimeout(() => resolve(Math.round((p.lon + p.lat) * 10)), delay),
            );
          };

          let rendered: SurvivalReportView | undefined;
          const controller = createReportController(ds, sampleElevation, (v) => {
            rendered = v;
          });

          // Fire all clicks without awaiting in between, then await settle.
          await Promise.all(clicks.map((c) => controller(c)));

          const last = clicks[clicks.length - 1]!;
          const expectedInput = await assembleReportInput(last, ds, makeSampler());
          const expected = buildReport(expectedInput);

          // Despite out-of-order async completion, the view reflects the final
          // click only — late results from superseded clicks are discarded.
          expect(rendered).toEqual(expected);
          expect(rendered!.location).toEqual(last);
        },
      ),
      { numRuns: 150 },
    );
  });
});
