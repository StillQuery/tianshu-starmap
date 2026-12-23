import { chmod, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { CoreClient, type DshSubprocessService } from "./core-client.js";
import { runAiGalaxyPipeline } from "./ai-galaxy.js";
import { listHostModels, runHostLlmReveal, type DshLlmService } from "./llm-reveal.js";
import type {
  AIGalaxyGetResult,
  AIGalaxyPlan,
  AIGalaxySnapshot,
  BranchBriefPayload,
  ContextExportResult,
  OverlayPatch,
  RevealResponse,
  StarMapSnapshot,
} from "./types.js";

const API_PREFIX = "/tianshu-dsh/api/";

export const name = "tianshu-dsh";
export const inject = ["subprocess", "tools", "webServer", "llm"] as const;

interface DshDefaultModelService {
  currentSelection?(): unknown;
}

interface DshPluginContext {
  subprocess: DshSubprocessService;
  tools: { register(tool: unknown): () => void };
  webServer: {
    host: string;
    port?: number;
    register(route: {
      kind: "prefix";
      path: string;
      handler: (req: IncomingMessage, res: ServerResponse) => Promise<void> | void;
    }): () => void;
  };
  llm?: DshLlmService;
  get?(service: string): unknown;
  inject?(services: string[], callback: (ctx: Record<string, unknown>) => void | (() => void)): unknown;
  logger?: { info(msg: string): void; error(msg: string): void; warn?(msg: string): void };
  effect(fn: () => void | (() => void | Promise<void>), label?: string): void;
}

function resolveCoreExecutable(): string {
  const file =
    process.platform === "win32"
      ? "tianshu-core-windows-amd64.exe"
      : process.platform === "darwin"
        ? `tianshu-core-darwin-${process.arch}`
        : "tianshu-core-linux-amd64";
  return fileURLToPath(new URL(`../core/bin/${file}`, import.meta.url));
}

function getLlmService(ctx: DshPluginContext): DshLlmService | undefined {
  try {
    if (ctx.llm) return ctx.llm;
  } catch {
    // ignore
  }
  if (typeof ctx.get === "function") {
    try {
      return ctx.get("llm") as DshLlmService | undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function readJsonBody(req: IncomingMessage, maxBytes = 256 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > maxBytes) throw new Error("request body too large");
    chunks.push(buf);
  }
  const text = Buffer.concat(chunks).toString("utf8").trim();
  if (!text) return {};
  return JSON.parse(text) as Record<string, unknown>;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(payload);
}

function isAllowedOrigin(req: IncomingMessage): boolean {
  if (req.headers["x-tianshu-dsh-request"] !== "1") return false;
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const parsed = new URL(origin);
    return parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
  } catch {
    return false;
  }
}

function getDefaultModelService(
  ctx: DshPluginContext,
  captured?: DshDefaultModelService,
): DshDefaultModelService | undefined {
  if (captured) return captured;
  if (typeof ctx.get === "function") {
    try {
      return ctx.get("agentDefaultModel") as DshDefaultModelService | undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

async function readPreferredRoute(
  ctx: DshPluginContext,
  captured?: DshDefaultModelService,
): Promise<{ provider?: string; model?: string } | undefined> {
  const svc = getDefaultModelService(ctx, captured);
  if (!svc || typeof svc.currentSelection !== "function") return undefined;
  try {
    const sel = (await Promise.resolve(svc.currentSelection())) as Record<string, unknown> | undefined;
    const provider = typeof sel?.provider === "string" ? sel.provider.trim() : "";
    const model = typeof sel?.model === "string" ? sel.model.trim() : "";
    if (provider && model) return { provider, model };
  } catch {
    // ignore
  }
  return undefined;
}

function registerApiRoutes(
  ctx: DshPluginContext,
  client: CoreClient,
  getCapturedDefaultModel: () => DshDefaultModelService | undefined,
): () => void {
  if (ctx.webServer.host !== "127.0.0.1" && ctx.webServer.host !== "localhost") {
    throw new Error("tianshu-dsh requires loopback DSH webServer");
  }

  return ctx.webServer.register({
    kind: "prefix",
    path: "/tianshu-dsh",
    handler: async (req, res) => {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (!url.pathname.startsWith(API_PREFIX)) {
        sendJson(res, 404, { error: "not found" });
        return;
      }
      if (!isAllowedOrigin(req)) {
        sendJson(res, 403, { error: "same-origin tianshu request required" });
        return;
      }

      const ac = new AbortController();
      req.once("aborted", () => ac.abort());
      const subPath = url.pathname.slice(API_PREFIX.length);
      const method = req.method ?? "GET";

      try {
        if (method === "GET" && subPath === "status") {
          const llm = getLlmService(ctx);
          const preferredRoute = await readPreferredRoute(ctx, getCapturedDefaultModel());
          const { models, defaultRoute } = await listHostModels(llm, preferredRoute);
          sendJson(res, 200, {
            coreReady: client.isRunning,
            llmAvailable: models.length > 0,
            modelRoute: defaultRoute ? `${defaultRoute.provider}/${defaultRoute.model}` : "local-deterministic-0token",
            defaultRoute,
            models,
            defaultPath: process.cwd(),
          });
          return;
        }

        if (method === "GET" && subPath === "fs/places") {
          const places = await client.call("fs.places", undefined, 10000, ac.signal);
          sendJson(res, 200, places);
          return;
        }

        if (method === "POST" && subPath === "fs/browse") {
          const body = await readJsonBody(req);
          const targetPath = typeof body.path === "string" ? body.path : "";
          const listing = await client.call("fs.browse", { path: targetPath }, 10000, ac.signal);
          sendJson(res, 200, listing);
          return;
        }

        if (method === "POST" && subPath === "workspace/open") {
          const body = await readJsonBody(req);
          const rootPath = typeof body.rootPath === "string" ? body.rootPath.trim() : "";
          if (!rootPath) {
            sendJson(res, 400, { error: "rootPath is required" });
            return;
          }
          const snap = await client.call<StarMapSnapshot>("workspace.open", { rootPath }, 60000, ac.signal);
          sendJson(res, 200, snap);
          return;
        }

        if (method === "POST" && subPath === "workspace/open-stream") {
          const body = await readJsonBody(req);
          const rootPath = typeof body.rootPath === "string" ? body.rootPath.trim() : "";
          if (!rootPath) {
            sendJson(res, 400, { error: "rootPath is required" });
            return;
          }
          res.writeHead(200, {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            connection: "keep-alive",
          });
          const writeEvent = (event: string, data: unknown) => {
            if (!res.writableEnded) {
              res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
            }
          };
          const off = client.onNotification((notifMethod, params) => {
            if (notifMethod === "workspace.progress") {
              writeEvent("progress", params);
            }
          });
          const onAbort = () => {
            if (!res.writableEnded) {
              ac.abort();
              void client.call("system.cancel", {}, 3000).catch(() => {});
            }
          };
          res.once("close", onAbort);
          try {
            const snap = await client.call<StarMapSnapshot>("workspace.open", { rootPath }, 90000, ac.signal);
            writeEvent("done", snap);
          } catch (err) {
            writeEvent("error", { error: err instanceof Error ? err.message : String(err) });
          } finally {
            res.off("close", onAbort);
            off();
            if (!res.writableEnded) res.end();
          }
          return;
        }

        if (method === "POST" && subPath === "workspace/open-cached") {
          const body = await readJsonBody(req);
          const archiveId = typeof body.archiveId === "string" ? body.archiveId.trim() : "";
          if (!archiveId) {
            sendJson(res, 400, { error: "archiveId is required" });
            return;
          }
          const snap = await client.call<StarMapSnapshot>("workspace.openCached", { archiveId }, 15000, ac.signal);
          sendJson(res, 200, snap);
          return;
        }

        if (method === "POST" && subPath === "workspace/rebuild-stream") {
          const body = await readJsonBody(req);
          const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId.trim() : "";
          if (!workspaceId) {
            sendJson(res, 400, { error: "workspaceId is required" });
            return;
          }
          res.writeHead(200, {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            connection: "keep-alive",
          });
          const writeEvent = (event: string, data: unknown) => {
            if (!res.writableEnded) {
              res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
            }
          };
          const off = client.onNotification((notifMethod, params) => {
            if (notifMethod === "workspace.progress") {
              writeEvent("progress", params);
            }
          });
          const onAbort = () => {
            if (!res.writableEnded) {
              ac.abort();
              void client.call("system.cancel", {}, 3000).catch(() => {});
            }
          };
          res.once("close", onAbort);
          try {
            const snap = await client.call<StarMapSnapshot>("workspace.rebuild", { workspaceId }, 90000, ac.signal);
            writeEvent("done", snap);
          } catch (err) {
            writeEvent("error", { error: err instanceof Error ? err.message : String(err) });
          } finally {
            res.off("close", onAbort);
            off();
            if (!res.writableEnded) res.end();
          }
          return;
        }

        if (method === "POST" && subPath === "ai-galaxy/get") {
          const body = await readJsonBody(req);
          const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId.trim() : "";
          const branchId = typeof body.branchId === "string" ? body.branchId.trim() : "";
          if (!workspaceId) {
            sendJson(res, 400, { error: "workspaceId is required" });
            return;
          }
          const result = await client.call<AIGalaxyGetResult>(
            "aiGalaxy.get",
            { workspaceId, branchId },
            15000,
            ac.signal,
          );
          sendJson(res, 200, result);
          return;
        }

        if (method === "POST" && subPath === "ai-galaxy/plan") {
          const body = await readJsonBody(req);
          const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId.trim() : "";
          const branchId = typeof body.branchId === "string" ? body.branchId.trim() : "root";
          if (!workspaceId) {
            sendJson(res, 400, { error: "workspaceId is required" });
            return;
          }
          const plan = await client.call<AIGalaxyPlan>(
            "aiGalaxy.prepare",
            { workspaceId, branchId, includeDigests: false },
            20000,
            ac.signal,
          );
          sendJson(res, 200, plan);
          return;
        }

        if (method === "POST" && subPath === "ai-galaxy/build-stream") {
          const body = await readJsonBody(req);
          const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId.trim() : "";
          const branchId = typeof body.branchId === "string" ? body.branchId.trim() : "root";
          if (!workspaceId) {
            sendJson(res, 400, { error: "workspaceId is required" });
            return;
          }

          res.writeHead(200, {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-cache, no-transform",
            connection: "keep-alive",
          });
          const writeEvent = (event: string, data: unknown) => {
            if (!res.writableEnded) {
              res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
            }
          };
          const onAbort = () => {
            if (!res.writableEnded) {
              ac.abort();
            }
          };
          res.once("close", onAbort);

          try {
            writeEvent("progress", {
              stage: "prepare",
              percent: 4,
              completedFiles: 0,
              totalFiles: 0,
              message: "正在本地提取文档正文骨架与检查语义缓存…",
            });

            const plan = await client.call<AIGalaxyPlan>(
              "aiGalaxy.prepare",
              { workspaceId, branchId, includeDigests: true },
              90000,
              ac.signal,
            );
            if (plan.tier === "red") {
              throw new Error(plan.tierMessage);
            }

            const llm = getLlmService(ctx);
            const reqProvider = typeof body.provider === "string" ? body.provider.trim() : "";
            const reqModel = typeof body.model === "string" ? body.model.trim() : "";
            const hasExplicitModel = Boolean(reqProvider && reqModel);
            const preferredRoute = hasExplicitModel
              ? { provider: reqProvider, model: reqModel }
              : await readPreferredRoute(ctx, getCapturedDefaultModel());

            const commitPayload = await runAiGalaxyPipeline({
              llm,
              plan,
              preferredRoute,
              strictRoute: hasExplicitModel,
              signal: ac.signal,
              onProgress: (prog) => writeEvent("progress", prog),
              onSaveCardsBatch: async (cards) => {
                await client.call("aiGalaxy.saveCards", { cards }, 15000);
              },
            });

            const aiSnap = await client.call<AIGalaxySnapshot>(
              "aiGalaxy.commit",
              commitPayload,
              30000,
              ac.signal,
            );
            writeEvent("done", aiSnap);
          } catch (err) {
            writeEvent("error", { error: err instanceof Error ? err.message : String(err) });
          } finally {
            res.off("close", onAbort);
            if (!res.writableEnded) res.end();
          }
          return;
        }

        if (method === "POST" && subPath === "branch/reveal") {
          const body = await readJsonBody(req);
          const workspaceId = typeof body.workspaceId === "string" ? body.workspaceId : "";
          const branchId = typeof body.branchId === "string" ? body.branchId : "root";
          const tokenBudget = typeof body.tokenBudget === "number" ? body.tokenBudget : 3000;
          if (!workspaceId) {
            sendJson(res, 400, { error: "workspaceId is required" });
            return;
          }

          const brief = await client.call<BranchBriefPayload>(
            "branch.brief",
            { workspaceId, branchId, tokenBudget },
            15000,
            ac.signal,
          );

          const llm = getLlmService(ctx);
          const reqProvider = typeof body.provider === "string" ? body.provider.trim() : "";
          const reqModel = typeof body.model === "string" ? body.model.trim() : "";
          const hasExplicitModel = Boolean(reqProvider && reqModel);
          const preferredRoute = hasExplicitModel
            ? { provider: reqProvider, model: reqModel }
            : await readPreferredRoute(ctx, getCapturedDefaultModel());
          const { proposal, modelUsed, mode } = await runHostLlmReveal({
            llm,
            brief,
            preferredRoute,
            strictRoute: hasExplicitModel,
            signal: ac.signal,
          });

          const snapshot = await client.call<StarMapSnapshot>("overlay.applyReveal", proposal, 45000, ac.signal);
          const payload: RevealResponse = {
            snapshot,
            briefTokens: brief.estimatedTokens,
            modelUsed,
            mode,
          };
          sendJson(res, 200, payload);
          return;
        }

        if (method === "POST" && subPath === "overlay/patch") {
          const body = (await readJsonBody(req)) as unknown as OverlayPatch;
          const snap = await client.call<StarMapSnapshot>("overlay.patch", body, 10000, ac.signal);
          sendJson(res, 200, snap);
          return;
        }

        if (method === "POST" && subPath === "overlay/pin-branch") {
          const body = await readJsonBody(req);
          const snap = await client.call<StarMapSnapshot>(
            "overlay.pinBranch",
            { workspaceId: body.workspaceId, branchId: body.branchId ?? "root" },
            10000,
            ac.signal,
          );
          sendJson(res, 200, snap);
          return;
        }

        if (method === "POST" && subPath === "context/export") {
          const body = await readJsonBody(req);
          const result = await client.call<ContextExportResult>(
            "context.export",
            {
              workspaceId: body.workspaceId,
              nodeIds: Array.isArray(body.nodeIds) ? body.nodeIds : [],
              mode: body.mode === "summary" ? "summary" : "files",
            },
            10000,
            ac.signal,
          );
          sendJson(res, 200, result);
          return;
        }

        sendJson(res, 404, { error: `unknown endpoint: ${method} ${subPath}` });
      } catch (err) {
        if (ac.signal.aborted) return;
        sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
      }
    },
  });
}

function registerAgentTools(ctx: DshPluginContext, client: CoreClient): () => void {
  const jsonOutput = {
    formatResult: (data: unknown) => JSON.stringify(data, null, 2),
  };

  const disposers = [
    ctx.tools.register(
      defineTool({
        name: "tianshu_inspect_directory",
        description:
          "Use to quickly understand a local directory without burning tokens: returns core files, waste/duplicate files, hard reference/evolution edges, and a token-budgeted skeleton.",
        parameters: {
          root_path: {
            type: "string",
            required: true,
            description: "Absolute path to the local directory to inspect.",
          },
          token_budget: {
            type: "number",
            description: "Strict token budget for the summary brief (default 2500).",
          },
        },
        output: jsonOutput,
        timeoutMs: 25000,
        isConcurrencySafe: () => true,
        execute: async (args: { root_path: string; token_budget?: number }, exec: { signal?: AbortSignal }) => {
          const snap = await client.call<StarMapSnapshot>(
            "workspace.open",
            { rootPath: args.root_path },
            20000,
            exec.signal,
          );
          const brief = await client.call<BranchBriefPayload>(
            "branch.brief",
            { workspaceId: snap.workspaceId, branchId: "root", tokenBudget: args.token_budget ?? 2500 },
            10000,
            exec.signal,
          );
          return {
            rootName: snap.rootName,
            stats: snap.stats,
            coreFiles: snap.nodes
              .filter((n) => snap.coreNodeIds.includes(n.id))
              .map((n) => ({ path: n.relPath, title: n.displayTitle || n.name, reason: n.roleReason })),
            wasteFiles: snap.nodes
              .filter((n) => snap.wasteNodeIds.includes(n.id))
              .slice(0, 15)
              .map((n) => ({ path: n.relPath, reason: n.roleReason })),
            brief,
          };
        },
      }),
    ),
  ];

  return () => {
    for (const d of disposers.reverse()) d();
  };
}

export function apply(ctx: DshPluginContext): void {
  let capturedDefaultModel: DshDefaultModelService | undefined;
  try {
    ctx.inject?.(["agentDefaultModel"], (subCtx) => {
      capturedDefaultModel = subCtx.agentDefaultModel as DshDefaultModelService | undefined;
      return () => {
        capturedDefaultModel = undefined;
      };
    });
  } catch {
    // Optional service; fall back cleanly to provider enumeration
  }

  ctx.effect(() => {
    const dataDir = dshHomePath("data", "tianshu_dsh");
    const executable = resolveCoreExecutable();
    const client = new CoreClient({
      subprocess: ctx.subprocess,
      executable,
      cwd: dirname(executable),
      dataDir,
    });

    let disposed = false;
    let disposeTools: (() => void) | undefined;
    const disposeApi = registerApiRoutes(ctx, client, () => capturedDefaultModel);

    const startup = Promise.all([
      mkdir(dataDir, { recursive: true }),
      ...(process.platform !== "win32" ? [chmod(executable, 0o755)] : []),
    ])
      .then(() => client.ensureStarted())
      .then(() => {
        if (!disposed) {
          disposeTools = registerAgentTools(ctx, client);
          ctx.logger?.info(`tianshu-dsh: core ready; overlay dir ${join("$DSH_HOME", "data", "tianshu_dsh")}`);
        }
      })
      .catch((err) => {
        if (!disposed) {
          ctx.logger?.error(`tianshu-dsh: core startup failed: ${String(err)}`);
        }
      });

    return () => {
      disposed = true;
      disposeTools?.();
      disposeApi();
      return startup.then(
        () => client.dispose(),
        () => client.dispose(),
      );
    };
  }, "tianshu-dsh: lifecycle");
}

export { runAiGalaxyPipeline } from "./ai-galaxy.js";
