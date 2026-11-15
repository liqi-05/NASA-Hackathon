import {
  BoundingSphere,
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  EasingFunction,
  EllipsoidTerrainProvider,
  Ellipsoid,
  Globe,
  HeadingPitchRange,
  Ion,
  Math as CesiumMath,
  ScreenSpaceEventHandler,
  ScreenSpaceEventType,
  SingleTileImageryProvider,
  SkyBox,
  UrlTemplateImageryProvider,
  Viewer,
  sampleTerrainMostDetailed,
} from "cesium";
import type { AppConfig, LonLat } from "../types";
import type { DataProvider } from "../data/DataProvider";
import { createMarsTerrainProvider, MOLA_DEM_URL } from "./marsTerrain";

// Mars IAU radii (metres): equatorial a, polar b.
const MARS_ELLIPSOID = new Ellipsoid(3396190.0, 3396190.0, 3376200.0);

// --- Public-domain NASA Mars Trek basemaps (no token required) ---
// Used as built-in defaults when no remote imagery URL is configured, so the
// globe shows real Martian terrain out of the box. Standard WMTS {z}/{y}/{x}.
const TREK = "https://trek.nasa.gov/tiles/Mars/EQ";
// Viking colourized global mosaic (232 m) — the natural reddish-brown Mars
// surface (same source SatFleet Live uses). This is the only basemap layer so
// the planet keeps its true colour instead of a pastel relief tint.
const VIKING_COLOR_URL = `${TREK}/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/default/default028mm/{z}/{y}/{x}.jpg`;

// Vertical exaggeration makes Mars' relief read clearly in oblique views,
// matching the dramatic topography feel of Google Earth.
const TERRAIN_EXAGGERATION = 1.4;

// Oblique near-surface framing used by flyToGround (Google-Earth-style).
const GROUND_ALTITUDE_M = 2500;
const GROUND_PITCH = CesiumMath.toRadians(-18);
const GROUND_RANGE_M = 9000;

// Close zoom altitude when a POI is selected (Orbital-Radar-style), high enough
// to stay above the camera min-zoom standoff but low enough to fill the frame
// with the site and its surrounding terrain.
const SITE_ALTITUDE_M = 70_000;

// 1x1 rust-coloured PNG, used as the ultimate imagery fallback. PNG (not SVG)
// so the browser always decodes it as a texture.
const FALLBACK_IMAGERY_PNG =
  "data:image/png;base64," +
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAD0lEQVR42mNk+M9Qz0AEAAZAAf9k8p5vAAAAAElFTkSuQmCC";

/**
 * Renders a procedural starfield onto a square canvas: a near-black space
 * gradient sprinkled with stars of varying size and brightness, plus a faint
 * cool/warm nebula wash. Returned as a data URL used for every cube face so
 * the sky looks continuous without a bundled texture asset.
 */
function makeStarfieldDataUrl(size = 1024): string {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    // Non-browser / jsdom without canvas support: skip the starfield.
    return "";
  }
  if (!ctx) return "";

  // Base deep-space fill.
  ctx.fillStyle = "#04050a";
  ctx.fillRect(0, 0, size, size);

  // Subtle nebula washes for depth (very low alpha).
  const washes: Array<[string, number]> = [
    ["rgba(60,80,140,0.07)", 0.28],
    ["rgba(120,70,110,0.06)", 0.72],
  ];
  for (const [color, cx] of washes) {
    const g = ctx.createRadialGradient(
      size * cx,
      size * (0.3 + cx * 0.4),
      0,
      size * cx,
      size * (0.3 + cx * 0.4),
      size * 0.6,
    );
    g.addColorStop(0, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  // Stars. A deterministic-ish spread with a few bright anchors.
  const starCount = Math.round((size * size) / 1400);
  for (let i = 0; i < starCount; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.pow(Math.random(), 3) * 1.6 + 0.2;
    const a = 0.35 + Math.random() * 0.65;
    // Slight colour temperature variation.
    const t = Math.random();
    const tint =
      t > 0.9 ? "255,220,190" : t < 0.1 ? "200,220,255" : "255,255,255";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(${tint},${a})`;
    ctx.fill();
    // Glow halo on the brighter stars.
    if (r > 1.3) {
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
      halo.addColorStop(0, `rgba(${tint},0.35)`);
      halo.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return canvas.toDataURL("image/png");
}

/** A SkyBox using the same procedural starfield on all six faces. */
function buildStarfieldSkyBox(): SkyBox {
  const url = makeStarfieldDataUrl();
  return new SkyBox({
    sources: {
      positiveX: url,
      negativeX: url,
      positiveY: url,
      negativeY: url,
      positiveZ: url,
      negativeZ: url,
    },
  });
}

export interface GlobeRenderer {
  init(config: AppConfig, dp: DataProvider): Promise<void>;
  sampleElevation(p: LonLat): Promise<number | undefined>;
  /** Frame a location from orbit (top-down-ish, high altitude). */
  flyTo(p: LonLat): void;
  /** Google-Earth-style descent to a tilted, near-surface oblique view. */
  flyToGround(p: LonLat): void;
  /** SatFleet-style: fly in to frame a surface site from a mid altitude. */
  flyToSite(p: LonLat): void;
  onSurfaceClick(cb: (p: LonLat) => void): void;
  readonly viewer: Viewer;
  /** The Mars ellipsoid, so callers can place surface entities correctly. */
  readonly ellipsoid: Ellipsoid;
}

export function createGlobeRenderer(containerId: string): GlobeRenderer {
  let viewer!: Viewer;
  let hasRealTerrain = false;

  async function init(config: AppConfig, dp: DataProvider): Promise<void> {
    if (config.ionToken) Ion.defaultAccessToken = config.ionToken;

    // Build the globe on the Mars ellipsoid the supported way (constructor),
    // rather than mutating a private field after creation.
    const globe = new Globe(MARS_ELLIPSOID);
    globe.baseColor = Color.fromCssColorString("#b5651d");
    // No ground-atmosphere scattering: it washed the surface to a pale pink.
    // We want the natural Viking rust colour to read true, like the references.
    globe.showGroundAtmosphere = false;

    viewer = new Viewer(containerId, {
      globe,
      baseLayerPicker: false,
      geocoder: false,
      homeButton: false,
      sceneModePicker: false,
      navigationHelpButton: false,
      animation: false,
      timeline: false,
      fullscreenButton: false,
      infoBox: false,
      selectionIndicator: false,
      creditContainer: document.createElement("div"),
    });

    // Remove any default imagery so Mars imagery is the only layer.
    viewer.imageryLayers.removeAll();

    // --- Deep-space backdrop ---
    // A faint sky atmosphere halo plus a procedural starfield give the
    // immersive black-space feel of the reference viewers.
    const scene = viewer.scene;
    scene.backgroundColor = Color.fromCssColorString("#05060a");
    // Thin, dim limb halo only — not enough to tint the surface.
    scene.skyAtmosphere.show = true;
    scene.skyAtmosphere.brightnessShift = -0.6;
    scene.skyAtmosphere.saturationShift = -0.3;
    scene.skyAtmosphere.hueShift = 0.0;
    scene.skyBox = buildStarfieldSkyBox();
    scene.moon && (scene.moon.show = false);
    scene.fog.enabled = false;
    // Even, flat illumination so the natural Viking colour reads true across the
    // whole disc (no day/night terminator). Relief still reads from the real 3D
    // terrain geometry at oblique angles. This matches SatFleet's flat-lit look.
    scene.globe.enableLighting = false;
    scene.globe.dynamicAtmosphereLighting = false;
    scene.sun && (scene.sun.show = false);
    // Render real relief with a gentle vertical exaggeration so oblique views
    // read as 3D. A modest value avoids z-fighting/spikes on the coarse 8-bit
    // global DEM that caused the globe to flicker and blank out.
    scene.verticalExaggeration = TERRAIN_EXAGGERATION;
    // Standard terrain detail. Aggressive SSE + depth-test-against-terrain on a
    // custom heightmap provider is a known cause of blank/flickering tiles, so
    // keep SSE relaxed and leave depth testing off (markers already clamp).
    scene.globe.maximumScreenSpaceError = 2;
    scene.globe.depthTestAgainstTerrain = false;

    // --- Camera navigation ---
    // Orbit/tilt freely, but never let the camera enter the (exaggerated)
    // terrain — a too-small minimum zoom let the view pop below the surface and
    // blank out. Keep a safe standoff so Mars always stays in frame.
    const ctrl = scene.screenSpaceCameraController;
    ctrl.enableCollisionDetection = true; // don't sink through terrain
    ctrl.enableTilt = true;
    ctrl.minimumZoomDistance = 12_000; // ~12 km standoff: close zoom without clipping
    ctrl.maximumZoomDistance = 40_000_000;

    // --- Imagery ---
    // If a remote basemap is explicitly configured, honour it. Otherwise use
    // the built-in public-domain NASA Mars Trek basemaps: the Viking colour
    // mosaic as the "satellite" base, with MOLA colour-shaded relief overlaid
    // at reduced opacity to accentuate craters and canyons.
    const imagery = dp.resolveImagerySource();
    let imageryOk = false;
    try {
      if (imagery.kind === "remote") {
        viewer.imageryLayers.addImageryProvider(
          new UrlTemplateImageryProvider({ url: imagery.url }),
        );
        imageryOk = true;
      } else {
        // Natural-colour Viking mosaic only. Relief/shadow comes from the real
        // MOLA terrain geometry + lighting, so the surface stays true rust.
        viewer.imageryLayers.addImageryProvider(
          new UrlTemplateImageryProvider({
            url: VIKING_COLOR_URL,
            maximumLevel: 7,
            credit: "NASA/USGS Mars Trek — Viking Colorized Global Mosaic",
          }),
        );
        imageryOk = true;
      }
    } catch (err) {
      console.warn(`[Globe] imagery setup failed (${String(err)}); fallback.`);
    }
    if (!imageryOk) await addFallbackImagery();

    // --- Terrain ---
    // Real MOLA relief from NASA Mars Trek. If it cannot be built for any
    // reason, fall back to a smooth ellipsoid so the globe stays interactive.
    const terrainSpec = dp.resolveTerrainSource();
    const demUrl =
      terrainSpec.kind === "remote" ? terrainSpec.url : MOLA_DEM_URL;
    try {
      viewer.scene.terrainProvider = createMarsTerrainProvider({
        ellipsoid: MARS_ELLIPSOID,
        urlTemplate: demUrl,
        verticalExaggeration: 1, // scene.verticalExaggeration handles the look
      });
      hasRealTerrain = true;
    } catch (err) {
      console.warn(`[Globe] MOLA terrain failed (${String(err)}); smooth globe.`);
      viewer.scene.terrainProvider = new EllipsoidTerrainProvider({
        ellipsoid: MARS_ELLIPSOID,
      });
      hasRealTerrain = false;
    }

    // Opening framing: a 3/4 oblique of the planet centred on the dramatic
    // Valles Marineris / Tharsis hemisphere, so it reads as a 3D globe (not a
    // flat disc) the moment it loads — like the reference viewers.
    viewer.camera.setView({
      destination: Cartesian3.fromDegrees(-60, 10, 14_000_000, MARS_ELLIPSOID),
      orientation: {
        heading: CesiumMath.toRadians(0),
        pitch: CesiumMath.toRadians(-75),
        roll: 0,
      },
    });
  }

  async function addFallbackImagery(): Promise<void> {
    try {
      const provider = await SingleTileImageryProvider.fromUrl(
        FALLBACK_IMAGERY_PNG,
      );
      viewer.imageryLayers.addImageryProvider(provider);
    } catch (err) {
      // Even if imagery fails entirely, the globe baseColor keeps it visible.
      console.warn(`[Globe] fallback imagery failed (${String(err)}).`);
    }
  }

  async function sampleElevation(p: LonLat): Promise<number | undefined> {
    if (!hasRealTerrain) return undefined;
    try {
      const carto = Cartographic.fromDegrees(p.lon, p.lat);
      const [sampled] = await sampleTerrainMostDetailed(
        viewer.scene.terrainProvider,
        [carto],
      );
      const h = sampled?.height;
      return typeof h === "number" && Number.isFinite(h) ? h : undefined;
    } catch {
      return undefined;
    }
  }

  function flyTo(p: LonLat): void {
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(p.lon, p.lat, 1_200_000, MARS_ELLIPSOID),
      duration: 1.5,
    });
  }

  /**
   * Google-Earth-style descent: fly down to a low, tilted vantage point just
   * above the surface and look across the landscape, so relief is obvious.
   * Lands at the sampled terrain height when available so the camera sits a
   * consistent altitude above the ground rather than below a mountain.
   */
  function flyToGround(p: LonLat): void {
    void (async () => {
      const groundH = (await sampleElevation(p)) ?? 0;
      const target = Cartesian3.fromDegrees(
        p.lon,
        p.lat,
        groundH * TERRAIN_EXAGGERATION + GROUND_ALTITUDE_M,
        MARS_ELLIPSOID,
      );
      // Orbit the target with a shallow pitch and a short range for an oblique,
      // near-surface framing (looking toward the horizon).
      viewer.camera.flyToBoundingSphere(
        new BoundingSphere(target, GROUND_RANGE_M),
        {
          offset: new HeadingPitchRange(0, GROUND_PITCH, GROUND_RANGE_M),
          duration: 2.6,
        },
      );
    })();
  }

  /**
   * SatFleet-style site approach: fly in to frame a surface location from a
   * mid altitude with a gentle tilt, so the site fills the view (like zooming
   * to a rover's crater) without going fully to the deck.
   */
  function flyToSite(p: LonLat): void {
    // Orbital-Radar-style zoom: dive in close so the site fills the frame and
    // surface detail (craters, canyons) is visible, with a steep but not fully
    // top-down tilt. Altitude stays safely above the camera min-zoom standoff.
    viewer.camera.flyTo({
      destination: Cartesian3.fromDegrees(p.lon, p.lat, SITE_ALTITUDE_M, MARS_ELLIPSOID),
      orientation: {
        heading: 0,
        pitch: CesiumMath.toRadians(-65),
        roll: 0,
      },
      duration: 2.6,
      easingFunction: EasingFunction.QUADRATIC_IN_OUT,
    });
  }

  function onSurfaceClick(cb: (p: LonLat) => void): void {
    const handler = new ScreenSpaceEventHandler(viewer.scene.canvas);
    handler.setInputAction(
      (movement: { position: Cartesian2 }) => {
        const ray = viewer.camera.getPickRay(movement.position);
        if (!ray) return;
        const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
        if (!cartesian) return;
        const carto = Cartographic.fromCartesian(cartesian, MARS_ELLIPSOID);
        if (!carto) return;
        cb({
          lon: CesiumMath.toDegrees(carto.longitude),
          lat: CesiumMath.toDegrees(carto.latitude),
        });
      },
      ScreenSpaceEventType.LEFT_CLICK,
    );
  }

  return {
    init,
    sampleElevation,
    flyTo,
    flyToGround,
    flyToSite,
    onSurfaceClick,
    get viewer() {
      return viewer;
    },
    get ellipsoid() {
      return MARS_ELLIPSOID;
    },
  };
}
