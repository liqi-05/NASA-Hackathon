import {
  CustomHeightmapTerrainProvider,
  Ellipsoid,
  GeographicTilingScheme,
} from "cesium";

/**
 * Real Mars topography from NASA Mars Trek's MOLA DEM tileset.
 *
 * Trek serves the global MOLA digital elevation model as 256x256 8-bit
 * grayscale PNG tiles in a standard WMTS (z / row / col == z/y/x) geographic
 * layout (two tiles wide at level 0). We decode each tile's luminance into a
 * height in metres and feed it to Cesium's CustomHeightmapTerrainProvider, so
 * the globe gets genuine relief (Olympus Mons, Valles Marineris, Hellas) that
 * reads correctly from orbit and from tilted, near-surface views.
 *
 * 8-bit depth gives 256 steps across Mars' elevation span, so relief is coarse
 * (~115 m/step). That is plenty for recognizable global and oblique terrain;
 * the vertical exaggeration applied by the renderer makes it clearly 3D.
 */

/** NASA Mars Trek MOLA DEM (8-bit) WMTS tile template, {z}/{y}/{x}. */
export const MOLA_DEM_URL =
  "https://trek.nasa.gov/tiles/Mars/EQ/Mars_MGS_MOLA_DEM_mosaic_global_463m_8/1.0.0/default/default028mm/{z}/{y}/{x}.png";

// MOLA elevation range relative to the Mars datum (metres). The 8-bit DEM maps
// its [min, max] linearly onto 0..255.
const MOLA_MIN_M = -8200;
const MOLA_MAX_M = 21_300;
const MOLA_SPAN_M = MOLA_MAX_M - MOLA_MIN_M;

/** Height sampling resolution per tile (33x33 is a good quality/perf balance). */
const SAMPLES = 32; // width/height = SAMPLES + 1 vertices

interface MolaTerrainOptions {
  ellipsoid: Ellipsoid;
  /** Override the DEM tile URL template (e.g. from config). */
  urlTemplate?: string;
  /** Multiply decoded heights to exaggerate relief. Default 1. */
  verticalExaggeration?: number;
  /** Fetch implementation (injectable for tests). Defaults to global fetch. */
  fetchFn?: typeof fetch;
}

/**
 * Builds a CustomHeightmapTerrainProvider backed by the MOLA DEM tiles.
 * Tiles are fetched, decoded to luminance via an OffscreenCanvas/canvas, and
 * downsampled to a (SAMPLES+1)^2 height grid. Missing/failed tiles resolve to a
 * flat (zero-height) grid so the globe never breaks.
 */
export function createMarsTerrainProvider(
  opts: MolaTerrainOptions,
): CustomHeightmapTerrainProvider {
  const urlTemplate = opts.urlTemplate ?? MOLA_DEM_URL;
  const exaggeration = opts.verticalExaggeration ?? 1;
  const fetchFn = opts.fetchFn ?? globalThis.fetch?.bind(globalThis);
  const width = SAMPLES + 1;
  const height = SAMPLES + 1;

  // Simple in-memory tile cache to avoid refetching while panning.
  const cache = new Map<string, Promise<Float32Array>>();

  function tileUrl(x: number, y: number, level: number): string {
    return urlTemplate
      .replace("{z}", String(level))
      .replace("{y}", String(y))
      .replace("{x}", String(x));
  }

  async function decodeTile(url: string): Promise<Float32Array> {
    const flat = new Float32Array(width * height); // all zeros
    if (!fetchFn) return flat;
    try {
      const res = await fetchFn(url);
      if (!res.ok) return flat;
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);

      // Draw at our sample resolution and read luminance.
      const canvas =
        typeof OffscreenCanvas !== "undefined"
          ? new OffscreenCanvas(width, height)
          : Object.assign(document.createElement("canvas"), { width, height });
      const ctx = (canvas as HTMLCanvasElement).getContext("2d", {
        willReadFrequently: true,
      }) as CanvasRenderingContext2D | null;
      if (!ctx) return flat;
      ctx.drawImage(bitmap as unknown as CanvasImageSource, 0, 0, width, height);
      const { data } = ctx.getImageData(0, 0, width, height);

      const grid = new Float32Array(width * height);
      for (let i = 0; i < width * height; i++) {
        const lum = data[i * 4]; // grayscale -> R==G==B
        const metres = MOLA_MIN_M + (lum / 255) * MOLA_SPAN_M;
        grid[i] = metres * exaggeration;
      }
      return grid;
    } catch {
      return flat;
    }
  }

  function heightsForTile(
    x: number,
    y: number,
    level: number,
  ): Promise<Float32Array> {
    const key = `${level}/${x}/${y}`;
    let p = cache.get(key);
    if (!p) {
      p = decodeTile(tileUrl(x, y, level));
      cache.set(key, p);
      // Bound the cache loosely.
      if (cache.size > 400) {
        const firstKey = cache.keys().next().value as string | undefined;
        if (firstKey) cache.delete(firstKey);
      }
    }
    return p;
  }

  return new CustomHeightmapTerrainProvider({
    width,
    height,
    ellipsoid: opts.ellipsoid,
    // Mars Trek EQ layout is geographic (2x1 at level 0).
    tilingScheme: new GeographicTilingScheme({ ellipsoid: opts.ellipsoid }),
    callback: (x: number, y: number, level: number) =>
      heightsForTile(x, y, level),
  });
}
