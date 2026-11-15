import { defineConfig, type Plugin } from "vitest/config";
import { readFileSync } from "node:fs";

function geojson(): Plugin {
  return {
    name: "geojson-loader",
    transform(_code, id) {
      if (!id.endsWith(".geojson")) return null;
      const json = readFileSync(id, "utf8");
      return { code: `export default ${json};`, map: null };
    },
  };
}

export default defineConfig({
  plugins: [geojson()],
  test: {
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.test.ts"],
  },
});
