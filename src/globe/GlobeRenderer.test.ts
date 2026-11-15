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
  }

  class FakeGlobe {
    baseColor: unknown = undefined;
    showGroundAtmosphere = true;
    atmosphereBrightnessShift = 0;
    atmosphereHueShift = 0;
    enableLighting = false;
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
      addImageryProvider: vi.fn((p: unknown) => {
        viewerSpy.imageryProvidersAdded.push(p);
      }),
    };
    scene = {
      skyAtmosphere: { show: true, brightnessShift: 0, hueShift: 0 },
      canvas: {},
      globe: new FakeGlobe(undefined),
      backgroundColor: undefined as unknown,
      skyBox: undefined as unknown,
      sun: { show: true },
      moon: { show: true },
      fog: { enabled: true },
      screenSpaceCameraController: {
        minimumZoomDistance: 0,
        maximumZoomDistance: 0,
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
      flyTo: vi.fn((opts: Record<string, unknown>) => {
        viewerSpy.flyToCalls.push(opts);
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
    Cartesian3: {
      fromDegrees: (lon: number, lat: number, height: number) => ({
        lon,
        lat,
        height,
      }),
    },
    Cartographic: {
      fromDegrees: (lon: number, lat: number) => ({ lon, lat }),
      fromCartesian: () => undefined,
    },
    Color: { fromCssColorString: (s: string) => ({ css: s }) },
    EllipsoidTerrainProvider: FakeEllipsoidTerrainProvider,
    Ellipsoid: FakeEllipsoid,
    Globe: FakeGlobe,
    Ion: { defaultAccessToken: "" },
    Math: { toDegrees: (r: number) => r },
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
    sampleTerrainMostDetailed: vi.fn(),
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
    flyHomeCalls: 0,
  };
  vi.clearAllMocks();
});

describe("Feature: interplanetary-survival-guide-martian-map, Globe_Renderer init (Requirements 1.1, 1.2)", () => {
  it("initializes with exactly one Mars imagery layer and a terrain provider when remote imagery resolves", async () => {
    const dp = makeDataProvider({ kind: "remote", url: "https://mars/{z}/{x}/{y}.png" });
    const globe = createGlobeRenderer("cesiumContainer");

    await globe.init(makeConfig(), dp);

    // Requirement 1.1: a Mars imagery layer is present. Default layers were
    // cleared first, then exactly the Mars imagery layer was added.
    expect(viewerSpy.imageryRemoveAllCalled).toBe(true);
    expect(viewerSpy.imageryProvidersAdded).toHaveLength(1);
    expect((viewerSpy.imageryProvidersAdded[0] as { __type: string }).__type).toBe(
      "UrlTemplateImageryProvider",
    );
    expect(
      (viewerSpy.imageryProvidersAdded[0] as { options: { url: string } }).options.url,
    ).toBe("https://mars/{z}/{x}/{y}.png");

    // Requirement 1.2: a terrain provider is applied to the globe surface.
    expect(viewerSpy.terrainProvider).toBeDefined();
    expect((viewerSpy.terrainProvider as { __type: string }).__type).toBe(
      "EllipsoidTerrainProvider",
    );
  });

  it("falls back to a bundled Mars imagery texture when no remote imagery is configured (Requirement 1.4)", async () => {
    const dp = makeDataProvider({
      kind: "fallback",
      ref: { sample: "basemap", kind: "imagery" },
    });
    const globe = createGlobeRenderer("cesiumContainer");

    await globe.init(makeConfig(), dp);

    expect(viewerSpy.imageryProvidersAdded).toHaveLength(1);
    expect((viewerSpy.imageryProvidersAdded[0] as { __type: string }).__type).toBe(
      "SingleTileImageryProvider",
    );
    // A terrain provider is still applied so the globe stays interactive.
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
});
