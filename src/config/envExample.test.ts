import { describe, it, expect, vi, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, ENV_KEYS, ION_TOKEN_KEY } from "./loadConfig";

/**
 * Resolve the committed `.env.example` from the repository root. Vitest runs
 * with the repo root as cwd, but fall back to walking up from this test file
 * so the smoke test is robust regardless of the working directory.
 */
function readEnvExample(): string {
  const candidates = [
    resolve(process.cwd(), ".env.example"),
    resolve(dirname(fileURLToPath(import.meta.url)), "../../.env.example"),
  ];
  for (const path of candidates) {
    try {
      return readFileSync(path, "utf8");
    } catch {
      // try next candidate
    }
  }
  throw new Error(
    `.env.example not found; looked in:\n${candidates.join("\n")}`,
  );
}

/** Env var names declared (left of `=`) in a dotenv-style file. */
function declaredKeys(contents: string): Set<string> {
  const keys = new Set<string>();
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0 || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    keys.add(line.slice(0, eq).trim());
  }
  return keys;
}

describe("Feature: interplanetary-survival-guide-martian-map — config warning on absent ion token (Requirement 2.2)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs a configuration warning to console when the ion token is absent", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const cfg = loadConfig({});
    // Mirror the startup boundary (src/main.ts) that surfaces warnings.
    for (const w of cfg.warnings) console.warn(`[config] ${w}`);

    expect(warn).toHaveBeenCalled();
    const logged = warn.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(logged).toContain(ION_TOKEN_KEY);
  });

  it("logs no configuration warning when the ion token is present", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const cfg = loadConfig({ [ION_TOKEN_KEY]: "a-token" });
    for (const w of cfg.warnings) console.warn(`[config] ${w}`);

    expect(warn).not.toHaveBeenCalled();
  });
});

describe("Feature: interplanetary-survival-guide-martian-map — .env.example coverage (Requirement 2.4)", () => {
  it("documents every env key referenced by Config_Loader", () => {
    const documented = declaredKeys(readEnvExample());

    const missing = ENV_KEYS.filter((k) => !documented.has(k));
    expect(missing, `.env.example is missing keys: ${missing.join(", ")}`).toEqual([]);
  });
});
