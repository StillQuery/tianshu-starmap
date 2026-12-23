import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const coreDir = join(root, "core");
const binDir = join(coreDir, "bin");
mkdirSync(binDir, { recursive: true });

const isWin = process.platform === "win32";
const targetName = isWin
  ? "tianshu-core-windows-amd64.exe"
  : process.platform === "darwin"
    ? `tianshu-core-darwin-${process.arch}`
    : "tianshu-core-linux-amd64";

const outFile = join(binDir, targetName);
console.log(`[build-core] Building ${targetName}...`);
execFileSync("go", ["build", "-ldflags=-s -w", "-o", outFile, "."], {
  cwd: coreDir,
  stdio: "inherit",
});
console.log(`[build-core] Done: ${outFile}`);
