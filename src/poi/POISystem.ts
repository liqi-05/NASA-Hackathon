import type { LonLat, POI } from "../types";

export interface Marker {
  poiId: string;
  location: LonLat;
  title: string;
  /** Cute space-element glyph for the clickable marker. */
  icon?: string;
}

export interface PopupContent {
  poiId: string;
  title: string;
  description: string;
  subtitle?: string;
  icon?: string;
  location: LonLat;
  facts?: import("../types").POIFact[];
  tour?: string;
}

export interface POISystem {
  buildMarkers(pois: POI[]): Marker[];
  renderPopup(poi: POI): PopupContent;
  select(poiId: string): void;
  dismiss(): void;
  openPopupCount(): number;
  openPopupId(): string | undefined;
}

/**
 * POI system. Pure, UI-agnostic core: builds one marker per POI, renders popup
 * content, and enforces a single-open-popup invariant. The host supplies
 * callbacks to reflect selection in the UI and to frame the camera.
 */
export function createPOISystem(
  pois: POI[],
  hooks: {
    onOpen?: (content: PopupContent) => void;
    /** Fired whenever the current popup is closed (switching sites or dismissing). */
    onClose?: () => void;
    /** Fired only when the selection is fully dismissed (not when switching sites). */
    onDismiss?: () => void;
    onFrame?: (location: LonLat) => void;
  } = {},
): POISystem {
  const byId = new Map(pois.map((p) => [p.id, p]));
  let openId: string | undefined;

  function buildMarkers(list: POI[]): Marker[] {
    return list.map((p) => ({
      poiId: p.id,
      location: p.location,
      title: p.title,
      icon: p.icon,
    }));
  }

  function renderPopup(poi: POI): PopupContent {
    return {
      poiId: poi.id,
      title: poi.title,
      description: poi.description,
      subtitle: poi.subtitle,
      icon: poi.icon,
      location: poi.location,
      facts: poi.facts,
      tour: poi.tour,
    };
  }

  function select(poiId: string): void {
    const poi = byId.get(poiId);
    if (!poi) return;
    // Close any currently open popup first (single-open invariant).
    if (openId !== undefined && openId !== poiId) {
      hooks.onClose?.();
    }
    openId = poiId;
    hooks.onOpen?.(renderPopup(poi));
    hooks.onFrame?.(poi.location);
  }

  function dismiss(): void {
    if (openId !== undefined) {
      openId = undefined;
      hooks.onClose?.();
      hooks.onDismiss?.();
    }
  }

  function openPopupCount(): number {
    return openId === undefined ? 0 : 1;
  }

  function openPopupId(): string | undefined {
    return openId;
  }

  return {
    buildMarkers,
    renderPopup,
    select,
    dismiss,
    openPopupCount,
    openPopupId,
  };
}
