import { describe, it, expect } from "vitest";
import fc from "fast-check";
import { loadConfig, ENV_KEYS, ION_TOKEN_KEY, SOURCE_TEMPLATES } from "./loadConfig";

describe("Feature: interplanetary-survival-guide-martian-map, Property 3: startup tolerates an absent ion token", () => {
  // Generates arbitrary environment records that never contain the ion token key.
  // Keys are drawn from the loader's known URL keys plus arbitrary noise keys; the
  // ion token key is explicitly stripped so the generated env always lacks it.
  const envWithoutIonToken = fc
    .dictionary(
      fc.oneof(
        fc.constantFrom(...ENV_KEYS.filter((k) => k !== ION_TOKEN_KEY)),
        fc.string(),
      ),
      fc.oneof(fc.webUrl(), fc.string({ minLength: 1, maxLength: 40 })),
    )
    .map((env) => {
      const { [ION_TOKEN_KEY]: _omit, ...rest } = env;
      return rest as Record<string, string | undefined>;
    });

  it("does not throw, leaves token unset, warns, and every default source is token-free", () => {
    fc.assert(
      fc.property(envWithoutIonToken, (env) => {
        // Does not throw: reaching the assertions below is the guarantee.
        const cfg = loadConfig(env);

        // Leaves the token unset.
        expect(cfg.ionToken).toBeUndefined();

        // Records at least one configuration warning.
        expect(cfg.warnings.length).toBeGreaterThan(0);

        // Every source selected as a default (no remote URL configured) requires
        // no ion token.
        for (const spec of Object.values(cfg.sources)) {
          const isDefault = spec.remoteUrl === undefined;
          if (isDefault) {
            expect(spec.requiresIonToken).toBe(false);
          }
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("Feature: interplanetary-survival-guide-martian-map, Property 2: configured values originate from the environment", () => {
  it("reads token and urls from env keys", () => {
    const cfg = loadConfig({ [ION_TOKEN_KEY]: "tok", VITE_WATER_ICE_URL: "https://x/w.geojson" });
    expect(cfg.ionToken).toBe("tok");
    expect(cfg.sources.waterIce.remoteUrl).toBe("https://x/w.geojson");
  });
  it("every source always has a fallback", () => {
    const cfg = loadConfig({});
    for (const s of Object.values(cfg.sources)) expect(s.fallback).toBeDefined();
  });
  it("ENV_KEYS includes the ion token key", () => {
    expect(ENV_KEYS).toContain(ION_TOKEN_KEY);
  });
});

// An arbitrary environment record over every key the loader reads. Each key may
// be absent, blank/whitespace-only (treated as absent), or a concrete value.
const envArb = fc.dictionary(
  fc.constantFrom(...ENV_KEYS),
  fc.oneof(
    fc.constant(undefined),
    fc.constantFrom("", "   ", "\t"),
    fc.webUrl(),
    fc.string({ minLength: 1, maxLength: 40 }),
  ),
);

/** Mirror of the loader's own non-empty rule: trim, then undefined if empty. */
function expectedNonEmpty(v: string | undefined): string | undefined {
  if (v === undefined) return undefined;
  const t = v.trim();
  return t.length > 0 ? t : undefined;
}

describe("Feature: interplanetary-survival-guide-martian-map, Property 2: Configured values originate from the environment", () => {
  it("token and every source URL come from the environment or stay unset (no embedded secrets)", () => {
    fc.assert(
      fc.property(envArb, (env) => {
        const cfg = loadConfig(env);

        // Part 1: the ion token is read from its environment key when present.
        expect(cfg.ionToken).toBe(expectedNonEmpty(env[ION_TOKEN_KEY]));

        // Part 2: every external source URL equals its environment-provided
        // value, or is undefined when the env does not supply one. No URL is
        // ever conjured from source code.
        for (const t of SOURCE_TEMPLATES) {
          const expectedUrl = expectedNonEmpty(env[t.urlEnvKey]);
          const spec = cfg.sources[t.id];
          expect(spec.remoteUrl).toBe(expectedUrl);
          // Every source always carries a bundled fallback regardless of env.
          expect(spec.fallback).toBeDefined();
        }
      }),
      { numRuns: 200 },
    );
  });
});
