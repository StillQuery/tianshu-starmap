import type {
  AIGalaxyGetResult,
  AIGalaxyPlan,
  AIGalaxyProgress,
  AIGalaxySnapshot,
  ContextExportResult,
  FolderListing,
  OverlayPatch,
  QuickPlaces,
  RevealResponse,
  ScanProgress,
  StarMapSnapshot,
} from "../types.js";

const HEADERS = { "x-tianshu-dsh-request": "1" };

async function callApi<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/tianshu-dsh/api/${path}`, {
    ...init,
    headers: {
      ...HEADERS,
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const rawText = await res.text();
  let data: (T & { error?: string }) | undefined;
  if (rawText.trim()) {
    try {
      data = JSON.parse(rawText) as T & { error?: string };
    } catch {
      throw new Error(`接口返回非 JSON (${res.status})`);
    }
  }
  if (!res.ok) {
    throw new Error(data?.error || `后端服务未响应 (HTTP ${res.status})`);
  }
  if (!data) {
    throw new Error(`后端返回空响应 (HTTP ${res.status})`);
  }
  return data;
}

async function consumeSseStream<TProgress, TResult>(
  url: string,
  body: Record<string, unknown>,
  onProgress: (prog: TProgress) => void,
  signal?: AbortSignal,
): Promise<TResult> {
  const res = await fetch(url, {
    method: "POST",
    headers: { ...HEADERS, "content-type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok || !res.body) {
    throw new Error(`HTTP ${res.status}`);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: TResult | null = null;
  let streamError: string | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop() ?? "";
    for (const block of blocks) {
      let ev = "message";
      const dataLines: string[] = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) ev = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
      }
      const raw = dataLines.join("\n");
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (ev === "progress") onProgress(parsed as TProgress);
      else if (ev === "done") finalResult = parsed as TResult;
      else if (ev === "error") streamError = parsed?.error || "任务执行失败";
    }
  }
  if (streamError) throw new Error(streamError);
  if (!finalResult) throw new Error("数据流意外中断");
  return finalResult;
}

export interface HostModelRoute {
  provider: string;
  model: string;
}

export interface PluginStatus {
  coreReady: boolean;
  llmAvailable: boolean;
  modelRoute: string;
  defaultRoute?: HostModelRoute;
  models?: HostModelRoute[];
  defaultPath?: string;
}

export const starMapApi = {
  status: () => callApi<PluginStatus>("status"),
  fsPlaces: () => callApi<QuickPlaces>("fs/places"),
  fsBrowse: (path: string) =>
    callApi<FolderListing>("fs/browse", {
      method: "POST",
      body: JSON.stringify({ path }),
    }),
  openWorkspace: (rootPath: string) =>
    callApi<StarMapSnapshot>("workspace/open", {
      method: "POST",
      body: JSON.stringify({ rootPath }),
    }),
  openWorkspaceStream: (
    rootPath: string,
    onProgress: (prog: ScanProgress) => void,
    signal?: AbortSignal,
  ): Promise<StarMapSnapshot> =>
    consumeSseStream<ScanProgress, StarMapSnapshot>(
      "/tianshu-dsh/api/workspace/open-stream",
      { rootPath },
      onProgress,
      signal,
    ),
  openCachedArchive: (archiveId: string) =>
    callApi<StarMapSnapshot>("workspace/open-cached", {
      method: "POST",
      body: JSON.stringify({ archiveId }),
    }),
  rebuildWorkspaceStream: (
    workspaceId: string,
    onProgress: (prog: ScanProgress) => void,
    signal?: AbortSignal,
  ): Promise<StarMapSnapshot> =>
    consumeSseStream<ScanProgress, StarMapSnapshot>(
      "/tianshu-dsh/api/workspace/rebuild-stream",
      { workspaceId },
      onProgress,
      signal,
    ),
  getAiGalaxy: (workspaceId: string, branchId = "") =>
    callApi<AIGalaxyGetResult>("ai-galaxy/get", {
      method: "POST",
      body: JSON.stringify({ workspaceId, branchId }),
    }),
  planAiGalaxy: (workspaceId: string, branchId: string) =>
    callApi<AIGalaxyPlan>("ai-galaxy/plan", {
      method: "POST",
      body: JSON.stringify({ workspaceId, branchId }),
    }),
  buildAiGalaxyStream: (
    workspaceId: string,
    branchId: string,
    onProgress: (prog: AIGalaxyProgress) => void,
    route?: { provider?: string; model?: string },
    signal?: AbortSignal,
  ): Promise<AIGalaxySnapshot> =>
    consumeSseStream<AIGalaxyProgress, AIGalaxySnapshot>(
      "/tianshu-dsh/api/ai-galaxy/build-stream",
      {
        workspaceId,
        branchId,
        ...(route?.provider && route?.model ? { provider: route.provider, model: route.model } : {}),
      },
      onProgress,
      signal,
    ),
  revealBranch: (
    workspaceId: string,
    branchId: string,
    tokenBudget = 3000,
    route?: { provider?: string; model?: string },
  ) =>
    callApi<RevealResponse>("branch/reveal", {
      method: "POST",
      body: JSON.stringify({
        workspaceId,
        branchId,
        tokenBudget,
        ...(route?.provider && route?.model ? { provider: route.provider, model: route.model } : {}),
      }),
    }),
  patchOverlay: (patch: OverlayPatch) =>
    callApi<StarMapSnapshot>("overlay/patch", {
      method: "POST",
      body: JSON.stringify(patch),
    }),
  pinBranch: (workspaceId: string, branchId: string) =>
    callApi<StarMapSnapshot>("overlay/pin-branch", {
      method: "POST",
      body: JSON.stringify({ workspaceId, branchId }),
    }),
  exportContext: (workspaceId: string, nodeIds: string[], mode: "files" | "summary") =>
    callApi<ContextExportResult>("context/export", {
      method: "POST",
      body: JSON.stringify({ workspaceId, nodeIds, mode }),
    }),
};
