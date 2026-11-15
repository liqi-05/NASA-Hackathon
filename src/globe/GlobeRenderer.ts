import {
  Cartesian2,
  Cartesian3,
  Cartographic,
  Color,
  EllipsoidTerrainProvider,
  Ellipsoid,
  Globe,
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

// Mars IAU radii (metres): equatorial a, polar b.
const MARS_ELLIPSOID = new Ellipsoid(3396190.0, 3396190.0, 3376200.0);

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
  const ctx = canvas.getContext("2d");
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
  flyTo(p: LonLat): void;
  onSurfaceClick(cb: (p: LonLat) => void): void;
  readonly viewer: Viewer;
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
    // A soft ground atmosphere gives Mars the hazy limb seen in the NASA /
    // Google Earth references; tuned warm so it reads as a thin CO2 haze.
    globe.showGroundAtmosphere = true;
    globe.atmosphereBrightnessShift = 0.1;
    globe.atmosphereHueShift = 0.02;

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
    scene.skyAtmosphere.show = true;
    scene.skyAtmosphere.brightnessShift = -0.35;
    scene.skyAtmosphere.hueShift = 0.02;
    scene.skyBox = buildStarfieldSkyBox();
    scene.sun && (scene.sun.show = false);
    scene.moon && (scene.moon.show = false);
    scene.fog.enabled = false;
    // Even, poster-like illumination (no day/night terminator), matching the
    // flat-lit look of the NASA model embed.
    scene.globe.enableLighting = false;
    // Let the camera drift closer/farther for a cinematic range.
    scene.screenSpaceCameraController.minimumZoomDistance = 500_000;
    scene.screenSpaceCameraController.maximumZoomDistance = 60_000_000;

    // --- Imagery (remote preferred, PNG fallback) ---
    const imagery = dp.resolveImagerySource();
    if (imagery.kind === "remote") {
      try {
        viewer.imageryLayers.addImageryProvider(
          new UrlTemplateImageryProvider({ url: imagery.url }),
        );
      } catch (err) {
        console.warn(`[Globe] remote imagery failed (${String(err)}); fallback.`);
        await addFallbackImagery();
      }
    } else {
      await addFallbackImagery();
    }

    // --- Terrain ---
    // Real MOLA terrain is an extension point; we render a smooth Mars ellipsoid
    // so the globe is always interactive. sampleElevation returns undefined ->
    // the report shows elevation as "data unavailable".
    viewer.scene.terrainProvider = new EllipsoidTerrainProvider({
      ellipsoid: MARS_ELLIPSOID,
    });
    hasRealTerrain = false;

    // Frame the planet.
    viewer.camera.flyHome(0);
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
      return sampled?.height;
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
    onSurfaceClick,
    get viewer() {
      return viewer;
    },
  };
}
