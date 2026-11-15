import type {
  FeatureCollection,
  HazardSample,
  LonLat,
  ReportInput,
  SurvivalReportView,
} from "../types";
import { featurePoint, greatCircleKm, MARS_RADIUS_KM } from "../geo/geodesy";
import { buildReport, deriveHazardRating, nearestWaterIce } from "./reportLogic";

/** How close (km) a hazard/resource/temperature feature must be to count. */
const SAMPLE_RADIUS_KM = 600;

interface Datasets {
  waterIce: FeatureCollection;
  slopes: FeatureCollection;
  dustStorm: FeatureCollection;
  extremeCold: FeatureCollection;
  resources: FeatureCollection;
  temperature: FeatureCollection;
}

/** Severity of the nearest feature within SAMPLE_RADIUS_KM, else 0. */
function nearbySeverity(click: LonLat, fc: FeatureCollection): number {
  let best = 0;
  let bestDist = Infinity;
  for (const f of fc.features) {
    const d = greatCircleKm(click, featurePoint(f), MARS_RADIUS_KM);
    if (d <= SAMPLE_RADIUS_KM && d < bestDist) {
      bestDist = d;
      const sev = f.properties?.["severity"];
      best = typeof sev === "number" ? sev : 1;
    }
  }
  return best;
}

function hasAnyHazardData(ds: Datasets): boolean {
  return (
    ds.slopes.features.length > 0 ||
    ds.dustStorm.features.length > 0 ||
    ds.extremeCold.features.length > 0
  );
}

function nearbyResourceHints(click: LonLat, fc: FeatureCollection): string[] | undefined {
  let best: string[] | undefined;
  let bestDist = Infinity;
  for (const f of fc.features) {
    const d = greatCircleKm(click, featurePoint(f), MARS_RADIUS_KM);
    if (d <= SAMPLE_RADIUS_KM && d < bestDist) {
      bestDist = d;
      const hints = f.properties?.["hints"];
      best = Array.isArray(hints) ? (hints as string[]) : [];
    }
  }
  return best;
}

function nearbyTemperature(click: LonLat, fc: FeatureCollection): number | undefined {
  let best: number | undefined;
  let bestDist = Infinity;
  for (const f of fc.features) {
    const d = greatCircleKm(click, featurePoint(f), MARS_RADIUS_KM);
    if (d < bestDist) {
      bestDist = d;
      const t = f.properties?.["temperatureC"];
      if (typeof t === "number") best = t;
    }
  }
  return best;
}

/**
 * Assembles a ReportInput for a click from the available datasets + an elevation
 * sampler. Absent data yields undefined fields (rendered as "data unavailable").
 */
export async function assembleReportInput(
  click: LonLat,
  ds: Datasets,
  sampleElevation: (p: LonLat) => Promise<number | undefined>,
): Promise<ReportInput> {
  const elevation = await sampleElevation(click);

  const nwi = nearestWaterIce(click, ds.waterIce);

  let hazardRating: ReportInput["hazardRating"];
  if (hasAnyHazardData(ds)) {
    const sample: HazardSample = {
      slopeSeverity: nearbySeverity(click, ds.slopes),
      dustSeverity: nearbySeverity(click, ds.dustStorm),
      coldSeverity: nearbySeverity(click, ds.extremeCold),
    };
    hazardRating = deriveHazardRating(sample);
  }

  const resourceHints = nearbyResourceHints(click, ds.resources);
  const temperatureC = nearbyTemperature(click, ds.temperature);

  return {
    location: click,
    elevation,
    nearestWaterIce: nwi,
    hazardRating,
    resourceHints,
    temperatureC,
  };
}

/**
 * Click controller with last-write-wins semantics. Each click increments a
 * token; late async results from a superseded click are discarded, so the
 * rendered report always reflects the newest click.
 */
export function createReportController(
  ds: Datasets,
  sampleElevation: (p: LonLat) => Promise<number | undefined>,
  render: (view: SurvivalReportView) => void,
): (click: LonLat) => Promise<void> {
  let latestToken = 0;

  return async function handleClick(click: LonLat): Promise<void> {
    const token = ++latestToken;
    const input = await assembleReportInput(click, ds, sampleElevation);
    if (token !== latestToken) return; // superseded by a newer click
    render(buildReport(input));
  };
}
