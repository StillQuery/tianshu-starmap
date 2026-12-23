import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdirSync } from "node:fs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const defaultTarget = process.argv[2] || join(root, "..", "..", "01_projects", "branchopus");
const dataDir = join(root, ".preview-data");
mkdirSync(dataDir, { recursive: true });

const exe = join(
  root,
  "core",
  "bin",
  process.platform === "win32" ? "tianshu-core-windows-amd64.exe" : "tianshu-core-linux-amd64",
);

const child = spawn(exe, ["--data-dir", dataDir], { stdio: ["pipe", "pipe", "inherit"] });
const rl = createInterface({ input: child.stdout, crlfDelay: Infinity });
const pending = new Map();
const progressListeners = new Set();
let seq = 0;

rl.on("line", (line) => {
  const s = line.trim();
  if (!s) return;
  try {
    const msg = JSON.parse(s);
    if (!msg.id && msg.method === "workspace.progress") {
      for (const fn of progressListeners) fn(msg.params);
      return;
    }
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.reject(new Error(msg.error.message || msg.error.code));
    else p.resolve(msg.result);
  } catch {}
});

function callCore(method, params) {
  const id = `pv-${++seq}`;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    child.stdin.write(`${JSON.stringify({ id, method, params })}\n`);
  });
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const txt = Buffer.concat(chunks).toString("utf8").trim();
  return txt ? JSON.parse(txt) : {};
}

const HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <title>天枢·星图 — 本地预览驾驶舱</title>
  <style>html, body, #root { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #060a14; }</style>
</head>
<body>
  <div id="root"></div>
  <script src="/preview.global.js"></script>
</body>
</html>`;

const PORT = Number(process.env.PORT || 4318);
const server = createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
  try {
    if (url.pathname === "/" || url.pathname === "/index.html") {
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      res.end(HTML);
      return;
    }
    if (url.pathname === "/preview.global.js") {
      const js = await readFile(join(root, "preview-dist", "preview.iife.js"));
      res.writeHead(200, { "content-type": "application/javascript; charset=utf-8" });
      res.end(js);
      return;
    }
    if (url.pathname === "/tianshu-dsh/api/status") {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        coreReady: true,
        llmAvailable: false,
        modelRoute: "preview: local-deterministic-0token",
        defaultPath: defaultTarget,
      }));
      return;
    }
    if (req.method === "GET" && url.pathname === "/tianshu-dsh/api/fs/places") {
      const places = await callCore("fs.places", {});
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(places));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/fs/browse") {
      const body = await readBody(req);
      const listing = await callCore("fs.browse", { path: body.path || "" });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(listing));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/workspace/open") {
      const body = await readBody(req);
      const snap = await callCore("workspace.open", { rootPath: body.rootPath });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(snap));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/workspace/open-stream") {
      const body = await readBody(req);
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      });
      const emit = (event, data) => {
        if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };
      const listener = (prog) => emit("progress", prog);
      progressListeners.add(listener);
      const onAbort = () => {
        if (!res.writableEnded) {
          void callCore("system.cancel", {}).catch(() => {});
        }
      };
      res.once("close", onAbort);
      try {
        const snap = await callCore("workspace.open", { rootPath: body.rootPath });
        emit("done", snap);
      } catch (err) {
        emit("error", { error: err instanceof Error ? err.message : String(err) });
      } finally {
        res.off("close", onAbort);
        progressListeners.delete(listener);
        if (!res.writableEnded) res.end();
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/workspace/open-cached") {
      const body = await readBody(req);
      const snap = await callCore("workspace.openCached", { archiveId: body.archiveId });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(snap));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/workspace/rebuild-stream") {
      const body = await readBody(req);
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      });
      const emit = (event, data) => {
        if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };
      const listener = (prog) => emit("progress", prog);
      progressListeners.add(listener);
      const onAbort = () => {
        if (!res.writableEnded) {
          void callCore("system.cancel", {}).catch(() => {});
        }
      };
      res.once("close", onAbort);
      try {
        const snap = await callCore("workspace.rebuild", { workspaceId: body.workspaceId });
        emit("done", snap);
      } catch (err) {
        emit("error", { error: err instanceof Error ? err.message : String(err) });
      } finally {
        res.off("close", onAbort);
        progressListeners.delete(listener);
        if (!res.writableEnded) res.end();
      }
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/ai-galaxy/get") {
      const body = await readBody(req);
      const result = await callCore("aiGalaxy.get", { workspaceId: body.workspaceId, branchId: body.branchId || "" });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/ai-galaxy/plan") {
      const body = await readBody(req);
      const plan = await callCore("aiGalaxy.prepare", {
        workspaceId: body.workspaceId,
        branchId: body.branchId || "root",
        includeDigests: false,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(plan));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/ai-galaxy/build-stream") {
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
      });
      res.write(`event: error\ndata: ${JSON.stringify({ error: "独立预览模式未接入宿主大模型，请在 DeepSeek Harness 内生成 AI 认知星系" })}\n\n`);
      res.end();
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/branch/reveal") {
      const body = await readBody(req);
      const brief = await callCore("branch.brief", {
        workspaceId: body.workspaceId,
        branchId: body.branchId || "root",
        tokenBudget: body.tokenBudget || 3000,
      });
      // Use deterministic fallback in standalone preview
      const updates = brief.items
        .filter((it) => it.kind === "file")
        .map((it) => ({
          id: it.id,
          displayTitle: it.outlines?.[0]?.slice(0, 26) || it.name.replace(/\.[^.]+$/, ""),
          roleLabel: it.localHint === "core" ? "核心交付" : it.localHint === "waste" ? "废稿残骸" : "工作记录",
          summary: it.excerpt ? it.excerpt.slice(0, 36) : `${it.sizeKb} KB`,
          evidence: it.outlines?.[0] ? `大纲标题：${it.outlines[0]}` : it.hintReason || "本地硬分析提取",
          starRole: it.localHint,
          roleReason: it.hintReason,
        }));
      const snap = await callCore("overlay.applyReveal", {
        workspaceId: brief.workspaceId,
        branchId: brief.branchId,
        branchRole: "本地初洗星域",
        branchSummary: `已压缩并整理 ${brief.includedCount} 个节点（估算 ${brief.estimatedTokens} tokens）`,
        nodeUpdates: updates,
      });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        snapshot: snap,
        briefTokens: brief.estimatedTokens,
        modelUsed: "preview-local-0token",
        mode: "local_fallback",
      }));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/overlay/patch") {
      const body = await readBody(req);
      const snap = await callCore("overlay.patch", body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(snap));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/overlay/pin-branch") {
      const body = await readBody(req);
      const snap = await callCore("overlay.pinBranch", body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(snap));
      return;
    }
    if (req.method === "POST" && url.pathname === "/tianshu-dsh/api/context/export") {
      const body = await readBody(req);
      const result = await callCore("context.export", body);
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(result));
      return;
    }
    res.writeHead(404, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: "not found" }));
  } catch (err) {
    res.writeHead(500, { "content-type": "application/json" });
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
  }
});

await callCore("system.handshake", { protocolVersion: 1 });
server.listen(PORT, "127.0.0.1", () => {
  console.log(`[starmap-preview] Open http://127.0.0.1:${PORT} (default folder: ${defaultTarget})`);
});
