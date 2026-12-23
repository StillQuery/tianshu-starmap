import { execFileSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
execFileSync("go", ["test", "-v", "./..."], {
  cwd: join(root, "core"),
  stdio: "inherit",
});
