import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: { index: "src/index.ts" },
    format: ["esm"],
    platform: "node",
    target: "node22",
    outDir: "lib",
    dts: true,
    clean: true,
    external: [/^@deepseek-ai\//, /^node:/],
  },
  {
    entry: { client: "src/client/index.tsx" },
    format: ["cjs"],
    platform: "browser",
    target: "es2022",
    outDir: "lib",
    dts: false,
    clean: false,
    external: ["react", "react-dom", "react/jsx-runtime"],
    minify: true,
    outputOptions: {
      entryFileNames: "[name].js",
      banner:
        'window.__ModuleLoader__.load({ id: "tianshu-dsh", factory: (require) => {\nvar module = { exports: {} }; var exports = module.exports;\n',
      footer: "\nreturn module.exports; } });",
    },
  },
]);
