import {
  Color,
  ConstantProperty,
  GeoJsonDataSource,
  HeightReference,
  Viewer,
} from "cesium";
import type { FeatureCollection, LayerDef, LayerGroup } from "../types";
import type { DataProvider } from "../data/DataProvider";

/** Default layer definitions. Essentials are visible by default. */
export const DEFAULT_LAYERS: LayerDef[] = [
  { id: "waterIce", group: "essentials", label: "Water / Ice Deposits", defaultVisible: true },
  { id: "sites", group: "essentials", label: "Landing / Base Sites", defaultVisible: true },
  { id: "slopes", group: "hazards", label: "Steep Slopes", defaultVisible: false },
  { id: "dustStorm", group: "hazards", label: "Dust-Storm-Prone Regions", defaultVisible: false },
  { id: "extremeCold", group: "hazards", label: "Extreme-Cold Zones", defaultVisible: false },
  { id: "resources", group: "resources", label: "Mineral / Resource Hints", defaultVisible: false },
  { id: "temperature", group: "climate", label: "Temperature Overlay", defaultVisible: false },
];

const LAYER_COLORS: Record<string, string> = {
  waterIce: "#4fc3f7",
  sites: "#81c784",
  slopes: "#ff8a65",
  dustStorm: "#ffd54f",
  extremeCold: "#90caf9",
  resources: "#ba68c8",
  temperature: "#e57373",
};

export interface LayerManager {
  register(defs: LayerDef[]): void;
  load(layerId: string): Promise<void>;
  setVisible(layerId: string, visible: boolean): void;
  isVisible(layerId: string): boolean;
  toggle(layerId: string): void;
  defs(): LayerDef[];
  byGroup(group: LayerGroup): LayerDef[];
}

/**
 * Layer registry with a pure visibility map mirrored onto Cesium data sources.
 * When no Viewer is supplied (e.g. unit tests), visibility is pure in-memory state.
 */
export function createLayerManager(
  dp: DataProvider,
  viewer?: Viewer,
): LayerManager {
  const registry = new Map<string, LayerDef>();
  const visibility = new Map<string, boolean>();
  const loaded = new Map<string, GeoJsonDataSource>();

  function register(defs: LayerDef[]): void {
    for (const d of defs) {
      registry.set(d.id, d);
      visibility.set(d.id, d.defaultVisible);
    }
  }

  async function load(layerId: string): Promise<void> {
    if (!registry.has(layerId) || loaded.has(layerId)) return;
    const fc: FeatureCollection = await dp.getLayerData(layerId);
    if (!viewer) {
      // Headless: mark loaded with no Cesium side effects.
      loaded.set(layerId, {} as GeoJsonDataSource);
      return;
    }
    const color = Color.fromCssColorString(LAYER_COLORS[layerId] ?? "#ffffff");
    const ds = await GeoJsonDataSource.load(fc, {
      markerColor: color,
      stroke: color,
      fill: color.withAlpha(0.35),
      // Pin features to the terrain surface so they don't float above the
      // (vertically-exaggerated) relief in a detached ring.
      clampToGround: true,
    });
    // Enforce ground clamping on every point/billboard/label marker. clampToGround
    // covers polylines/polygons; point graphics need heightReference set too.
    const clamp = new ConstantProperty(HeightReference.CLAMP_TO_GROUND);
    for (const entity of ds.entities.values) {
      if (entity.billboard) entity.billboard.heightReference = clamp;
      if (entity.point) entity.point.heightReference = clamp;
      if (entity.label) entity.label.heightReference = clamp;
    }
    ds.show = visibility.get(layerId) ?? false;
    await viewer.dataSources.add(ds);
    loaded.set(layerId, ds);
  }

  function setVisible(layerId: string, visible: boolean): void {
    if (!registry.has(layerId)) return;
    visibility.set(layerId, visible);
    const ds = loaded.get(layerId);
    if (ds && "show" in ds) (ds as GeoJsonDataSource).show = visible;
  }

  function isVisible(layerId: string): boolean {
    return visibility.get(layerId) ?? false;
  }

  function toggle(layerId: string): void {
    setVisible(layerId, !isVisible(layerId));
  }

  function defs(): LayerDef[] {
    return [...registry.values()];
  }

  function byGroup(group: LayerGroup): LayerDef[] {
    return defs().filter((d) => d.group === group);
  }

  return { register, load, setVisible, isVisible, toggle, defs, byGroup };
}
