/**
 * Space-element marker icons for points of interest.
 *
 * Each marker is built entirely as an SVG data URL (a glassy teardrop pin with
 * a soft glow and a crisp vector icon inside), so it stays sharp at any zoom
 * and renders identically across platforms. No image assets required; Cesium
 * billboards accept SVG data URLs directly.
 */

/** Inner icon markup (24x24 viewBox path data, drawn centred in the pin disc). */
const ICON_PATHS: Record<string, string> = {
  // Habitat / crewed base dome.
  habitat:
    '<path d="M3 13a9 9 0 0 1 18 0" /><path d="M2 13h20" /><path d="M8 13v-2M12 13V9M16 13v-2" />',
  // Rover (body, wheels, mast).
  rover:
    '<rect x="4" y="9" width="13" height="6" rx="1" /><circle cx="7" cy="17" r="1.6" /><circle cx="14" cy="17" r="1.6" /><path d="M17 12h3M12 9V5h4" />',
  // Snowflake (water ice / cold).
  snowflake:
    '<path d="M12 2v20M4 6l16 12M20 6L4 18" /><path d="M12 5l-2.5 2M12 5l2.5 2M12 19l-2.5-2M12 19l2.5-2" />',
  // Warning triangle (hazard).
  warning: '<path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4M12 17h.01" />',
  // Dust storm / swirling wind.
  storm:
    '<path d="M3 8h11a3 3 0 1 0-3-3" /><path d="M3 12h15a3 3 0 1 1-3 3" /><path d="M3 16h9a2.5 2.5 0 1 1-2.5 2.5" />',
  // Flag (default / landing site).
  flag: '<path d="M6 21V4" /><path d="M6 4h11l-2 3 2 3H6" />',
  // Satellite / orbiter.
  satellite:
    '<path d="M4 10 10 4M7 7l-4 4 3 3 4-4M13 11l4 4 3-3-4-4M11 13l-7 7M14 3l2 2M19 8l2 2" />',
};

/** Public: the set of known icon keys (for validation / UI). */
export const MARKER_ICON_KEYS = Object.keys(ICON_PATHS);

/**
 * Build a marker pin as an SVG data URL. `active` renders a brighter, larger
 * accent (used for the currently-selected site).
 */
export function makeMarkerImage(icon: string, active = false): string {
  const inner = ICON_PATHS[icon] ?? ICON_PATHS.flag;
  const ring = active ? "#ffd27a" : "#ff8a4c";
  // Stronger default glow so markers pop against the Martian surface.
  const glowA = active ? 0.95 : 0.7;
  const stroke = active ? "#fff4e6" : "#ffe6d4";
  const ringW = active ? 3 : 2.2;
  const ringO = active ? 1 : 0.8;

  // The teardrop tip sits at the exact bottom of the viewBox (y = 112) so a
  // billboard with verticalOrigin BOTTOM anchors the tip precisely on the
  // location — no empty padding below the tip to push the pin off its point.
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="112" viewBox="0 0 96 112">
  <defs>
    <radialGradient id="g" cx="50%" cy="38%" r="60%">
      <stop offset="0%" stop-color="${ring}" stop-opacity="${glowA}"/>
      <stop offset="100%" stop-color="${ring}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="d" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#2b3246"/>
      <stop offset="100%" stop-color="#0f1118"/>
    </linearGradient>
  </defs>
  <rect width="96" height="112" fill="url(#g)"/>
  <path d="M34 66 Q48 112 62 66 Z" fill="#141822" opacity="0.95"/>
  <circle cx="48" cy="46" r="36" fill="url(#d)" stroke="rgba(255,255,255,0.28)" stroke-width="3"/>
  <circle cx="48" cy="46" r="31.5" fill="none" stroke="${ring}" stroke-opacity="${ringO}" stroke-width="${ringW}"/>
  <g transform="translate(33,31) scale(1.25)" fill="none" stroke="${stroke}" stroke-width="2"
     stroke-linecap="round" stroke-linejoin="round">${inner}</g>
</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
