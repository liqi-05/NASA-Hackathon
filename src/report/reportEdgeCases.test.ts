import { describe, it, expect } from "vitest";
import { deriveHazardRating, nearestWaterIce } from "./reportLogic";
import { assembleReportInput } from "./SurvivalReport";
import { MARS_RADIUS_KM } from "../geo/geodesy";
import type { Feature, FeatureCollection, LonLat } from "../types";

function pointFeature(
  lon: number,
  lat: number,
  properties: Record<string, unknown> | null = null,
): Feature {
  return {
    type: "Feature",
    properties,
    geometry: { type: "Point", coordinates: [lon, lat] },
  };
}

function fcOf(features: Feature[]): FeatureCollection {
  return { type: "FeatureCollection", features };
}

const EMPTY: FeatureCollection = fcOf([]);

/** A dataset bundle with every layer empty by default; override per test. */
function datasets(overrides: Partial<Record<
  "waterIce" | "slopes" | "dustStorm" | "extremeCold" | "resources" | "temperature",
  FeatureCollection
>> = {}) {
  return {
    waterIce: EMPTY,
    slopes: EMPTY,
    dustStorm: EMPTY,
    extremeCold: EMPTY,
    resources: EMPTY,
    temperature: EMPTY,
    ...overrides,
  };
}

describe("nearestWaterIce — example/edge cases (Requirement 7.2)", () => {
  it("returns the only feature for a single-feature dataset", () => {
    const click: LonLat = { lon: 10, lat: 20 };
    const only = pointFeature(-30, -45, { name: "Lone Deposit" });
    const result = nearestWaterIce(click, fcOf([only]));

    expect(result).toBeDefined();
    expect(result!.feature).toBe(only);
    expect(result!.distanceKm).toBeGreaterThan(0);
  });

  it("reports ~0 distance when the click is exactly at a feature", () => {
    const click: LonLat = { lon: 42.5, lat: -17.25 };
    const atClick = pointFeature(click.lon, click.lat, { name: "Here" });
    const far = pointFeature(100, 60, { name: "Far" });
    const result = nearestWaterIce(click, fcOf([far, atClick]));

    expect(result).toBeDefined();
    expect(result!.feature).toBe(atClick);
    expect(result!.distanceKm).toBeCloseTo(0, 6);
  });

  it("picks a coincident single feature with distance ~0", () => {
    const click: LonLat = { lon: 0, lat: 0 };
    const coincident = pointFeature(0, 0, { name: "Origin" });
    const result = nearestWaterIce(click, fcOf([coincident]));

    expect(result).toBeDefined();
    expect(result!.feature).toBe(coincident);
    expect(result!.distanceKm).toBeCloseTo(0, 6);
  });
});

describe("deriveHazardRating — boundary cases (Requirement 7.3)", () => {
  it("rates Low when no hazard is present (all severities 0)", () => {
    expect(
      deriveHazardRating({ slopeSeverity: 0, dustSeverity: 0, coldSeverity: 0 }),
    ).toBe("Low");
  });

  it("rates Moderate when exactly one hazard is present (severity 1)", () => {
    expect(
      deriveHazardRating({ slopeSeverity: 0, dustSeverity: 1, coldSeverity: 0 }),
    ).toBe("Moderate");
  });

  it("rates High when any hazard is severe (severity 2)", () => {
    expect(
      deriveHazardRating({ slopeSeverity: 2, dustSeverity: 0, coldSeverity: 0 }),
    ).toBe("High");
    // High dominates even when other hazards are merely present.
    expect(
      deriveHazardRating({ slopeSeverity: 1, dustSeverity: 1, coldSeverity: 2 }),
    ).toBe("High");
  });
});

describe("hazard field — no-data vs Low distinction (Requirements 7.3, 7.5)", () => {
  const noElevation = async (): Promise<number | undefined> => undefined;
  const click: LonLat = { lon: 0, lat: 0 };

  it("leaves the hazard rating unset when no hazard data exists at all", async () => {
    const input = await assembleReportInput(click, datasets(), noElevation);
    // No-data is distinct from Low: the field is absent, rendered as "data unavailable".
    expect(input.hazardRating).toBeUndefined();
  });

  it("derives Low (not unavailable) when hazard data exists but is benign nearby", async () => {
    // Hazard features exist (so data is available) but all sit far outside the
    // sample radius, so the nearby severity is 0 -> Low.
    const faraway = fcOf([pointFeature(179, 85, { severity: 2 })]);
    const input = await assembleReportInput(
      click,
      datasets({ slopes: faraway }),
      noElevation,
    );
    expect(input.hazardRating).toBe("Low");
  });

  it("derives Moderate when a present (severity 1) hazard is nearby", async () => {
    const nearModerate = fcOf([pointFeature(0, 0, { severity: 1 })]);
    const input = await assembleReportInput(
      click,
      datasets({ dustStorm: nearModerate }),
      noElevation,
    );
    expect(input.hazardRating).toBe("Moderate");
  });

  it("derives High when a severe (severity 2) hazard is nearby", async () => {
    const nearSevere = fcOf([pointFeature(0, 0, { severity: 2 })]);
    const input = await assembleReportInput(
      click,
      datasets({ extremeCold: nearSevere }),
      noElevation,
    );
    expect(input.hazardRating).toBe("High");
  });
});

describe("geodesy sanity for edge-case distances", () => {
  it("MARS_RADIUS_KM is the IAU Mars mean radius", () => {
    expect(MARS_RADIUS_KM).toBeCloseTo(3389.5, 6);
  });
});
