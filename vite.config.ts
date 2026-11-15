import { defineConfig, type Plugin } from "vite";
import cesium from "vite-plugin-cesium";
import { readFileSync } from "node:fs";

/** Load *.geojson files as JSON modules (default export). */
function geojson(): Plugin {
  return {
    name: "geojson-loader",
    transform(_code, id) {
      if (!id.endsWith(".geojson")) return null;
      const json = readFileSync(id, "utf8");
      return {
        code: `export default ${json};`,
        map: null,
      };
    },
  };
}

// Base path: "/" for local/dev, or "/<repo>/" on GitHub Pages via VITE_BASE.
const base = process.env.VITE_BASE ?? "/";

export default defineConfig({
  base,
  plugins: [geojson(), cesium()],
  server: { port: 5173, open: true },
});
