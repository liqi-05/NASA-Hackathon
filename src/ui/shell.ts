import type { LayerGroup, SurvivalReportView } from "../types";
import type { LayerManager } from "../layers/LayerManager";
import type { POISystem, PopupContent } from "../poi/POISystem";

const GROUP_LABELS: Record<LayerGroup, string> = {
  essentials: "Essentials",
  hazards: "Hazards",
  resources: "Resources",
  climate: "Climate",
};

const GROUP_ORDER: LayerGroup[] = ["essentials", "hazards", "resources", "climate"];

/** Accent colour per layer group, used for the toggle switch when enabled. */
const GROUP_ACCENT: Record<LayerGroup, string> = {
  essentials: "#4fc3f7",
  hazards: "#ff8a65",
  resources: "#ba68c8",
  climate: "#ffd54f",
};

/** Hazard rating -> chip colour for the report. */
const HAZARD_COLOR: Record<string, string> = {
  Low: "#66bb6a",
  Moderate: "#ffca28",
  High: "#ef5350",
};

export interface ShellHandle {
  renderReport: (v: SurvivalReportView) => void;
  showPopup: (c: PopupContent) => void;
  hidePopup: () => void;
}

/** Injects the control panel + side panel chrome and wires layer toggles. */
export function mountShell(
  root: HTMLElement,
  lm: LayerManager,
  poi: POISystem,
): ShellHandle {
  root.insertAdjacentHTML("beforeend", STYLE + MARKUP);

  // ---- Collapsible layers panel ----------------------------------------
  const panel = root.querySelector<HTMLElement>("#isg-panel")!;
  root.querySelector("#isg-panel-collapse")!.addEventListener("click", () => {
    panel.classList.toggle("collapsed");
  });

  // Build grouped toggles with custom switch styling.
  const layersEl = root.querySelector("#isg-layers")!;
  for (const group of GROUP_ORDER) {
    const defs = lm.byGroup(group);
    if (defs.length === 0) continue;

    const g = document.createElement("div");
    g.className = "isg-group";
    g.textContent = GROUP_LABELS[group];
    layersEl.appendChild(g);

    for (const d of defs) {
      const row = document.createElement("label");
      row.className = "isg-row";

      const name = document.createElement("span");
      name.className = "isg-row-label";
      name.textContent = d.label;

      const sw = document.createElement("span");
      sw.className = "isg-switch";
      sw.style.setProperty("--accent", GROUP_ACCENT[group]);

      const cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = lm.isVisible(d.id);
      cb.addEventListener("change", () => {
        lm.setVisible(d.id, cb.checked);
        void lm.load(d.id);
      });

      const knob = document.createElement("span");
      knob.className = "isg-knob";

      sw.appendChild(cb);
      sw.appendChild(knob);
      row.appendChild(name);
      row.appendChild(sw);
      layersEl.appendChild(row);
    }
  }

  // ---- Popup wiring -----------------------------------------------------
  const popup = root.querySelector<HTMLElement>("#isg-popup")!;
  const popupTitle = root.querySelector("#isg-popup-title")!;
  const popupDesc = root.querySelector("#isg-popup-desc")!;
  root
    .querySelector("#isg-popup-close")!
    .addEventListener("click", () => poi.dismiss());

  function showPopup(c: PopupContent): void {
    popupTitle.textContent = c.title;
    popupDesc.textContent = c.description;
    popup.classList.add("visible");
  }
  function hidePopup(): void {
    popup.classList.remove("visible");
  }

  // ---- Report rendering -------------------------------------------------
  const reportEl = root.querySelector<HTMLElement>("#isg-report")!;

  function field(key: string, valueHtml: string, na = false): string {
    const v = na ? `<span class="isg-na">${valueHtml}</span>` : valueHtml;
    return `<div class="isg-field"><span class="k">${key}</span><span class="val">${v}</span></div>`;
  }

  function renderReport(v: SurvivalReportView): void {
    const loc = `${fmtLat(v.location.lat)}, ${fmtLon(v.location.lon)}`;

    const hazardHtml =
      v.hazard.status === "available"
        ? `<span class="isg-chip" style="--chip:${
            HAZARD_COLOR[v.hazard.value] ?? "#9aa"
          }">${v.hazard.value}</span>`
        : null;

    const rows = [
      field("Location", `<span class="mono">${loc}</span>`),
      v.elevation.status === "available"
        ? field("Elevation", `${Math.round(v.elevation.value).toLocaleString()} m`)
        : field("Elevation", "data unavailable", true),
      v.nearestWaterIce.status === "available"
        ? field(
            "Nearest water-ice",
            `${escapeHtml(v.nearestWaterIce.value.name)} · ${Math.round(
              v.nearestWaterIce.value.distanceKm,
            ).toLocaleString()} km`,
          )
        : field("Nearest water-ice", "data unavailable", true),
      hazardHtml
        ? field("Hazard rating", hazardHtml)
        : field("Hazard rating", "data unavailable", true),
      v.resources.status === "available"
        ? field(
            "Resources",
            escapeHtml(v.resources.value.join(", ")) || "none noted",
          )
        : field("Resources", "data unavailable", true),
      v.temperature.status === "available"
        ? field("Temperature", `${Math.round(v.temperature.value)} °C`)
        : field("Temperature", "data unavailable", true),
    ];

    reportEl.innerHTML =
      `<div class="isg-report-head"><span class="isg-dot"></span><h2>Survival Report</h2></div>` +
      `<div class="isg-report-body">${rows.join("")}</div>`;
    reportEl.classList.add("has-data");
  }

  return { renderReport, showPopup, hidePopup };
}

// ---------------------------------------------------------------------------
// Formatting helpers
// ---------------------------------------------------------------------------
function fmtLat(lat: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}`;
}
function fmtLon(lon: number): string {
  return `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
}
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&"
      ? "&amp;"
      : c === "<"
        ? "&lt;"
        : c === ">"
          ? "&gt;"
          : c === '"'
            ? "&quot;"
            : "&#39;",
  );
}

// ---------------------------------------------------------------------------
// Markup
// ---------------------------------------------------------------------------
const MARKUP = `
  <div class="isg-topbar">
    <span class="isg-brand-glyph"></span>
    <span class="isg-brand-text">Interplanetary Survival Guide<em>&nbsp;· Mars</em></span>
  </div>

  <div class="isg-panel" id="isg-panel">
    <div class="isg-panel-head">
      <h1>Map Layers</h1>
      <button id="isg-panel-collapse" class="isg-collapse" aria-label="Collapse layers panel"></button>
    </div>
    <div class="isg-panel-content">
      <div id="isg-layers"></div>
    </div>
  </div>

  <div class="isg-report" id="isg-report">
    <div class="isg-report-head"><span class="isg-dot"></span><h2>Survival Report</h2></div>
    <p class="isg-empty">Click anywhere on the surface to analyse a site.</p>
  </div>

  <div class="isg-popup" id="isg-popup">
    <button id="isg-popup-close" class="isg-popup-close" aria-label="Close">×</button>
    <h3 id="isg-popup-title"></h3>
    <p id="isg-popup-desc"></p>
  </div>

  <div class="isg-hintbar">
    <span class="isg-kbd">Drag</span> to orbit ·
    <span class="isg-kbd">Scroll</span> to zoom ·
    <span class="isg-kbd">Click</span> for a survival report
  </div>
`;

// ---------------------------------------------------------------------------
// Styles — glassmorphism, custom switches, smooth transitions
// ---------------------------------------------------------------------------
const STYLE = `
<style>
  :root {
    --isg-bg: rgba(14, 16, 24, 0.72);
    --isg-border: rgba(255, 255, 255, 0.10);
    --isg-border-strong: rgba(255, 255, 255, 0.16);
    --isg-text: #eef0f6;
    --isg-muted: #9aa3b8;
    --isg-accent: #ff7043;
    --isg-shadow: 0 10px 40px rgba(0, 0, 0, 0.55), 0 1px 0 rgba(255,255,255,0.05) inset;
    --isg-font: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }

  #cesiumContainer .cesium-widget-credits,
  #cesiumContainer .cesium-viewer-bottom { display: none !important; }

  .isg-topbar, .isg-panel, .isg-report, .isg-popup, .isg-hintbar {
    font-family: var(--isg-font);
    color: var(--isg-text);
    box-sizing: border-box;
  }
  .isg-panel *, .isg-report *, .isg-popup * { box-sizing: border-box; }

  /* ---- Top brand bar ---- */
  .isg-topbar {
    position: absolute; top: 14px; left: 50%; transform: translateX(-50%);
    z-index: 12; display: flex; align-items: center; gap: 10px;
    padding: 8px 16px; border-radius: 999px;
    background: var(--isg-bg); border: 1px solid var(--isg-border);
    box-shadow: var(--isg-shadow); backdrop-filter: blur(14px) saturate(130%);
    -webkit-backdrop-filter: blur(14px) saturate(130%);
    font-size: 13px; letter-spacing: 0.3px; pointer-events: none;
  }
  .isg-brand-glyph {
    width: 16px; height: 16px; border-radius: 50%;
    background: radial-gradient(circle at 32% 30%, #ff9a6a 0%, #e4572e 55%, #8c2d12 100%);
    box-shadow: 0 0 10px rgba(255, 112, 67, 0.6);
  }
  .isg-brand-text { font-weight: 600; }
  .isg-brand-text em { color: var(--isg-muted); font-style: normal; font-weight: 400; }

  /* ---- Glass panels (shared) ---- */
  .isg-panel, .isg-report {
    position: absolute; z-index: 10; top: 64px;
    background: var(--isg-bg); border: 1px solid var(--isg-border);
    border-radius: 16px; box-shadow: var(--isg-shadow);
    backdrop-filter: blur(16px) saturate(140%);
    -webkit-backdrop-filter: blur(16px) saturate(140%);
  }

  /* ---- Layers panel ---- */
  .isg-panel { left: 16px; width: 248px; overflow: hidden;
    transition: transform .3s cubic-bezier(.2,.8,.2,1); }
  .isg-panel-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 14px 16px 10px;
  }
  .isg-panel-head h1 { font-size: 13px; font-weight: 600; margin: 0;
    text-transform: uppercase; letter-spacing: 1px; color: var(--isg-text); }
  .isg-collapse {
    width: 22px; height: 22px; border: 0; cursor: pointer; border-radius: 6px;
    background: rgba(255,255,255,0.06); position: relative; transition: background .2s;
  }
  .isg-collapse:hover { background: rgba(255,255,255,0.12); }
  .isg-collapse::before {
    content: ""; position: absolute; inset: 0; margin: auto;
    width: 9px; height: 9px; border-left: 2px solid var(--isg-muted);
    border-bottom: 2px solid var(--isg-muted); transform: rotate(45deg); left: -2px;
    transition: transform .3s;
  }
  .isg-panel-content {
    max-height: 60vh; overflow-y: auto; padding: 0 16px 14px;
    transition: max-height .3s ease, opacity .25s ease;
  }
  .isg-panel.collapsed .isg-panel-content { max-height: 0; opacity: 0; padding-top: 0; padding-bottom: 0; }
  .isg-panel.collapsed .isg-collapse::before { transform: rotate(-135deg); left: 1px; }

  .isg-group {
    margin: 12px 0 6px; font-weight: 600; font-size: 10.5px;
    text-transform: uppercase; letter-spacing: 1.2px; color: var(--isg-muted);
  }
  .isg-group:first-child { margin-top: 4px; }
  .isg-row {
    display: flex; align-items: center; justify-content: space-between;
    gap: 10px; padding: 7px 0; cursor: pointer;
  }
  .isg-row-label { font-size: 13px; color: var(--isg-text); }

  /* ---- Custom toggle switch ---- */
  .isg-switch { position: relative; width: 34px; height: 18px; flex: 0 0 auto; }
  .isg-switch input { position: absolute; opacity: 0; width: 100%; height: 100%; margin: 0; cursor: pointer; }
  .isg-switch { background: rgba(255,255,255,0.14); border-radius: 999px;
    transition: background .22s ease; }
  .isg-switch:has(input:checked) { background: var(--accent); }
  .isg-knob {
    position: absolute; top: 2px; left: 2px; width: 14px; height: 14px;
    border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.4);
    transition: transform .22s cubic-bezier(.2,.8,.2,1); pointer-events: none;
  }
  .isg-switch:has(input:checked) .isg-knob { transform: translateX(16px); }

  /* ---- Survival report ---- */
  .isg-report { right: 16px; width: 300px; padding: 14px 16px 16px; }
  .isg-report-head { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
  .isg-report-head h2 { font-size: 13px; font-weight: 600; margin: 0;
    text-transform: uppercase; letter-spacing: 1px; }
  .isg-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--isg-accent);
    box-shadow: 0 0 8px var(--isg-accent); }
  .isg-empty { margin: 4px 0 2px; color: var(--isg-muted); font-size: 12.5px; line-height: 1.5; }
  .isg-report-body { animation: isg-fade .35s ease; }
  @keyframes isg-fade { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

  .isg-field {
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 13px;
  }
  .isg-field:last-child { border-bottom: 0; }
  .isg-field .k { color: var(--isg-muted); }
  .isg-field .val { text-align: right; font-weight: 500; }
  .isg-na { color: #e0896f; font-style: italic; font-weight: 400; }
  .mono { font-variant-numeric: tabular-nums; letter-spacing: .2px; }

  .isg-chip {
    display: inline-block; padding: 2px 10px; border-radius: 999px;
    font-size: 11.5px; font-weight: 600; letter-spacing: .3px;
    color: var(--chip); background: color-mix(in srgb, var(--chip) 18%, transparent);
    border: 1px solid color-mix(in srgb, var(--chip) 45%, transparent);
  }

  /* ---- POI popup ---- */
  .isg-popup {
    position: absolute; left: 50%; bottom: 72px; transform: translate(-50%, 12px);
    z-index: 11; max-width: 440px; width: calc(100vw - 48px);
    background: var(--isg-bg); border: 1px solid var(--isg-border-strong);
    border-radius: 16px; padding: 16px 20px 18px; box-shadow: var(--isg-shadow);
    backdrop-filter: blur(16px) saturate(140%); -webkit-backdrop-filter: blur(16px) saturate(140%);
    opacity: 0; pointer-events: none; transition: opacity .28s ease, transform .28s cubic-bezier(.2,.8,.2,1);
  }
  .isg-popup.visible { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
  .isg-popup h3 { margin: 0 0 6px; font-size: 15px; font-weight: 600; color: #ffb088;
    padding-right: 24px; }
  .isg-popup p { margin: 0; line-height: 1.5; font-size: 13.5px; color: #d7dbe8; }
  .isg-popup-close {
    position: absolute; top: 10px; right: 12px; width: 26px; height: 26px;
    border: 0; border-radius: 8px; background: rgba(255,255,255,0.06);
    color: var(--isg-muted); font-size: 18px; line-height: 1; cursor: pointer;
    transition: background .2s, color .2s;
  }
  .isg-popup-close:hover { background: rgba(255,255,255,0.14); color: #fff; }

  /* ---- Bottom hint bar ---- */
  .isg-hintbar {
    position: absolute; left: 50%; bottom: 16px; transform: translateX(-50%);
    z-index: 9; padding: 7px 14px; border-radius: 999px; font-size: 11.5px;
    color: var(--isg-muted); background: rgba(10,12,18,0.55);
    border: 1px solid var(--isg-border); backdrop-filter: blur(10px);
    -webkit-backdrop-filter: blur(10px); pointer-events: none; letter-spacing: .2px;
  }
  .isg-kbd {
    color: var(--isg-text); background: rgba(255,255,255,0.08);
    border: 1px solid rgba(255,255,255,0.12); border-radius: 5px;
    padding: 1px 6px; font-size: 11px; font-weight: 500;
  }

  /* Scrollbar for the layers panel */
  .isg-panel-content::-webkit-scrollbar { width: 8px; }
  .isg-panel-content::-webkit-scrollbar-thumb {
    background: rgba(255,255,255,0.14); border-radius: 8px; }

  @media (max-width: 720px) {
    .isg-panel { width: 210px; }
    .isg-report { width: 220px; }
    .isg-topbar .isg-brand-text em { display: none; }
  }
</style>
`;
