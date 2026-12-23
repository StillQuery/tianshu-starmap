import { defineConfig } from "tsdown";

export default defineConfig({
  entry: { preview: "src/client/preview-entry.tsx" },
  format: ["iife"],
  platform: "browser",
  target: "es2022",
  outDir: "preview-dist",
  dts: false,
  clean: true,
  noExternal: [/.*/],
  minify: true,
  define: {
    "process.env.NODE_ENV": '"production"',
  },
});
