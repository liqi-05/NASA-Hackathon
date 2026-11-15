import type { LonLat, POI } from "../types";

export interface Marker {
  poiId: string;
  location: LonLat;
  title: string;
}

export interface PopupContent {
  poiId: string;
  title: string;
  description: string;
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
    onClose?: () => void;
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
    }));
  }

  function renderPopup(poi: POI): PopupContent {
    return { poiId: poi.id, title: poi.title, description: poi.description };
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
