import { Cartesian2, Cartesian3, Color, NearFarScalar } from "cesium";
import { loadConfig } from "./config/loadConfig";
import { createDataProvider } from "./data/DataProvider";
import { createGlobeRenderer } from "./globe/GlobeRenderer";
import { createLayerManager, DEFAULT_LAYERS } from "./layers/LayerManager";
import { createPOISystem } from "./poi/POISystem";
import { createReportController } from "./report/SurvivalReport";
import { mountShell } from "./ui/shell";
import type { FeatureCollection, LonLat, POI } from "./types";
import poisJson from "./data/pois.json";

async function boot(): Promise<void> {
  // 1. Config from environment (import.meta.env in the browser).
  const config = loadConfig(
    import.meta.env as unknown as Record<string, string | undefined>,
  );
  for (const w of config.warnings) console.warn(`[config] ${w}`);

  // 2. Data provider (remote-preferred, fallback-everywhere).
  const dp = createDataProvider(config);

  // 3. Globe.
  const globe = createGlobeRenderer("cesiumContainer");
  await globe.init(config, dp);

  // 4. Layers: register all, load + show essentials now.
  const lm = createLayerManager(dp, globe.viewer);
  lm.register(DEFAULT_LAYERS);
  for (const d of lm.byGroup("essentials")) await lm.load(d.id);

  // 5. POIs (guided narrative). Markers added to the globe.
  const pois = poisJson as POI[];
  const appRoot = document.getElementById("app")!;

  const poiSystem = createPOISystem(pois, {
    onFrame: (loc: LonLat) => globe.flyTo(loc),
    onOpen: (content) => ui.showPopup(content),
    onClose: () => ui.hidePopup(),
  });

  // 6. UI shell (toggles + report panel + popup).
  const ui = mountShell(appRoot, lm, poiSystem);

  // Render POI markers and make them clickable. Soft glowing dots with a
  // halo ring and a clean translucent label that scales back on distance.
  const markerColor = Color.fromCssColorString("#ff8a4c");
  for (const marker of poiSystem.buildMarkers(pois)) {
    const entity = globe.viewer.entities.add({
      id: `poi-${marker.poiId}`,
      position: Cartesian3.fromDegrees(marker.location.lon, marker.location.lat),
      point: {
        pixelSize: 9,
        color: markerColor,
        outlineColor: Color.WHITE.withAlpha(0.9),
        outlineWidth: 1.5,
      },
      label: {
        text: marker.title,
        font: "600 12px 'Inter', system-ui, sans-serif",
        fillColor: Color.fromCssColorString("#eef0f6"),
        pixelOffset: new Cartesian2(0, -16),
        showBackground: true,
        backgroundColor: Color.fromCssColorString("#0e1018").withAlpha(0.72),
        backgroundPadding: new Cartesian2(8, 5),
        scaleByDistance: new NearFarScalar(1.5e6, 1.0, 1.2e7, 0.55),
        translucencyByDistance: new NearFarScalar(8e6, 1.0, 2.0e7, 0.0),
        disableDepthTestDistance: Number.POSITIVE_INFINITY,
      },
    });
    (entity as unknown as { _poiId: string })._poiId = marker.poiId;
  }

  // 7. Survival report: gather datasets, wire click handler (last-write-wins).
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

  const handleClick = createReportController(
    datasets,
    (p) => globe.sampleElevation(p),
    (view) => ui.renderReport(view),
  );
  // POI marker picks open the guided-narrative popup; empty-space clicks run the report.
  const { ScreenSpaceEventHandler, ScreenSpaceEventType } = await import("cesium");
  const picker = new ScreenSpaceEventHandler(globe.viewer.scene.canvas);
  picker.setInputAction((movement: { position: { x: number; y: number } }) => {
    const picked = globe.viewer.scene.pick(movement.position as unknown as never);
    const id = (picked?.id as { _poiId?: string } | undefined)?._poiId;
    if (id) poiSystem.select(id);
  }, ScreenSpaceEventType.LEFT_CLICK);

  globe.onSurfaceClick((p) => void handleClick(p));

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
