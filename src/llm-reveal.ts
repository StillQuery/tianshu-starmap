import type { BranchBriefPayload, EdgeKind, RevealProposal, StarRole } from "./types.js";

export interface DshLlmModelInfo {
  id?: string;
  model?: string;
  provider?: string;
}

export interface DshLlmService {
  stream(options: {
    provider: string;
    model: string;
    system?: string;
    messages: Array<{ role: "user" | "assistant" | "system"; content: Array<{ type: "text"; text: string }> }>;
    temperature?: number;
    maxTokens?: number;
    reasoningEffort?: "off" | "low" | "medium" | "high";
    signal?: AbortSignal;
    purpose?: string;
  }):
    | AsyncIterable<Record<string, unknown>>
    | Promise<AsyncIterable<Record<string, unknown>>>;
  listModels?(provider?: string): Promise<DshLlmModelInfo[]> | DshLlmModelInfo[];
  listProviders?(): string[];
  providers?: Map<string, unknown> | Record<string, unknown>;
}

export interface ResolvedModelRoute {
  provider: string;
  model: string;
}

const SYSTEM_PROMPT = `你是“本地文件星图驾驶舱”的语义显影引擎。
你收到的是经过 Go 本地硬分析压缩后的目录简报（已包含本地重复、演进链、硬引用与引力初分）。
请保持思考极简（快速归类，不要逐条冗长推理），直接输出单个合法 JSON 对象（禁止输出 JSON 以外的解释文字）：
1. 装了什么：概括本目录角色(branchRole)与简短摘要(branchSummary)。
2. 虚拟主题分组(virtualGroups)：若当前分支下非废稿文件 >=4 个，聚成 2~5 个清晰业务主题星团，每个成员 ID 必须来自输入 items。
3. 重点节点整理(nodeUpdates)：只需输出核心文件、废稿、以及文件名晦涩需要中文短标题的关键文件（最多 25 条，优先覆盖核心/废稿/核心文档），每条写简洁的 displayTitle(<=16字)、roleLabel(<=6字)、summary(<=16字)、starRole(core|normal|waste)、roleReason(<=18字)。不确定废稿时标为 normal，严禁把核心误标为 waste。
4. 语义关系(edges)：仅补充本地硬引用未覆盖的高置信度逻辑关系（最多 12 条，kind 限 input_for | companion | evolution），宁缺毋滥。

严格 JSON Schema：
{
  "branchRole": "核心项目区",
  "branchSummary": "<=24字说明这个分支装了什么",
  "virtualGroups": [
    { "id": "vg_1", "title": "主题名称", "roleLabel": "核心交付", "summary": "<=18字", "memberIds": ["f_xxx"] }
  ],
  "nodeUpdates": [
    {
      "id": "f_xxx",
      "displayTitle": "人话短标题",
      "roleLabel": "核心交付",
      "summary": "<=16字干嘛用的",
      "starRole": "core|normal|waste",
      "roleReason": "<=18字理由"
    }
  ],
  "edges": [
    {
      "sourceId": "f_aaa",
      "targetId": "f_bbb",
      "kind": "input_for|companion|evolution",
      "label": "支撑",
      "reason": "<=18字理由",
      "confidence": 0.85
    }
  ]
}`;

async function collectAllHostModels(
  llm: DshLlmService | undefined,
): Promise<{ candidates: ResolvedModelRoute[]; configuredProviders: Set<string> }> {
  const candidates: ResolvedModelRoute[] = [];
  const configuredProviders = new Set<string>();
  if (!llm) return { candidates, configuredProviders };

  const pushModel = (provider: unknown, rawModel: unknown) => {
    const pStr = typeof provider === "string" ? provider.trim() : "";
    if (!pStr) return;
    if (typeof rawModel === "string" && rawModel.trim()) {
      candidates.push({ provider: pStr, model: rawModel.trim() });
    } else if (rawModel && typeof rawModel === "object") {
      const m = rawModel as Record<string, unknown>;
      const mId =
        (typeof m.id === "string" && m.id) ||
        (typeof m.model === "string" && m.model) ||
        (typeof m.name === "string" && m.name) ||
        "";
      const mProv = (typeof m.provider === "string" && m.provider) || pStr;
      if (mId && mProv) candidates.push({ provider: mProv, model: mId });
    }
  };

  try {
    const anyLlm = llm as unknown as Record<string, unknown>;
    const providerNames: string[] = [];

    if (typeof llm.listProviders === "function") {
      const rawProviders = await Promise.resolve(llm.listProviders() as unknown);
      if (Array.isArray(rawProviders)) {
        for (const p of rawProviders) {
          if (typeof p === "string" && p.trim()) {
            providerNames.push(p.trim());
          } else if (p && typeof p === "object") {
            const po = p as Record<string, unknown>;
            const pId =
              (typeof po.id === "string" && po.id) ||
              (typeof po.provider === "string" && po.provider) ||
              (typeof po.name === "string" && po.name) ||
              "";
            if (pId) {
              providerNames.push(pId);
              if (po.configured === true || po.authenticated === true || po.available === true || po.hasCredential === true) {
                configuredProviders.add(pId);
              }
              if (Array.isArray(po.models)) {
                for (const m of po.models) pushModel(pId, m);
              }
            }
          }
        }
      }
    }

    if (providerNames.length === 0) {
      if (llm.providers instanceof Map) {
        for (const k of llm.providers.keys()) providerNames.push(String(k));
      } else if (llm.providers && typeof llm.providers === "object") {
        providerNames.push(...Object.keys(llm.providers));
      }
    }

    const extractModelsList = (res: unknown): unknown[] => {
      if (Array.isArray(res)) return res;
      if (res && typeof res === "object") {
        const obj = res as Record<string, unknown>;
        if (Array.isArray(obj.models)) return obj.models;
        if (Array.isArray(obj.items)) return obj.items;
        if (Array.isArray(obj.data)) return obj.data;
      }
      return [];
    };

    if (typeof llm.listModels === "function") {
      if (providerNames.length === 0) {
        const raw = await Promise.resolve(llm.listModels() as unknown);
        for (const m of extractModelsList(raw)) {
          if (m && typeof m === "object") {
            const mo = m as Record<string, unknown>;
            pushModel(mo.provider, mo);
          }
        }
      } else {
        for (const provider of providerNames) {
          try {
            const raw = await Promise.resolve(llm.listModels(provider) as unknown);
            for (const m of extractModelsList(raw)) pushModel(provider, m);
          } catch {
            // Try next provider
          }
        }
      }
    }

    if (candidates.length === 0 && typeof anyLlm.discoverModels === "function") {
      for (const provider of providerNames) {
        try {
          const raw = await Promise.resolve((anyLlm.discoverModels as (p: string) => unknown)(provider));
          for (const m of extractModelsList(raw)) pushModel(provider, m);
        } catch {
          // ignore
        }
      }
    }

    if (candidates.length === 0 && providerNames.length > 0) {
      const ds = providerNames.find((p) => /deepseek/i.test(p));
      if (ds) candidates.push({ provider: ds, model: "deepseek-chat" });
    }
  } catch {
    // Fall through cleanly
  }

  return { candidates, configuredProviders };
}

export async function listHostModels(
  llm: DshLlmService | undefined,
  preferred?: { provider?: string; model?: string },
): Promise<{ models: ResolvedModelRoute[]; defaultRoute?: ResolvedModelRoute }> {
  const { candidates, configuredProviders } = await collectAllHostModels(llm);
  const defaultRoute =
    preferred?.provider && preferred?.model
      ? { provider: preferred.provider, model: preferred.model }
      : undefined;

  const ordered: ResolvedModelRoute[] = [];
  const seen = new Set<string>();
  const add = (r: ResolvedModelRoute) => {
    const key = `${r.provider}::${r.model}`;
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(r);
    }
  };

  if (defaultRoute) add(defaultRoute);

  const sorted = [...candidates].sort((a, b) => {
    const ac = configuredProviders.has(a.provider) ? 0 : 1;
    const bc = configuredProviders.has(b.provider) ? 0 : 1;
    if (ac !== bc) return ac - bc;
    const ao = a.provider === "deepseek-official" ? 1 : 0;
    const bo = b.provider === "deepseek-official" ? 1 : 0;
    if (ao !== bo) return ao - bo;
    return a.provider.localeCompare(b.provider) || a.model.localeCompare(b.model);
  });

  for (const c of sorted) add(c);
  return { models: ordered, defaultRoute: defaultRoute ?? ordered[0] };
}

export async function resolveHostModelRoutes(
  llm: DshLlmService | undefined,
  preferred?: { provider?: string; model?: string },
): Promise<ResolvedModelRoute[]> {
  if (!llm) return [];
  const { candidates, configuredProviders } = await collectAllHostModels(llm);

  const prioritized: ResolvedModelRoute[] = [];
  if (preferred?.provider && preferred?.model) {
    prioritized.push({ provider: preferred.provider, model: preferred.model });
  }

  // Group candidates by provider and pick the best model per provider so failover tests every configured provider
  const byProvider = new Map<string, ResolvedModelRoute[]>();
  for (const c of candidates) {
    const arr = byProvider.get(c.provider) ?? [];
    arr.push(c);
    byProvider.set(c.provider, arr);
  }

  const pickBest = (list: ResolvedModelRoute[]): ResolvedModelRoute => {
    const nonReasoningChat = list.find((c) => /chat/i.test(c.model) && !/reasoner|r1/i.test(c.model));
    const fast = list.find((c) => /flash|mini|fast|lite/i.test(c.model));
    return nonReasoningChat ?? fast ?? list[0];
  };

  const providerOrder = [...byProvider.keys()].sort((a, b) => {
    const ac = configuredProviders.has(a) ? 0 : 1;
    const bc = configuredProviders.has(b) ? 0 : 1;
    if (ac !== bc) return ac - bc;
    const ao = a === "deepseek-official" ? 1 : 0;
    const bo = b === "deepseek-official" ? 1 : 0;
    return ao - bo;
  });

  const seen = new Set<string>(prioritized.map((r) => `${r.provider}/${r.model}`));
  for (const p of providerOrder) {
    const best = pickBest(byProvider.get(p)!);
    const key = `${best.provider}/${best.model}`;
    if (!seen.has(key)) {
      seen.add(key);
      prioritized.push(best);
    }
  }

  return prioritized;
}

export async function resolveHostModel(
  llm: DshLlmService | undefined,
  preferred?: { provider?: string; model?: string },
): Promise<ResolvedModelRoute | undefined> {
  const routes = await resolveHostModelRoutes(llm, preferred);
  return routes[0];
}

interface StreamAttemptResult {
  text: string;
  streamErr: string;
  finishReason: string;
  reasoningChars: number;
  chunkCount: number;
  seenTypes: string[];
  firstChunkKeys: string;
}

async function invokeSingleRoute(
  llm: DshLlmService,
  route: ResolvedModelRoute,
  systemPrompt: string,
  userPrompt: string,
  useReasoningOff: boolean,
  signal?: AbortSignal,
): Promise<StreamAttemptResult> {
  let rawText = "";
  let blockEndText = "";
  let reasoningChars = 0;
  let chunkCount = 0;
  let finishReason = "";
  const seenTypes = new Set<string>();
  let firstChunkKeys = "";
  let streamErr = "";

  const strField = (v: unknown): string => (typeof v === "string" ? v : "");
  const formatFailure = (f: unknown): string => {
    if (!f) return "";
    if (typeof f === "string") return f;
    if (typeof f === "object") {
      const fo = f as Record<string, unknown>;
      const code = strField(fo.code) || strField(fo.kind);
      const msg = strField(fo.message) || strField(fo.detail);
      return [code, msg].filter(Boolean).join(": ") || JSON.stringify(f);
    }
    return String(f);
  };

  try {
    const reqOptions: Parameters<DshLlmService["stream"]>[0] = {
      provider: route.provider,
      model: route.model,
      system: systemPrompt,
      messages: [{ role: "user", content: [{ type: "text", text: userPrompt }] }],
      temperature: 0.2,
      maxTokens: 16384,
      signal,
      purpose: "starmap_reveal",
    };
    if (useReasoningOff) {
      reqOptions.reasoningEffort = "off";
    }

    const stream = await Promise.resolve(llm.stream(reqOptions));

    for await (const rawChunk of stream) {
      chunkCount++;
      if (!rawChunk || typeof rawChunk !== "object") continue;
      const chunk = rawChunk as Record<string, unknown>;
      const cType = strField(chunk.type);
      if (cType) seenTypes.add(cType);
      if (!firstChunkKeys) firstChunkKeys = Object.keys(chunk).slice(0, 8).join(",");

      if (cType === "text-delta" || cType === "text_delta" || cType === "text" || (!cType && typeof chunk.text === "string")) {
        rawText += strField(chunk.text) || strField(chunk.delta) || strField(chunk.content);
      } else if (cType === "reasoning-delta" || cType === "reasoning_delta" || cType === "reasoning") {
        const rt = strField(chunk.text) || strField(chunk.delta) || strField(chunk.reasoning);
        reasoningChars += rt.length;
      } else if (cType === "block-end" || cType === "block_end") {
        const block = chunk.block as Record<string, unknown> | undefined;
        if (block && block.type === "text" && typeof block.text === "string") {
          blockEndText += block.text;
        }
      } else if (cType === "finish" || cType === "done") {
        const reasonObj = chunk.reason && typeof chunk.reason === "object" ? (chunk.reason as Record<string, unknown>) : undefined;
        finishReason =
          strField(chunk.reason) ||
          strField(reasonObj?.kind) ||
          strField(chunk.finishReason) ||
          finishReason;
        const failure = reasonObj?.failure ?? reasonObj?.error ?? chunk.failure ?? chunk.error;
        if (failure) {
          streamErr = formatFailure(failure);
        } else if (reasonObj?.kind === "error") {
          streamErr = JSON.stringify(reasonObj);
        }
      } else if (cType === "error" || chunk.failure || chunk.error) {
        streamErr = formatFailure(chunk.failure ?? chunk.error ?? chunk.message);
      } else if (typeof chunk.delta === "object" && chunk.delta) {
        const d = chunk.delta as Record<string, unknown>;
        if (typeof d.text === "string") rawText += d.text;
        else if (typeof d.content === "string") rawText += d.content;
      } else if (typeof chunk.content === "string") {
        rawText += chunk.content;
      }
    }
  } catch (err) {
    streamErr = err instanceof Error ? err.message : String(err);
  }

  return {
    text: rawText.trim() ? rawText : blockEndText,
    streamErr,
    finishReason,
    reasoningChars,
    chunkCount,
    seenTypes: [...seenTypes],
    firstChunkKeys,
  };
}

export async function callHostLlmJson(options: {
  llm?: DshLlmService;
  systemPrompt: string;
  userPrompt: string;
  preferredRoute?: { provider?: string; model?: string };
  strictRoute?: boolean;
  signal?: AbortSignal;
}): Promise<{ parsed?: Record<string, unknown>; modelUsed: string; error?: string }> {
  const routes =
    options.strictRoute && options.preferredRoute?.provider && options.preferredRoute?.model
      ? [{ provider: options.preferredRoute.provider, model: options.preferredRoute.model }]
      : await resolveHostModelRoutes(options.llm, options.preferredRoute);

  if (!options.llm || routes.length === 0) {
    return {
      modelUsed: "",
      error: !options.llm ? "未获取到宿主 ctx.llm 服务" : "未发现可用的宿主模型，请先在右上角选择模型",
    };
  }

  const failures: string[] = [];
  for (const route of routes.slice(0, 6)) {
    if (options.signal?.aborted) {
      return { modelUsed: "", error: "已取消" };
    }
    let res = await invokeSingleRoute(
      options.llm,
      route,
      options.systemPrompt,
      options.userPrompt,
      true,
      options.signal,
    );

    if (!res.text && /reasoning|invalid|bad.?request|unsupported/i.test(res.streamErr)) {
      res = await invokeSingleRoute(
        options.llm,
        route,
        options.systemPrompt,
        options.userPrompt,
        false,
        options.signal,
      );
    }

    const parsed = extractJsonObject(res.text);
    if (parsed) {
      return { parsed, modelUsed: `${route.provider}/${route.model}` };
    }

    const diagParts = [
      `chunks=${res.chunkCount}`,
      res.seenTypes.length > 0 ? `types=${res.seenTypes.slice(0, 5).join("/")}` : "",
      res.reasoningChars > 0 ? `reasoning=${res.reasoningChars}字` : "",
      res.finishReason ? `finish=${res.finishReason}` : "",
      !res.seenTypes.length && res.firstChunkKeys ? `keys=${res.firstChunkKeys}` : "",
    ]
      .filter(Boolean)
      .join(", ");

    const errDesc = res.streamErr
      ? `${route.provider}/${route.model} => ${res.streamErr.slice(0, 120)}`
      : `${route.provider}/${route.model} => 非JSON(${res.text.length}字; ${diagParts})`;
    failures.push(errDesc);

    if (res.text.length > 20 && !res.streamErr) {
      break;
    }
  }

  return {
    modelUsed: "",
    error: failures.slice(0, 3).join(" | "),
  };
}

export async function runHostLlmReveal(options: {
  llm?: DshLlmService;
  brief: BranchBriefPayload;
  preferredRoute?: { provider?: string; model?: string };
  strictRoute?: boolean;
  signal?: AbortSignal;
}): Promise<{ proposal: RevealProposal; modelUsed: string; mode: "dsh_llm" | "local_fallback" }> {
  const userPrompt = JSON.stringify({
    branchName: options.brief.branchName,
    branchRelPath: options.brief.branchRelPath,
    existingPinned: options.brief.existingPinned ?? [],
    items: options.brief.items,
  });

  const call = await callHostLlmJson({
    llm: options.llm,
    systemPrompt: SYSTEM_PROMPT,
    userPrompt,
    preferredRoute: options.preferredRoute,
    strictRoute: options.strictRoute,
    signal: options.signal,
  });

  if (!call.parsed) {
    return {
      proposal: buildDeterministicFallbackProposal(options.brief),
      modelUsed: call.error || "未知模型错误",
      mode: "local_fallback",
    };
  }

  const validIds = new Set(options.brief.items.map((i) => i.id));
  const proposal = sanitizeProposal(call.parsed, options.brief, validIds, call.modelUsed);
  return {
    proposal,
    modelUsed: call.modelUsed,
    mode: "dsh_llm",
  };
}

function extractJsonObject(text: string): Record<string, unknown> | undefined {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed.replace(/^```(?:json)?\s*/i, "");
  const start = candidate.indexOf("{");
  if (start < 0) return undefined;

  const end = candidate.lastIndexOf("}");
  if (end > start) {
    try {
      return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
    } catch {
      // Fall through to truncated-JSON repair
    }
  }
  return repairTruncatedJson(candidate.slice(start));
}

function repairTruncatedJson(slice: string): Record<string, unknown> | undefined {
  // Scan string-aware brackets and remember safe truncation points (after complete } or ])
  let inStr = false;
  let escape = false;
  const stack: string[] = [];
  const safeCuts: Array<{ idx: number; openStack: string[] }> = [];

  for (let i = 0; i < slice.length; i++) {
    const ch = slice[i];
    if (inStr) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === "{" || ch === "[") {
      stack.push(ch);
    } else if (ch === "}" || ch === "]") {
      const expected = ch === "}" ? "{" : "[";
      if (stack.length > 0 && stack[stack.length - 1] === expected) {
        stack.pop();
        safeCuts.push({ idx: i, openStack: [...stack] });
      }
    }
  }

  for (let c = safeCuts.length - 1; c >= 0; c--) {
    const { idx, openStack } = safeCuts[c];
    let prefix = slice.slice(0, idx + 1).replace(/,\s*$/, "");
    let closing = "";
    for (let s = openStack.length - 1; s >= 0; s--) {
      closing += openStack[s] === "{" ? "}" : "]";
    }
    try {
      const parsed = JSON.parse(prefix + closing) as unknown;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try earlier safe boundary
    }
  }
  return undefined;
}

function sanitizeProposal(
  raw: Record<string, unknown>,
  brief: BranchBriefPayload,
  validIds: Set<string>,
  modelUsed: string,
): RevealProposal {
  const str = (v: unknown, max = 80) => (typeof v === "string" ? v.trim().slice(0, max) : undefined);
  const roleSet = new Set<StarRole>(["core", "normal", "waste"]);
  const edgeSet = new Set<EdgeKind>(["evolution", "reference", "input_for", "companion", "similar"]);

  const virtualGroups: RevealProposal["virtualGroups"] = [];
  if (Array.isArray(raw.virtualGroups)) {
    for (let i = 0; i < raw.virtualGroups.length && virtualGroups.length < 6; i++) {
      const g = raw.virtualGroups[i] as Record<string, unknown>;
      const title = str(g?.title, 32);
      const members = Array.isArray(g?.memberIds)
        ? g.memberIds.filter((id): id is string => typeof id === "string" && validIds.has(id))
        : [];
      if (title && members.length > 0) {
        virtualGroups.push({
          id: `vg_${brief.branchId}_${i + 1}`,
          title,
          roleLabel: str(g?.roleLabel, 16),
          summary: str(g?.summary, 60),
          memberIds: members,
        });
      }
    }
  }

  const nodeUpdates: RevealProposal["nodeUpdates"] = [];
  if (Array.isArray(raw.nodeUpdates)) {
    for (const item of raw.nodeUpdates) {
      const u = item as Record<string, unknown>;
      if (typeof u?.id !== "string" || !validIds.has(u.id)) continue;
      const sr = typeof u.starRole === "string" && roleSet.has(u.starRole as StarRole) ? (u.starRole as StarRole) : undefined;
      nodeUpdates.push({
        id: u.id,
        displayTitle: str(u.displayTitle, 40),
        roleLabel: str(u.roleLabel, 16),
        summary: str(u.summary, 80),
        evidence: str(u.evidence, 140),
        starRole: sr,
        roleReason: str(u.roleReason, 80),
      });
    }
  }

  const edges: RevealProposal["edges"] = [];
  if (Array.isArray(raw.edges)) {
    for (const item of raw.edges) {
      const e = item as Record<string, unknown>;
      if (typeof e?.sourceId !== "string" || typeof e?.targetId !== "string") continue;
      if (!validIds.has(e.sourceId) || !validIds.has(e.targetId) || e.sourceId === e.targetId) continue;
      const kind = typeof e.kind === "string" && edgeSet.has(e.kind as EdgeKind) ? (e.kind as EdgeKind) : "input_for";
      edges.push({
        sourceId: e.sourceId,
        targetId: e.targetId,
        kind,
        label: str(e.label, 12) || "支撑",
        reason: str(e.reason, 80) || "AI 语义梳理上下游关系",
        confidence: typeof e.confidence === "number" ? Math.min(1, Math.max(0.4, e.confidence)) : 0.78,
      });
    }
  }

  return {
    workspaceId: brief.workspaceId,
    branchId: brief.branchId,
    branchRole: str(raw.branchRole, 18),
    branchSummary: str(raw.branchSummary, 80),
    virtualGroups,
    nodeUpdates,
    edges,
    modelUsed,
  };
}

// 0-Token local fallback when no DSH LLM provider is active (still demonstrates virtual clustering & roles)
export function buildDeterministicFallbackProposal(brief: BranchBriefPayload): RevealProposal {
  const groups = new Map<string, { title: string; role: string; ids: string[] }>();
  const updates: NonNullable<RevealProposal["nodeUpdates"]> = [];

  for (const item of brief.items) {
    if (item.kind !== "file") continue;
    let roleLabel = "普通记录";
    let groupKey = "docs";
    let groupTitle = "文档与记录星团";

    if (item.localHint === "core") {
      roleLabel = "核心交付";
      groupKey = "core";
      groupTitle = "核心主线交付";
    } else if (item.localHint === "waste") {
      roleLabel = "待清理废稿";
      groupKey = "";
    } else if ([".go", ".ts", ".tsx", ".js", ".py", ".rs"].includes(item.ext ?? "")) {
      roleLabel = "源码模块";
      groupKey = "code";
      groupTitle = "源码与工程模块";
    } else if ([".pdf", ".pptx", ".docx"].includes(item.ext ?? "")) {
      roleLabel = "参考资料";
      groupKey = "ref";
      groupTitle = "文档与参考资料";
    } else if ([".json", ".yaml", ".yml", ".toml"].includes(item.ext ?? "")) {
      roleLabel = "配置清单";
      groupKey = "cfg";
      groupTitle = "配置与元数据";
    }

    if (item.clusterHint && groupKey !== "core" && groupKey !== "") {
      groupKey = `cluster_${item.clusterHint}`;
      groupTitle = `主题星团 ${item.clusterHint}`;
    }

    if (groupKey) {
      const existing = groups.get(groupKey) ?? { title: groupTitle, role: roleLabel, ids: [] };
      existing.ids.push(item.id);
      groups.set(groupKey, existing);
    }

    const firstOutline = item.outlines?.[0];
    const cleanStem = item.name.replace(/\.[^.]+$/, "");
    updates.push({
      id: item.id,
      displayTitle: firstOutline ? firstOutline.slice(0, 28) : cleanStem,
      roleLabel,
      summary: item.excerpt ? item.excerpt.slice(0, 36) : `${roleLabel}（${item.sizeKb} KB）`,
      evidence: firstOutline ? `文档首级标题：${firstOutline}` : item.hintReason || "基于本地硬分析规则提取",
      starRole: item.localHint,
      roleReason: item.hintReason,
    });
  }

  const virtualGroups: NonNullable<RevealProposal["virtualGroups"]> = [];
  let seq = 0;
  for (const [, g] of groups) {
    if (g.ids.length >= 2) {
      seq++;
      virtualGroups.push({
        id: `vg_${brief.branchId}_${seq}`,
        title: g.title,
        roleLabel: g.role,
        summary: `本地硬特征聚拢 ${g.ids.length} 个相关文件`,
        memberIds: g.ids,
      });
    }
  }

  return {
    workspaceId: brief.workspaceId,
    branchId: brief.branchId,
    branchRole: "本地初洗星域",
    branchSummary: `已基于本地硬分析整理 ${brief.includedCount} 个节点（零 Token 离线模式）`,
    virtualGroups,
    nodeUpdates: updates,
    modelUsed: "local-deterministic-0token",
  };
}
