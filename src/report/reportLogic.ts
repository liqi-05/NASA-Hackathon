import type {
  Feature,
  FeatureCollection,
  HazardRating,
  HazardSample,
  LonLat,
  ReportInput,
  SurvivalReportView,
} from "../types";
import { featurePoint, greatCircleKm, MARS_RADIUS_KM } from "../geo/geodesy";

/**
 * True nearest-neighbour over a water/ice FeatureCollection by great-circle
 * distance on the Mars radius. Returns undefined only when the collection is empty.
 */
export function nearestWaterIce(
  click: LonLat,
  fc: FeatureCollection,
): { feature: Feature; distanceKm: number } | undefined {
  let best: { feature: Feature; distanceKm: number } | undefined;
  for (const f of fc.features) {
    const d = greatCircleKm(click, featurePoint(f), MARS_RADIUS_KM);
    if (!best || d < best.distanceKm) best = { feature: f, distanceKm: d };
  }
  return best;
}

/**
 * Maps a hazard sample to a category. Monotonic in each component: intensifying
 * any hazard never lowers the rating. No-data is handled by the caller (absent
 * input -> "data unavailable"), distinct from "Low".
 */
export function deriveHazardRating(h: HazardSample): HazardRating {
  const score = Math.max(h.slopeSeverity, h.dustSeverity, h.coldSeverity);
  return score >= 2 ? "High" : score >= 1 ? "Moderate" : "Low";
}

/** Numeric order for comparing ratings (used by tests / sorting). */
export function hazardOrder(r: HazardRating): number {
  return r === "High" ? 2 : r === "Moderate" ? 1 : 0;
}

/** Human-readable name for a water/ice feature. */
function featureName(f: Feature): string {
  const n = f.properties?.["name"];
  return typeof n === "string" ? n : "Unnamed deposit";
}

/**
 * Pure report assembly. Produces exactly one entry per field; present inputs
 * become available fields, absent inputs become explicit "data unavailable".
 * No field is ever omitted.
 */
export function buildReport(input: ReportInput): SurvivalReportView {
  return {
    location: input.location,
    elevation:
      input.elevation !== undefined
        ? { status: "available", value: input.elevation }
        : { status: "unavailable" },
    nearestWaterIce:
      input.nearestWaterIce !== undefined
        ? {
            status: "available",
            value: {
              name: featureName(input.nearestWaterIce.feature),
              distanceKm: input.nearestWaterIce.distanceKm,
            },
          }
        : { status: "unavailable" },
    hazard:
      input.hazardRating !== undefined
        ? { status: "available", value: input.hazardRating }
        : { status: "unavailable" },
    resources:
      input.resourceHints !== undefined
        ? { status: "available", value: input.resourceHints }
        : { status: "unavailable" },
    temperature:
      input.temperatureC !== undefined
        ? { status: "available", value: input.temperatureC }
        : { status: "unavailable" },
  };
}
