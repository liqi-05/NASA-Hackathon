import type { Feature, LonLat, Position } from "../types";

/** Mars volumetric mean radius in km (IAU). */
export const MARS_RADIUS_KM = 3389.5;

const DEG2RAD = Math.PI / 180;

/**
 * Great-circle (haversine) distance between two lon/lat points on a sphere of
 * the given radius. Symmetric, non-negative, zero for identical points.
 */
export function greatCircleKm(
  a: LonLat,
  b: LonLat,
  radiusKm: number = MARS_RADIUS_KM,
): number {
  const dLat = (b.lat - a.lat) * DEG2RAD;
  const dLon = (b.lon - a.lon) * DEG2RAD;
  const lat1 = a.lat * DEG2RAD;
  const lat2 = b.lat * DEG2RAD;

  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  // Clamp to [0,1] to guard against FP drift before asin.
  const c = 2 * Math.asin(Math.min(1, Math.sqrt(h)));
  return radiusKm * c;
}

function ringCentroid(ring: Position[]): LonLat {
  // Simple average of ring vertices (sufficient for small demo polygons).
  let lon = 0;
  let lat = 0;
  const n = ring.length;
  for (const [x, y] of ring) {
    lon += x;
    lat += y;
  }
  return { lon: lon / n, lat: lat / n };
}

/** Representative point for a feature: the point itself, or a polygon centroid. */
export function featurePoint(f: Feature): LonLat {
  const g = f.geometry;
  switch (g.type) {
    case "Point":
      return { lon: g.coordinates[0], lat: g.coordinates[1] };
    case "Polygon":
      return ringCentroid(g.coordinates[0]);
    case "MultiPolygon":
      return ringCentroid(g.coordinates[0][0]);
  }
}
