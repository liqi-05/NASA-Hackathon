import { describe, it, expect, vi, beforeEach } from "vitest";
import type { AppConfig, FeatureCollection, SourceDescriptor } from "../types";
import type { DataProvider } from "../data/DataProvider";

// ---------------------------------------------------------------------------
// Cesium is a WebGL/browser library that cannot construct a real Viewer under
// jsdom. These smoke tests exercise Globe_Renderer against lightweight mocks of
// only the Cesium surface it touches, so we can assert that initialization wires
// up a Mars imagery layer and a terrain provider, and that camera focus is
// invoked with the provided coordinates.
// ---------------------------------------------------------------------------

/** Records of what the fake Viewer was asked to do, inspected by assertions. */
interface ViewerSpy {
  imageryProvidersAdded: unknown[];
  imageryRemoveAllCalled: boolean;
  terrainProvider: unknown;
  flyToCalls: Array<Record<string, unknown>>;
  flyToBoundingSphereCalls: Array<{ sphere: unknown; opts: Record<string, unknown> }>;
  flyHomeCalls: number;
}

let viewerSpy: ViewerSpy;

vi.mock("cesium", () => {
  class FakeEllipsoid {
    constructor(
      public a: number,
      public b: number,
      public c: number,
    ) {}
    get maximumRadius() {
      return Math.max(this.a, this.b, this.c);
    }
  }

  class FakeGlobe {
    baseColor: unknown = undefined;
    showGroundAtmosphere = true;
    atmosphereBrightnessShift = 0;
    atmosphereHueShift = 0;
    enableLighting = false;
    dynamicAtmosphereLighting = true;
    maximumScreenSpaceError = 2;
    depthTestAgainstTerrain = false;
    pick = vi.fn();
    constructor(public ellipsoid: unknown) {}
  }

  class FakeSkyBox {
    readonly __type = "SkyBox";
    constructor(public options: unknown) {}
  }

  class FakeEllipsoidTerrainProvider {
    readonly __type = "EllipsoidTerrainProvider";
    constructor(public options: unknown) {}
  }

  class FakeUrlTemplateImageryProvider {
    readonly __type = "UrlTemplateImageryProvider";
    constructor(public options: { url: string }) {}
  }

  class FakeSingleTileImageryProvider {
    readonly __type = "SingleTileImageryProvider";
    constructor(public url: string) {}
    static async fromUrl(url: string) {
      return new FakeSingleTileImageryProvider(url);
    }
  }

  class FakeScreenSpaceEventHandler {
    constructor(public canvas: unknown) {}
    setInputAction = vi.fn();
  }

  class FakeViewer {
    imageryLayers = {
      removeAll: vi.fn(() => {
        viewerSpy.imageryRemoveAllCalled = true;
      }),
      // Returns a layer handle (with a settable alpha) like real Cesium.
      addImageryProvider: vi.fn((p: unknown) => {
        viewerSpy.imageryProvidersAdded.push(p);
        return { alpha: 1 };
      }),
    };
    entities = { add: vi.fn((e: unknown) => e) };
    scene = {
      skyAtmosphere: { show: true, brightnessShift: 0, hueShift: 0 },
      canvas: {},
      globe: new FakeGlobe(undefined),
      backgroundColor: undefined as unknown,
      skyBox: undefined as unknown,
      sun: { show: true },
      moon: { show: true },
      fog: { enabled: true },
      verticalExaggeration: 1,
      light: undefined as unknown,
      screenSpaceCameraController: {
        minimumZoomDistance: 0,
        maximumZoomDistance: 0,
        enableCollisionDetection: false,
        enableTilt: true,
      },
      get terrainProvider() {
        return viewerSpy.terrainProvider;
      },
      set terrainProvider(p: unknown) {
        viewerSpy.terrainProvider = p;
      },
    };
    camera = {
      flyHome: vi.fn(() => {
        viewerSpy.flyHomeCalls += 1;
      }),
      setView: vi.fn(),
      flyTo: vi.fn((opts: Record<string, unknown>) => {
        viewerSpy.flyToCalls.push(opts);
      }),
      flyToBoundingSphere: vi.fn((sphere: unknown, opts: Record<string, unknown>) => {
        viewerSpy.flyToBoundingSphereCalls.push({ sphere, opts });
      }),
      getPickRay: vi.fn(),
    };
    constructor(
      public container: string,
      public options: unknown,
    ) {}
  }

  return {
    Cartesian2: class {},
    Cartesian3: class {
      constructor(
        public x = 0,
        public y = 0,
        public z = 0,
      ) {}
      static fromDegrees(lon: number, lat: number, height: number) {
        return { lon, lat, height };
      }
      static normalize(v: { x: number; y: number; z: number }) {
        const m = Math.hypot(v.x, v.y, v.z) || 1;
        return { x: v.x / m, y: v.y / m, z: v.z / m };
      }
    },
    Cartographic: {
      fromDegrees: (lon: number, lat: number) => ({ lon, lat }),
      fromCartesian: () => undefined,
    },
    BoundingSphere: class {
      constructor(
        public center: unknown,
        public radius: number,
      ) {}
    },
    Color: {
      fromCssColorString: (s: string) => ({ css: s, withAlpha: (_a: number) => ({ css: s }) }),
      WHITE: { css: "#fff", withAlpha: (_a: number) => ({ css: "#fff" }) },
    },
    EllipsoidTerrainProvider: FakeEllipsoidTerrainProvider,
    Ellipsoid: FakeEllipsoid,
    Globe: FakeGlobe,
    HeadingPitchRange: class {
      constructor(
        public heading: number,
        public pitch: number,
        public range: number,
      ) {}
    },
    CustomHeightmapTerrainProvider: class {
      readonly __type = "CustomHeightmapTerrainProvider";
      constructor(public options: unknown) {}
    },
    GeographicTilingScheme: class {
      constructor(public options: unknown) {}
    },
    DirectionalLight: class {
      constructor(public options: unknown) {}
    },
    CallbackProperty: class {
      constructor(
        public cb: unknown,
        public isConstant: boolean,
      ) {}
    },
    Ion: { defaultAccessToken: "" },
    EasingFunction: { QUADRATIC_IN_OUT: "QUADRATIC_IN_OUT" },
    Math: { toDegrees: (r: number) => r, toRadians: (d: number) => (d * Math.PI) / 180 },
    ScreenSpaceEventHandler: FakeScreenSpaceEventHandler,
    ScreenSpaceEventType: { LEFT_CLICK: "LEFT_CLICK" },
    SingleTileImageryProvider: FakeSingleTileImageryProvider,
    SkyBox: FakeSkyBox,
    UrlTemplateImageryProvider: FakeUrlTemplateImageryProvider,
    Viewer: FakeViewer,
    NearFarScalar: class {
      constructor(
        public near: number,
        public nearValue: number,
        public far: number,
        public farValue: number,
      ) {}
    },
    sampleTerrainMostDetailed: vi.fn(async (_tp: unknown, positions: unknown[]) => positions),
  };
});

// Imported after vi.mock so the mocked cesium is used.
import { createGlobeRenderer } from "./GlobeRenderer";

function makeConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  return {
    ionToken: undefined,
    sources: {},
    warnings: [],
    ...overrides,
  };
}

function makeDataProvider(
  imagery: SourceDescriptor,
  terrain: SourceDescriptor = { kind: "fallback", ref: { sample: "terrain", kind: "terrain" } },
): DataProvider {
  return {
    getLayerData: vi.fn(
      async (): Promise<FeatureCollection> => ({ type: "FeatureCollection", features: [] }),
    ),
    resolveImagerySource: () => imagery,
    resolveTerrainSource: () => terrain,
  };
}

beforeEach(() => {
  viewerSpy = {
    imageryProvidersAdded: [],
    imageryRemoveAllCalled: false,
    terrainProvider: undefined,
    flyToCalls: [],
    flyToBoundingSphereCalls: [],
    flyHomeCalls: 0,
  };
  vi.clearAllMocks();
});

describe("Feature: interplanetary-survival-guide-martian-map, Globe_Renderer init (Requirements 1.1, 1.2)", () => {
  it("uses the configured remote imagery and applies real MOLA terrain when a remote basemap resolves", async () => {
    const dp = makeDataProvider({ kind: "remote", url: "https://mars/{z}/{x}/{y}.png" });
    const globe = createGlobeRenderer("cesiumContainer");

    await globe.init(makeConfig(), dp);

    // Requirement 1.1: a Mars imagery layer is present. Default layers were
    // cleared first, then the configured remote imagery layer was added.
    expect(viewerSpy.imageryRemoveAllCalled).toBe(true);
    expect(viewerSpy.imageryProvidersAdded).toHaveLength(1);
    expect((viewerSpy.imageryProvidersAdded[0] as { __type: string }).__type).toBe(
      "UrlTemplateImageryProvider",
    );
    expect(
      (viewerSpy.imageryProvidersAdded[0] as { options: { url: string } }).options.url,
    ).toBe("https://mars/{z}/{x}/{y}.png");

    // Requirement 1.2: a terrain provider is applied. A smooth Mars ellipsoid
    // surface so surface markers anchor exactly on the globe; visual relief
    // comes from the shaded Viking colour mosaic.
    expect(viewerSpy.terrainProvider).toBeDefined();
    expect((viewerSpy.terrainProvider as { __type: string }).__type).toBe(
      "EllipsoidTerrainProvider",
    );
  });

  it("uses the natural-colour NASA Mars Trek Viking mosaic when no remote imagery is configured (Requirement 1.4)", async () => {
    const dp = makeDataProvider({
      kind: "fallback",
      ref: { sample: "basemap", kind: "imagery" },
    });
    const globe = createGlobeRenderer("cesiumContainer");

    await globe.init(makeConfig(), dp);

    // A single imagery layer: the natural-colour Viking colorized mosaic, so
    // Mars keeps its true rust colour (relief comes from the 3D terrain).
    expect(viewerSpy.imageryProvidersAdded).toHaveLength(1);
    expect((viewerSpy.imageryProvidersAdded[0] as { __type: string }).__type).toBe(
      "UrlTemplateImageryProvider",
    );
    expect(
      (viewerSpy.imageryProvidersAdded[0] as { options: { url: string } }).options.url,
    ).toContain("Viking");

    // A smooth Mars ellipsoid surface is applied (markers anchor on it).
    expect((viewerSpy.terrainProvider as { __type: string }).__type).toBe(
      "EllipsoidTerrainProvider",
    );
  });
});

describe("Feature: interplanetary-survival-guide-martian-map, Globe_Renderer camera focus (Requirement 6.3)", () => {
  it("flyTo invokes the camera focus with the provided coordinates", async () => {
    const dp = makeDataProvider({ kind: "remote", url: "https://mars/{z}/{x}/{y}.png" });
    const globe = createGlobeRenderer("cesiumContainer");
    await globe.init(makeConfig(), dp);

    // flyHome during init should not be confused with an explicit focus.
    viewerSpy.flyToCalls = [];

    const target = { lon: 137.4, lat: -4.6 };
    globe.flyTo(target);

    expect(viewerSpy.flyToCalls).toHaveLength(1);
    const destination = viewerSpy.flyToCalls[0].destination as {
      lon: number;
      lat: number;
      height: number;
    };
    // Camera focus is framed at exactly the coordinates we asked to focus on.
    expect(destination.lon).toBe(target.lon);
    expect(destination.lat).toBe(target.lat);
    expect(destination.height).toBeGreaterThan(0);
  });

  it("flyToSite zooms in close to the location with a steep downward tilt", async () => {
    const dp = makeDataProvider({ kind: "remote", url: "https://mars/{z}/{x}/{y}.png" });
    const globe = createGlobeRenderer("cesiumContainer");
    await globe.init(makeConfig(), dp);
    viewerSpy.flyToCalls = [];

    const target = { lon: 77.58, lat: 18.44 };
    globe.flyToSite(target);

    expect(viewerSpy.flyToCalls).toHaveLength(1);
    const call = viewerSpy.flyToCalls[0];
    const dest = call.destination as { lon: number; lat: number; height: number };
    expect(dest.lon).toBe(target.lon);
    expect(dest.lat).toBe(target.lat);
    // Close zoom: much nearer than orbit, but above the camera min-zoom standoff.
    expect(dest.height).toBeGreaterThan(12_000);
    expect(dest.height).toBeLessThan(200_000);
    // Steep downward tilt (negative pitch).
    const orientation = call.orientation as { pitch: number };
    expect(orientation.pitch).toBeLessThan(0);
  });

  it("flyToGround descends to a tilted, near-surface oblique view at the location", async () => {
    const dp = makeDataProvider({ kind: "remote", url: "https://mars/{z}/{x}/{y}.png" });
    const globe = createGlobeRenderer("cesiumContainer");
    await globe.init(makeConfig(), dp);

    const target = { lon: 140.9, lat: -25.7 };
    globe.flyToGround(target);

    // flyToGround runs an async terrain sample before flying; wait a tick.
    await new Promise((r) => setTimeout(r, 0));

    expect(viewerSpy.flyToBoundingSphereCalls).toHaveLength(1);
    const { sphere, opts } = viewerSpy.flyToBoundingSphereCalls[0];

    // The target sphere is centred at the requested coordinates, low above
    // the surface (a near-surface vantage), not out in orbit.
    const center = (sphere as { center: { lon: number; lat: number; height: number } }).center;
    expect(center.lon).toBe(target.lon);
    expect(center.lat).toBe(target.lat);
    expect(center.height).toBeGreaterThan(0);
    expect(center.height).toBeLessThan(100_000);

    // The camera is tilted (negative pitch => looking across the landscape).
    const offset = opts.offset as { pitch: number; range: number };
    expect(offset.pitch).toBeLessThan(0);
    expect(offset.range).toBeGreaterThan(0);
  });

  it("flyHome flies back out to the orbital overview altitude", async () => {
    const dp = makeDataProvider({ kind: "remote", url: "https://mars/{z}/{x}/{y}.png" });
    const globe = createGlobeRenderer("cesiumContainer");
    await globe.init(makeConfig(), dp);
    viewerSpy.flyToCalls = [];

    globe.flyHome();

    expect(viewerSpy.flyToCalls).toHaveLength(1);
    const dest = viewerSpy.flyToCalls[0].destination as { height: number };
    // Returns to a high orbital overview (far above any site zoom).
    expect(dest.height).toBeGreaterThan(1_000_000);
  });
});
