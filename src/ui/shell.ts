import type { POI, SurvivalReportView } from "../types";
import type { POISystem, PopupContent } from "../poi/POISystem";
import { makeMarkerImage } from "../poi/markerIcons";

/** Hazard rating -> chip colour. */
const HAZARD_COLOR: Record<string, string> = {
  Low: "#66bb6a",
  Moderate: "#ffca28",
  High: "#ef5350",
};

export interface ShellHandle {
  /** Show the info card for a selected site. */
  showSite: (c: PopupContent) => void;
  /** Hide the info card and clear the active selection. */
  hideSite: () => void;
  /** Fill the report section of the open info card. */
  renderReport: (v: SurvivalReportView) => void;
}

/**
 * Mounts the UI: a numbered sites list (the interactive POIs), a right-hand
 * info card (story + quick-facts + survival report), an About panel, and a
 * bottom-left Guided Tour that steps through the sites in order — inspired by
 * azmth.space's Mars globe.
 */
export function mountShell(
  root: HTMLElement,
  pois: POI[],
  poi: POISystem,
): ShellHandle {
  root.insertAdjacentHTML("beforeend", STYLE + markup(pois.length));

  // ---- Sites list (numbered) -------------------------------------------
  const listEl = root.querySelector<HTMLElement>("#isg-sites")!;
  const rowById = new Map<string, HTMLElement>();
  pois.forEach((p, i) => {
    const row = document.createElement("button");
    row.className = "isg-site";
    row.dataset.poiId = p.id;
    row.innerHTML =
      `<span class="isg-site-num">${i + 1}</span>` +
      `<img class="isg-site-ico" alt="" src="${makeMarkerImage(p.icon ?? "flag", false)}" />` +
      `<span class="isg-site-text">` +
      `<span class="isg-site-name">${escapeHtml(shortTitle(p.title))}</span>` +
      `<span class="isg-site-sub">${escapeHtml(p.subtitle ?? "")}</span>` +
      `</span>`;
    row.addEventListener("click", () => poi.select(p.id));
    listEl.appendChild(row);
    rowById.set(p.id, row);
  });

  const panel = root.querySelector<HTMLElement>("#isg-panel")!;
  root.querySelector("#isg-panel-collapse")!.addEventListener("click", () => {
    panel.classList.toggle("collapsed");
  });

  // ---- About panel ------------------------------------------------------
  const about = root.querySelector<HTMLElement>("#isg-about")!;
  root.querySelector("#isg-about-btn")!.addEventListener("click", () => {
    about.classList.toggle("visible");
  });
  root.querySelector("#isg-about-close")!.addEventListener("click", () => {
    about.classList.remove("visible");
  });

  // ---- Guided tour ------------------------------------------------------
  let tourIndex = -1; // -1 = tour not running
  const tourBar = root.querySelector<HTMLElement>("#isg-tour")!;
  const tourStep = root.querySelector<HTMLElement>("#isg-tour-step")!;
  const tourText = root.querySelector<HTMLElement>("#isg-tour-text")!;
  const tourStartBtn = root.querySelector<HTMLElement>("#isg-tour-start")!;

  function enterTour(i: number): void {
    tourIndex = ((i % pois.length) + pois.length) % pois.length;
    const p = pois[tourIndex];
    poi.select(p.id); // triggers fly-in + card + report
    tourStep.textContent = `${tourIndex + 1} / ${pois.length}`;
    tourText.textContent = p.tour ?? shortTitle(p.title);
    tourBar.classList.add("running");
  }
  function exitTour(): void {
    tourIndex = -1;
    tourBar.classList.remove("running");
    poi.dismiss();
  }

  tourStartBtn.addEventListener("click", () => enterTour(0));
  root.querySelector("#isg-tour-prev")!.addEventListener("click", () => enterTour(tourIndex - 1));
  root.querySelector("#isg-tour-next")!.addEventListener("click", () => enterTour(tourIndex + 1));
  root.querySelector("#isg-tour-exit")!.addEventListener("click", () => exitTour());

  // ---- Info card --------------------------------------------------------
  const card = root.querySelector<HTMLElement>("#isg-card")!;
  const cardIco = root.querySelector<HTMLImageElement>("#isg-card-ico")!;
  const cardTitle = root.querySelector<HTMLElement>("#isg-card-title")!;
  const cardSub = root.querySelector<HTMLElement>("#isg-card-sub")!;
  const cardFacts = root.querySelector<HTMLElement>("#isg-card-facts")!;
  const cardDesc = root.querySelector<HTMLElement>("#isg-card-desc")!;
  const cardReport = root.querySelector<HTMLElement>("#isg-card-report")!;
  root.querySelector("#isg-card-close")!.addEventListener("click", () => poi.dismiss());

  function setActiveRow(id: string | undefined): void {
    for (const [rid, row] of rowById) {
      const active = rid === id;
      row.classList.toggle("active", active);
      if (active) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  function showSite(c: PopupContent): void {
    cardIco.src = makeMarkerImage(c.icon ?? "flag", true);
    cardTitle.textContent = shortTitle(c.title);
    cardSub.textContent = c.subtitle ?? "";
    // Quick-facts grid.
    if (c.facts && c.facts.length) {
      cardFacts.innerHTML = c.facts
        .map(
          (f) =>
            `<div class="isg-fact"><div class="isg-fact-k">${escapeHtml(
              f.label,
            )}</div><div class="isg-fact-v">${escapeHtml(f.value)}</div></div>`,
        )
        .join("");
      cardFacts.style.display = "grid";
    } else {
      cardFacts.innerHTML = "";
      cardFacts.style.display = "none";
    }
    cardDesc.textContent = c.description;
    cardReport.innerHTML = `<p class="isg-report-loading">Analysing site…</p>`;
    card.classList.add("visible");
    setActiveRow(c.poiId);
  }
  function hideSite(): void {
    card.classList.remove("visible");
    setActiveRow(undefined);
  }

  // ---- Survival report (inside the card) --------------------------------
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
        ? field("Resources", escapeHtml(v.resources.value.join(", ")) || "none noted")
        : field("Resources", "data unavailable", true),
      v.temperature.status === "available"
        ? field("Temperature", `${Math.round(v.temperature.value)} °C`)
        : field("Temperature", "data unavailable", true),
    ];

    cardReport.innerHTML =
      `<div class="isg-report-head">Survival Report</div>${rows.join("")}`;
  }

  return { showSite, hideSite, renderReport };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function shortTitle(t: string): string {
  return t.split(" — ")[0];
}
function fmtLat(lat: number): string {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}`;
}
function fmtLon(lon: number): string {
  return `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
}
function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : c === ">" ? "&gt;" : c === '"' ? "&quot;" : "&#39;",
  );
}

// ---------------------------------------------------------------------------
// Markup
// ---------------------------------------------------------------------------
function markup(siteCount: number): string {
  return `
  <div class="isg-topbar">
    <span class="isg-brand-glyph"></span>
    <span class="isg-brand-text">Interplanetary Survival Guide<em>&nbsp;· Mars</em></span>
    <button id="isg-about-btn" class="isg-topbar-btn" aria-label="About">About</button>
  </div>

  <div class="isg-panel" id="isg-panel">
    <div class="isg-panel-head">
      <h1>${siteCount} Sites on Mars</h1>
      <button id="isg-panel-collapse" class="isg-collapse" aria-label="Collapse panel"></button>
    </div>
    <div class="isg-panel-content">
      <div id="isg-sites"></div>
      <p class="isg-panel-hint">Select a site to fly in and read its details, or start the guided tour.</p>
    </div>
  </div>

  <aside class="isg-card" id="isg-card">
    <button id="isg-card-close" class="isg-card-close" aria-label="Close">×</button>
    <div class="isg-card-head">
      <img id="isg-card-ico" class="isg-card-ico" alt="" />
      <div>
        <h2 id="isg-card-title"></h2>
        <div id="isg-card-sub" class="isg-card-sub"></div>
      </div>
    </div>
    <div id="isg-card-facts" class="isg-card-facts"></div>
    <p id="isg-card-desc" class="isg-card-desc"></p>
    <div id="isg-card-report" class="isg-card-report"></div>
  </aside>

  <div class="isg-about" id="isg-about">
    <button id="isg-about-close" class="isg-card-close" aria-label="Close">×</button>
    <h2>About this map</h2>
    <p>An interactive 3D Mars built on NASA's Mars Trek imagery (Viking colorized global mosaic) and
    MOLA elevation. Each marker is a real place on Mars — rover sites, historic landings, candidate
    bases and natural landmarks. Click one to fly in and read a survival report assembled from Mars
    datasets: elevation, nearest water-ice, a hazard rating, resource hints and temperature.</p>
    <h3>Survival Report</h3>
    <p>For a selected site the report combines a MOLA elevation sample, a nearest-neighbour search over
    water-ice deposits, a hazard rating derived from slope / dust-storm / cold data, plus resource and
    temperature readings. Missing data is shown explicitly rather than hidden.</p>
    <h3>Data &amp; credits</h3>
    <p>Mars maps: NASA/USGS Astrogeology Mars Trek (Viking colour mosaic, MOLA terrain). Built with
    CesiumJS. Where a remote dataset is unavailable, a bundled demo sample is used so the map always
    works offline.</p>
  </div>

  <div class="isg-tour" id="isg-tour">
    <button id="isg-tour-start" class="isg-tour-start">▶ Guided tour</button>
    <div class="isg-tour-running">
      <button id="isg-tour-prev" class="isg-tour-nav" aria-label="Previous">‹</button>
      <div class="isg-tour-body">
        <div id="isg-tour-step" class="isg-tour-step"></div>
        <div id="isg-tour-text" class="isg-tour-text"></div>
      </div>
      <button id="isg-tour-next" class="isg-tour-nav" aria-label="Next">›</button>
      <button id="isg-tour-exit" class="isg-tour-exit" aria-label="Exit tour">×</button>
    </div>
  </div>

  <div class="isg-hintbar">
    <span class="isg-kbd">Drag</span> to orbit ·
    <span class="isg-kbd">Scroll</span> to zoom ·
    <span class="isg-kbd">Click</span> a marker to explore
  </div>
`;
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const STYLE = `
<style>
  :root {
    --isg-bg: rgba(14, 16, 24, 0.74);
    --isg-border: rgba(255, 255, 255, 0.10);
    --isg-border-strong: rgba(255, 255, 255, 0.16);
    --isg-text: #eef0f6;
    --isg-muted: #9aa3b8;
    --isg-accent: #ff7a43;
    --isg-shadow: 0 12px 44px rgba(0, 0, 0, 0.6), 0 1px 0 rgba(255,255,255,0.05) inset;
    --isg-font: "Inter", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  }

  #cesiumContainer .cesium-widget-credits,
  #cesiumContainer .cesium-viewer-bottom { display: none !important; }

  .isg-topbar, .isg-panel, .isg-card, .isg-about, .isg-tour, .isg-hintbar {
    font-family: var(--isg-font); color: var(--isg-text); box-sizing: border-box;
  }
  .isg-panel *, .isg-card *, .isg-about *, .isg-tour * { box-sizing: border-box; }

  /* ---- Top brand bar ---- */
  .isg-topbar {
    position: absolute; top: 14px; left: 50%; transform: translateX(-50%);
    z-index: 12; display: flex; align-items: center; gap: 10px;
    padding: 7px 8px 7px 16px; border-radius: 999px;
    background: var(--isg-bg); border: 1px solid var(--isg-border);
    box-shadow: var(--isg-shadow); backdrop-filter: blur(14px) saturate(130%);
    -webkit-backdrop-filter: blur(14px) saturate(130%);
    font-size: 13px; letter-spacing: 0.3px;
  }
  .isg-brand-glyph {
    width: 16px; height: 16px; border-radius: 50%;
    background: radial-gradient(circle at 32% 30%, #ff9a6a 0%, #e4572e 55%, #8c2d12 100%);
    box-shadow: 0 0 10px rgba(255, 112, 67, 0.6);
  }
  .isg-brand-text { font-weight: 600; }
  .isg-brand-text em { color: var(--isg-muted); font-style: normal; font-weight: 400; }
  .isg-topbar-btn {
    margin-left: 4px; padding: 4px 12px; border-radius: 999px; border: 1px solid var(--isg-border);
    background: rgba(255,255,255,0.06); color: var(--isg-text); font-family: inherit;
    font-size: 12px; font-weight: 500; cursor: pointer; transition: background .2s;
  }
  .isg-topbar-btn:hover { background: rgba(255,255,255,0.14); }

  /* ---- Sites panel (left) ---- */
  .isg-panel {
    position: absolute; z-index: 10; top: 64px; left: 16px; width: 282px;
    overflow: hidden; background: var(--isg-bg); border: 1px solid var(--isg-border);
    border-radius: 16px; box-shadow: var(--isg-shadow);
    backdrop-filter: blur(16px) saturate(140%); -webkit-backdrop-filter: blur(16px) saturate(140%);
  }
  .isg-panel-head {
    display: flex; align-items: center; justify-content: space-between;
    padding: 14px 16px 10px;
  }
  .isg-panel-head h1 { font-size: 12px; font-weight: 600; margin: 0;
    text-transform: uppercase; letter-spacing: 1.2px; color: var(--isg-text); }
  .isg-collapse {
    width: 22px; height: 22px; border: 0; cursor: pointer; border-radius: 6px;
    background: rgba(255,255,255,0.06); position: relative; transition: background .2s;
  }
  .isg-collapse:hover { background: rgba(255,255,255,0.12); }
  .isg-collapse::before {
    content: ""; position: absolute; inset: 0; margin: auto; width: 9px; height: 9px;
    border-left: 2px solid var(--isg-muted); border-bottom: 2px solid var(--isg-muted);
    transform: rotate(45deg); left: -2px; transition: transform .3s;
  }
  .isg-panel-content {
    max-height: 64vh; overflow-y: auto; padding: 0 10px 12px;
    transition: max-height .3s ease, opacity .25s ease;
  }
  .isg-panel.collapsed .isg-panel-content { max-height: 0; opacity: 0; padding-bottom: 0; }
  .isg-panel.collapsed .isg-collapse::before { transform: rotate(-135deg); left: 1px; }

  .isg-site {
    display: flex; align-items: center; gap: 10px; width: 100%;
    padding: 9px 10px; margin: 2px 0; border: 1px solid transparent; border-radius: 11px;
    background: transparent; color: var(--isg-text); cursor: pointer; text-align: left;
    font-family: inherit; transition: background .18s, border-color .18s, transform .12s;
  }
  .isg-site:hover { background: rgba(255,255,255,0.06); }
  .isg-site.active { background: rgba(255,122,67,0.12); border-color: rgba(255,122,67,0.4); }
  .isg-site:active { transform: scale(0.98); }
  .isg-site-num {
    width: 20px; height: 20px; flex: 0 0 auto; border-radius: 50%;
    background: rgba(255,255,255,0.08); color: var(--isg-muted);
    font-size: 11px; font-weight: 600; display: flex; align-items: center; justify-content: center;
  }
  .isg-site.active .isg-site-num { background: var(--isg-accent); color: #10121a; }
  .isg-site-ico { width: 24px; height: 31px; flex: 0 0 auto; object-fit: contain; }
  .isg-site-text { display: flex; flex-direction: column; min-width: 0; }
  .isg-site-name { font-size: 13px; font-weight: 600; white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; }
  .isg-site-sub { font-size: 11px; color: var(--isg-muted); white-space: nowrap;
    overflow: hidden; text-overflow: ellipsis; }
  .isg-panel-hint { margin: 10px 8px 2px; font-size: 11.5px; color: var(--isg-muted); line-height: 1.5; }

  /* ---- Info card (right) ---- */
  .isg-card {
    position: absolute; z-index: 11; top: 64px; right: 16px; width: 340px;
    max-height: calc(100vh - 110px); overflow-y: auto;
    background: var(--isg-bg); border: 1px solid var(--isg-border-strong);
    border-radius: 16px; padding: 16px 18px 18px; box-shadow: var(--isg-shadow);
    backdrop-filter: blur(18px) saturate(140%); -webkit-backdrop-filter: blur(18px) saturate(140%);
    opacity: 0; transform: translateX(16px); pointer-events: none;
    transition: opacity .3s ease, transform .3s cubic-bezier(.2,.8,.2,1);
  }
  .isg-card.visible { opacity: 1; transform: translateX(0); pointer-events: auto; }
  .isg-card-close {
    position: absolute; top: 12px; right: 12px; width: 26px; height: 26px;
    border: 0; border-radius: 8px; background: rgba(255,255,255,0.06);
    color: var(--isg-muted); font-size: 18px; line-height: 1; cursor: pointer;
    transition: background .2s, color .2s;
  }
  .isg-card-close:hover { background: rgba(255,255,255,0.14); color: #fff; }
  .isg-card-head { display: flex; align-items: center; gap: 12px; padding-right: 28px; }
  .isg-card-ico { width: 34px; height: 44px; flex: 0 0 auto; object-fit: contain; }
  .isg-card-head h2 { margin: 0; font-size: 16px; font-weight: 600; line-height: 1.2; }
  .isg-card-sub { font-size: 11.5px; color: var(--isg-accent); margin-top: 3px;
    letter-spacing: .3px; text-transform: uppercase; }

  /* Quick-facts grid */
  .isg-card-facts { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 14px; }
  .isg-fact { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.06);
    border-radius: 10px; padding: 8px 10px; }
  .isg-fact-k { font-size: 10px; text-transform: uppercase; letter-spacing: .8px; color: var(--isg-muted); }
  .isg-fact-v { font-size: 12.5px; font-weight: 600; margin-top: 2px; }

  .isg-card-desc { margin: 14px 0 0; font-size: 13px; line-height: 1.55; color: #d7dbe8; }

  .isg-card-report { margin-top: 14px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.08); }
  .isg-report-head { font-size: 11px; font-weight: 600; text-transform: uppercase;
    letter-spacing: 1.2px; color: var(--isg-muted); margin-bottom: 6px; }
  .isg-report-loading { color: var(--isg-muted); font-size: 12.5px; font-style: italic; margin: 4px 0; }

  .isg-field {
    display: flex; justify-content: space-between; align-items: center; gap: 12px;
    padding: 7px 0; border-bottom: 1px solid rgba(255,255,255,0.06); font-size: 13px;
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

  /* ---- About panel ---- */
  .isg-about {
    position: absolute; z-index: 13; top: 50%; left: 50%;
    transform: translate(-50%, -48%) scale(0.98); width: min(520px, calc(100vw - 48px));
    max-height: 80vh; overflow-y: auto;
    background: var(--isg-bg); border: 1px solid var(--isg-border-strong);
    border-radius: 18px; padding: 24px 26px; box-shadow: var(--isg-shadow);
    backdrop-filter: blur(20px) saturate(140%); -webkit-backdrop-filter: blur(20px) saturate(140%);
    opacity: 0; pointer-events: none; transition: opacity .28s ease, transform .28s cubic-bezier(.2,.8,.2,1);
  }
  .isg-about.visible { opacity: 1; pointer-events: auto; transform: translate(-50%, -50%) scale(1); }
  .isg-about h2 { margin: 0 0 12px; font-size: 18px; font-weight: 600; }
  .isg-about h3 { margin: 18px 0 6px; font-size: 12px; text-transform: uppercase;
    letter-spacing: 1px; color: var(--isg-accent); }
  .isg-about p { margin: 0; font-size: 13px; line-height: 1.6; color: #d7dbe8; }

  /* ---- Guided tour (bottom-left) ---- */
  .isg-tour {
    position: absolute; z-index: 11; left: 16px; bottom: 16px;
    font-family: var(--isg-font);
  }
  .isg-tour-start {
    padding: 9px 16px; border-radius: 999px; border: 1px solid var(--isg-border);
    background: var(--isg-bg); color: var(--isg-text); font-family: inherit; font-size: 13px;
    font-weight: 600; cursor: pointer; box-shadow: var(--isg-shadow);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); transition: background .2s;
  }
  .isg-tour-start:hover { background: rgba(255,255,255,0.12); }
  .isg-tour-running { display: none; align-items: center; gap: 10px;
    width: 360px; max-width: calc(100vw - 32px); padding: 10px 12px; border-radius: 14px;
    background: var(--isg-bg); border: 1px solid var(--isg-border-strong); box-shadow: var(--isg-shadow);
    backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px); }
  .isg-tour.running .isg-tour-start { display: none; }
  .isg-tour.running .isg-tour-running { display: flex; }
  .isg-tour-nav {
    width: 30px; height: 30px; flex: 0 0 auto; border: 1px solid var(--isg-border);
    border-radius: 9px; background: rgba(255,255,255,0.06); color: var(--isg-text);
    font-size: 18px; line-height: 1; cursor: pointer; transition: background .2s;
  }
  .isg-tour-nav:hover { background: rgba(255,255,255,0.16); }
  .isg-tour-body { flex: 1 1 auto; min-width: 0; }
  .isg-tour-step { font-size: 10px; text-transform: uppercase; letter-spacing: 1px;
    color: var(--isg-accent); font-weight: 600; }
  .isg-tour-text { font-size: 12.5px; line-height: 1.4; color: #e7ebf4; margin-top: 2px; }
  .isg-tour-exit {
    width: 26px; height: 26px; flex: 0 0 auto; border: 0; border-radius: 8px;
    background: rgba(255,255,255,0.06); color: var(--isg-muted); font-size: 16px; cursor: pointer;
    transition: background .2s, color .2s;
  }
  .isg-tour-exit:hover { background: rgba(255,255,255,0.16); color: #fff; }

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

  .isg-panel-content::-webkit-scrollbar, .isg-card::-webkit-scrollbar,
  .isg-about::-webkit-scrollbar { width: 8px; }
  .isg-panel-content::-webkit-scrollbar-thumb, .isg-card::-webkit-scrollbar-thumb,
  .isg-about::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 8px; }

  @media (max-width: 720px) {
    .isg-panel { width: 220px; }
    .isg-card { width: 264px; }
    .isg-card-facts { grid-template-columns: 1fr; }
    .isg-topbar .isg-brand-text em { display: none; }
    .isg-hintbar { display: none; }
  }
</style>
`;
