import {
  Cartesian2,
  Cartesian3,
  Color,
  HeightReference,
  NearFarScalar,
  VerticalOrigin,
} from "cesium";
import { loadConfig } from "./config/loadConfig";
import { createDataProvider } from "./data/DataProvider";
import { createGlobeRenderer } from "./globe/GlobeRenderer";
import { createPOISystem } from "./poi/POISystem";
import { createReportController } from "./report/SurvivalReport";
import { mountShell } from "./ui/shell";
import { makeMarkerImage } from "./poi/markerIcons";
import type { FeatureCollection, LonLat, POI } from "./types";
import poisJson from "./data/pois.json";

async function boot(): Promise<void> {
  // 1. Config from environment (import.meta.env in the browser).
  const config = loadConfig(
    import.meta.env as unknown as Record<string, string | undefined>,
  );
  for (const w of config.warnings) console.warn(`[config] ${w}`);

  // 2. Data provider (remote-preferred, fallback-everywhere). Used for the
  //    per-site survival report — not for cluttering the globe with raw layers.
  const dp = createDataProvider(config);

  // 3. Globe (NASA Mars Trek imagery + real MOLA terrain).
  const globe = createGlobeRenderer("cesiumContainer");
  await globe.init(config, dp);

  // 4. Points of interest — the only interactive elements on the globe.
  const pois = poisJson as POI[];
  const appRoot = document.getElementById("app")!;

  // Datasets backing the survival report (loaded once, kept off the globe).
  const [waterIce, slopes, dustStorm, extremeCold, resources, temperature] =
    await Promise.all([
      dp.getLayerData("waterIce"),
      dp.getLayerData("slopes"),
      dp.getLayerData("dustStorm"),
      dp.getLayerData("extremeCold"),
      dp.getLayerData("resources"),
      dp.getLayerData("temperature"),
    ]);
  const datasets = {
    waterIce,
    slopes,
    dustStorm,
    extremeCold,
    resources,
    temperature,
  } satisfies Record<string, FeatureCollection>;

  const runReport = createReportController(
    datasets,
    (p) => globe.sampleElevation(p),
    (view) => ui.renderReport(view),
  );

  // Selecting a site: fly in (SatFleet-style), show its story card + report,
  // and highlight its marker.
  const poiSystem = createPOISystem(pois, {
    onFrame: (loc: LonLat) => {
      globe.flyToSite(loc);
      void runReport(loc);
    },
    onOpen: (content) => {
      ui.showSite(content);
      highlightMarker(content.poiId);
    },
    onClose: () => {
      ui.hideSite();
      highlightMarker(undefined);
    },
  });

  // 5. UI shell: sites list + info/report card (no raw layer toggles).
  const ui = mountShell(appRoot, pois, poiSystem);

  // 6. Render each POI as a clean, clickable space-element marker clamped to
  //    the surface. The planet occludes far-side markers (no floating ring).
  const markerEntities = new Map<string, ReturnType<typeof globe.viewer.entities.add>>();
  for (const marker of poiSystem.buildMarkers(pois)) {
    const entity = globe.viewer.entities.add({
      id: `poi-${marker.poiId}`,
      position: Cartesian3.fromDegrees(
        marker.location.lon,
        marker.location.lat,
        0,
        globe.ellipsoid,
      ),
      billboard: {
        image: makeMarkerImage(marker.icon ?? "flag", false),
        width: 48,
        height: 62,
        verticalOrigin: VerticalOrigin.BOTTOM,
        heightReference: HeightReference.CLAMP_TO_GROUND,
        scaleByDistance: new NearFarScalar(1.5e6, 1.1, 3.0e7, 0.55),
      },
      label: {
        text: marker.title.split(" — ")[0],
        font: "600 12px 'Inter', system-ui, sans-serif",
        fillColor: Color.fromCssColorString("#eef0f6"),
        pixelOffset: new Cartesian2(0, 8),
        verticalOrigin: VerticalOrigin.TOP,
        heightReference: HeightReference.CLAMP_TO_GROUND,
        showBackground: true,
        backgroundColor: Color.fromCssColorString("#0e1018").withAlpha(0.72),
        backgroundPadding: new Cartesian2(8, 5),
        scaleByDistance: new NearFarScalar(2e6, 1.0, 1.2e7, 0.0),
        translucencyByDistance: new NearFarScalar(8e6, 1.0, 1.6e7, 0.0),
      },
    });
    (entity as unknown as { _poiId: string })._poiId = marker.poiId;
    markerEntities.set(marker.poiId, entity);
  }

  /** Swap marker art so the selected site reads as active (larger, brighter). */
  function highlightMarker(activeId: string | undefined): void {
    for (const [id, entity] of markerEntities) {
      const active = id === activeId;
      const icon = pois.find((p) => p.id === id)?.icon ?? "flag";
      const bb = (entity as { billboard?: Record<string, unknown> }).billboard;
      if (!bb) continue;
      bb.image = makeMarkerImage(icon, active);
      bb.width = active ? 60 : 48;
      bb.height = active ? 78 : 62;
    }
  }

  // 7. Click handling: pick a marker -> select it. Clicks on empty space or
  //    the planet surface dismiss the current selection (clean, like SatFleet).
  const { ScreenSpaceEventHandler, ScreenSpaceEventType } = await import("cesium");
  const picker = new ScreenSpaceEventHandler(globe.viewer.scene.canvas);
  picker.setInputAction((movement: { position: { x: number; y: number } }) => {
    const picked = globe.viewer.scene.pick(movement.position as unknown as never);
    const id = (picked?.id as { _poiId?: string } | undefined)?._poiId;
    if (id) {
      poiSystem.select(id);
    } else {
      poiSystem.dismiss();
    }
  }, ScreenSpaceEventType.LEFT_CLICK);

  // Reveal the globe: fade out the "Loading Martian surface…" overlay.
  const loading = document.getElementById("isg-loading");
  if (loading) {
    loading.classList.add("hide");
    setTimeout(() => loading.remove(), 700);
  }

  console.info("Martian Map ready.");
}

function showFatal(err: unknown): void {
  console.error("Failed to start Martian Map:", err);
  const el = document.createElement("div");
  el.style.cssText =
    "position:absolute;inset:0;z-index:50;display:flex;align-items:center;" +
    "justify-content:center;padding:24px;background:radial-gradient(ellipse at 50% 40%,#140d0d 0%,#04050a 75%);" +
    "color:#f2c0b0;font-family:'Inter',system-ui,sans-serif;text-align:center;";
  el.innerHTML =
    `<div style="max-width:760px;background:rgba(20,13,13,.6);border:1px solid rgba(255,138,101,.25);` +
    `border-radius:16px;padding:28px 32px;backdrop-filter:blur(12px);box-shadow:0 10px 40px rgba(0,0,0,.5)">` +
    `<h2 style="color:#ff8a65;margin:0 0 10px;font-weight:600">Mars viewer failed to start</h2>` +
    `<pre style="white-space:pre-wrap;max-width:720px;font-size:13px;color:#e8bcae;margin:0;text-align:left;` +
    `line-height:1.5">${
      err instanceof Error ? `${err.message}\n\n${err.stack ?? ""}` : String(err)
    }</pre></div>`;
  document.getElementById("app")?.appendChild(el);
}

void boot().catch(showFatal);
