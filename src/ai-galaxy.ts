import { callHostLlmJson, type DshLlmService } from "./llm-reveal.js";
import type {
  AIFileCard,
  AIGalaxyFileStub,
  AIGalaxyPlan,
  AIGalaxyProgress,
  EdgeKind,
  StarRole,
} from "./types.js";

const MAP_BATCH_SIZE = 6;
const ASSIGN_BATCH_SIZE = 18;

// Stage 1: Orthogonal Faceted Representation (100% domain-agnostic)
const STAGE1_MAP_PROMPT = `你是知识空间文档精读引擎（阶段 1：多维语义卡片提取）。
你将收到一批（最多 6 个）文件的真实正文骨架、相对路径与大纲。请保持思考极简，直接输出严格 JSON（禁止输出 JSON 以外的解释）：
为每个输入文件提取彼此正交的 5 个语义维度：
1. displayTitle: 简洁人话标题（<=16字），反映核心内容且保留最具辨识度的主题词。
2. subjectDomain: 核心主题域/所属对象域（<=14字）。回答“这份文件属于什么学科、领域、专题或对象”，**必须综合正文内容、文件名与原目录路径线索提炼为名词性主题**，禁止只写泛泛动作词（如“学习记录”“操作步骤”“资料整理”）。
3. artifactType: 文档形态（<=6字），如：方案设计、知识笔记、操作手册、数据分析、会议纪要、参考资料、规范文档、源码实现、过程草稿。
4. summary: 一句话讲清核心内容与主要结论（<=32字）。
5. entities: 2~5 个最具区分度的专有概念、核心对象、关键实体或专有名词（用于后续跨文档关系召回）。
6. maturity: 文档成熟度，限 "final"（成品/主线）| "wip"（进行中）| "reference"（参考/输入）| "draft_or_old"（明显过时旧版/临时草稿/废稿）。

严格 JSON Schema：
{
  "cards": [
    {
      "id": "输入中的文件id",
      "displayTitle": "人话标题",
      "subjectDomain": "核心主题域",
      "artifactType": "文档形态",
      "summary": "<=32字讲清内容与结论",
      "entities": ["实体1", "实体2", "实体3"],
      "maturity": "final"
    }
  ]
}`;

// Stage 2A: Taxonomy Induction ONLY (Zero file ID copying; explicit inclusion/exclusion boundaries)
const STAGE2A_INDUCTION_PROMPT = `你是知识空间体系归纳引擎（阶段 2A：主题星系体系建模）。
你收到的是整个知识库的主题域分布统计（domainDistribution）与全量文件精简摘要。
本步骤**不需要搬运任何文件 ID**，你的唯一任务是归纳出一套**互斥、边界清晰、粒度均衡**的主题星系定义表：
核心原则：
1. **自然数量，禁止凑数或强压大桶**：根据知识库实际包含的独立主题数量自然建组（通常 2~16 个星系），不要为了减少星系数量而把明显不同的独立主题硬揉进一个宽泛或偏科命名的桶里。
2. **显式边界定义**：每个星系必须同时给出清晰的 inclusionCriteria（什么主题/内容应该归入）与 exclusionCriteria（哪些容易混淆的相邻主题**绝不能**塞入此星系）。
3. **证据融合**：以内容主题为核心，同时把原目录结构（origFolders）视为有价值的弱先验信号——当原目录本身已清晰区隔独立领域时应尊重其领域边界；当同一主题散落在多个目录时允许跨目录抽象为统一星系。
4. 星系标题 <=14 字，直白具体，禁止“综合组”“杂项1”这类空泛命名。

思考保持简短，直接输出严格 JSON：
{
  "overviewSummary": "<=40字总览本知识库的核心主题与结构脉络",
  "galaxies": [
    {
      "id": "gal_1",
      "title": "主题星系名称",
      "roleLabel": "核心主线|知识体系|专项实践|输入资料|历史归档",
      "summary": "<=28字概括本星系定位",
      "inclusionCriteria": "<=36字明确入选条件",
      "exclusionCriteria": "<=36字明确排除边界"
    }
  ]
}`;

// Stage 2B: Criteria-Based Batched Assignment (Allows proposing NEW galaxy instead of force-fitting!)
const STAGE2B_ASSIGN_PROMPT = `你是知识空间归类执行引擎（阶段 2B：按边界定义逐项归类）。
你会收到一份带明确“入选条件(inclusionCriteria)”与“排除边界(exclusionCriteria)”的星系定义表，以及一小批（<=18个）待归类文件。
请严格对照每个星系的入选条件和排除边界，为批内每个文件确定归属：
1. 必须同时核对文件的 subjectDomain、summary、entities 与 origFolder/name。
2. 若文件清晰符合某个星系的 inclusionCriteria 且不触犯 exclusionCriteria，输出对应的 galaxyId。
3. **严禁硬塞**：如果某个文件明显不符合任何现有星系的入选条件（或触犯了排除边界），请将 galaxyId 设为 "NEW"，并在 proposedNewGalaxy 中给出它应归属的新星系标题与简介。

思考保持简短，直接输出严格 JSON：
{
  "assignments": [
    {
      "id": "f_xxx",
      "galaxyId": "gal_1"
    },
    {
      "id": "f_yyy",
      "galaxyId": "NEW",
      "proposedNewGalaxy": {
        "title": "新星系名称(<=14字)",
        "roleLabel": "知识体系",
        "summary": "<=28字说明",
        "inclusionCriteria": "<=32字入选条件",
        "exclusionCriteria": "<=32字排除边界"
      }
    }
  ]
}`;

// Stage 2C: Cluster Purity Audit / Verify Gate (Assign -> Verify closed loop)
const STAGE2C_VERIFY_PROMPT = `你是知识空间聚类纯度审计员（阶段 2C：Assign-and-Verify 质检门）。
你将审视已经完成初步归类的全部星系及其成员清单（包含每个成员的 subjectDomain、displayTitle、origFolder、entities）。
请严格检查以下 3 类结构问题，并只输出**需要修正的操作**（如果整体已很纯净，返回空数组即可）：
1. **异物检出（moves / newGalaxies）**：检查每个星系下是否存在与星系标题或入选边界明显冲突的“异物文件”。若应移到别的已有星系，写入 moves；若多个异物或某个过宽星系内部存在独立子主题，应拆出为独立星系写入 newGalaxies。
2. **命名纠偏（renames）**：如果某个星系的成员总体合理，但标题覆盖不全或明显偏科（以偏概全），在 renames 里修正为准确覆盖全体成员的标题。
3. **碎桶合并（merges）**：仅当两个星系主题高度重叠、没有区分必要时，在 merges 里合并。

思考保持简短，直接输出严格 JSON：
{
  "moves": [
    { "fileId": "f_xxx", "toGalaxyId": "gal_2" }
  ],
  "newGalaxies": [
    {
      "id": "gal_new_1",
      "title": "拆出的独立星系名(<=14字)",
      "roleLabel": "知识体系",
      "summary": "<=28字概括",
      "memberIds": ["f_aaa", "f_bbb"]
    }
  ],
  "merges": [
    { "fromGalaxyId": "gal_7", "intoGalaxyId": "gal_2", "newTitle": "可选合并后标题", "newSummary": "可选合并后简介" }
  ],
  "renames": [
    { "galaxyId": "gal_1", "title": "更准确的标题", "summary": "更准确的简介" }
  ]
}`;

// Stage 3: Entity-Guided Relation Extraction + Core/Waste Finalization
const STAGE3_RELATIONS_PROMPT = `你是知识空间关系绘制引擎（阶段 3：单星系精绘联系网、核心恒星与废稿）。
你将收到一个主题星系内的全部文件卡片，以及本地基于“共享核心实体 / 硬引用”精准召回的跨星系关联候选文件（crossGalaxyCandidates）。
请保持思考简短，直接输出严格 JSON：
1. nodeUpdates：挑出本星系真正最重要的 **1~3 个主线核心成品**（starRole="core"）和明显的 **过时旧版/被取代废稿**（starRole="waste"），并写清 <=22 字基于真实内容的 roleReason；普通文件无需全部列出。
2. edges：绘制本星系内以及与 crossGalaxyCandidates 之间的**高置信度真实逻辑联系**（最多 18 条，宁缺毋滥，严禁无依据硬连）：
   - evolution: 旧版/草稿 -> 新版/终版（演进替代）
   - input_for: 前置概念/调研/数据 -> 方案/总结/成品（支撑推导）
   - companion: 配套互补（正文与配套图/表/代码/附件）
   - reference: 显式引用或依赖
   每条边必须提供简短中文 label（<=6字）和基于共同实体或内容逻辑的 <=26 字 reason。

严格 JSON Schema：
{
  "nodeUpdates": [
    { "id": "f_xxx", "starRole": "core", "roleReason": "<=22字基于内容的理由" }
  ],
  "edges": [
    {
      "sourceId": "f_aaa",
      "targetId": "f_bbb",
      "kind": "evolution|input_for|companion|reference",
      "label": "支撑",
      "reason": "<=26字基于真实内容与实体的依据",
      "confidence": 0.88
    }
  ]
}`;

export interface AIGalaxyCommitPayload {
  workspaceId: string;
  branchId: string;
  modelUsed: string;
  overviewSummary: string;
  analyzedFiles: number;
  cachedFiles: number;
  binaryFiles: number;
  galaxies: Array<{
    id: string;
    title: string;
    roleLabel?: string;
    summary?: string;
    memberIds: string[];
  }>;
  cards: Record<string, AIFileCard>;
  nodeUpdates: Array<{
    id: string;
    displayTitle?: string;
    roleLabel?: string;
    summary?: string;
    starRole?: StarRole;
    roleReason?: string;
  }>;
  edges: Array<{
    sourceId: string;
    targetId: string;
    kind: EdgeKind;
    label: string;
    reason: string;
    confidence: number;
  }>;
}

interface TaxonomyGalaxy {
  id: string;
  title: string;
  roleLabel: string;
  summary: string;
  inclusionCriteria: string;
  exclusionCriteria: string;
  memberIds: string[];
}

export async function runAiGalaxyPipeline(options: {
  llm?: DshLlmService;
  plan: AIGalaxyPlan;
  preferredRoute?: { provider?: string; model?: string };
  strictRoute?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: AIGalaxyProgress) => void;
  onSaveCardsBatch?: (cards: AIFileCard[]) => Promise<void>;
}): Promise<AIGalaxyCommitPayload> {
  const { llm, plan, preferredRoute, strictRoute, signal, onProgress, onSaveCardsBatch } = options;

  if (plan.tier === "red") {
    throw new Error(plan.tierMessage || "当前目录文件过多，请进入子目录后再生成 AI 星系");
  }

  const allStubs = plan.allFileStubs ?? [];
  const validIds = new Set(allStubs.map((s) => s.id));
  const stubById = new Map(allStubs.map((s) => [s.id, s]));
  const cardByNodeId: Record<string, AIFileCard> = { ...(plan.cachedCards ?? {}) };

  const itemsToAnalyze = plan.itemsToAnalyze ?? [];
  const totalMapBatches = itemsToAnalyze.length > 0 ? Math.ceil(itemsToAnalyze.length / MAP_BATCH_SIZE) : 0;
  let completedFiles = plan.cachedFiles;
  const totalReadable = plan.readableFiles;
  let activeModelUsed = "";
  let lockedRoute = preferredRoute;
  let isStrict = Boolean(strictRoute);

  const checkAbort = () => {
    if (signal?.aborted) {
      throw new Error("已取消生成（已读完的文件语义卡片已保留在本地缓存）");
    }
  };

  const lockWorkingRoute = (modelUsed: string) => {
    if (!modelUsed) return;
    activeModelUsed = modelUsed;
    if (!isStrict && modelUsed.includes("/")) {
      const slash = modelUsed.indexOf("/");
      lockedRoute = {
        provider: modelUsed.slice(0, slash),
        model: modelUsed.slice(slash + 1),
      };
      isStrict = true;
    }
  };

  // =========================================================================
  // STAGE 1: FACETED DOCUMENT READING (Map, batches of 6 + checkpoint cache)
  // =========================================================================
  for (let b = 0; b < totalMapBatches; b++) {
    checkAbort();
    const batch = itemsToAnalyze.slice(b * MAP_BATCH_SIZE, (b + 1) * MAP_BATCH_SIZE);
    const pct = totalReadable > 0 ? 6 + Math.round((completedFiles / Math.max(1, totalReadable)) * 42) : 10;

    onProgress?.({
      stage: "map",
      percent: Math.min(48, pct),
      completedFiles,
      totalFiles: totalReadable,
      currentBatch: b + 1,
      totalBatches: totalMapBatches,
      modelUsed: activeModelUsed || undefined,
      message: `阶段 1/4 · 正在精读并提取多维语义卡片（批次 ${b + 1}/${totalMapBatches}，已完成 ${completedFiles}/${totalReadable}）…`,
    });

    const userPrompt = JSON.stringify({
      scopeName: plan.branchName,
      files: batch.map((f) => ({
        id: f.id,
        name: f.name,
        relPath: f.relPath,
        ext: f.ext,
        sizeKb: f.sizeKb,
        daysAgo: f.daysAgo,
        largeDoc: f.largeDoc || undefined,
        outlines: f.outlines?.slice(0, 8),
        hardLinks: f.hardLinks?.slice(0, 3),
        contentSkeleton: f.digest,
      })),
    });

    const res = await callHostLlmJson({
      llm,
      systemPrompt: STAGE1_MAP_PROMPT,
      userPrompt,
      preferredRoute: lockedRoute,
      strictRoute: isStrict,
      signal,
    });

    if (!res.parsed) {
      throw new Error(`阶段 1 精读第 ${b + 1}/${totalMapBatches} 批失败：${res.error || "模型未返回有效 JSON"}`);
    }
    lockWorkingRoute(res.modelUsed);

    const batchById = new Map(batch.map((f) => [f.id, f]));
    const rawCards = Array.isArray(res.parsed.cards) ? res.parsed.cards : [];
    const cardsToPersist: AIFileCard[] = [];
    const nowUnix = Math.floor(Date.now() / 1000);

    for (const raw of rawCards) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw as Record<string, unknown>;
      const id = typeof obj.id === "string" ? obj.id : "";
      const src = batchById.get(id);
      if (!src) continue;
      const summary = str(obj.summary, 68);
      if (!summary) continue;

      const mat =
        typeof obj.maturity === "string" && ["final", "wip", "reference", "draft_or_old"].includes(obj.maturity)
          ? (obj.maturity as AIFileCard["maturity"])
          : "wip";
      const entities = strList(obj.entities ?? obj.keywords, 6, 20);
      const artifactType = str(obj.artifactType, 12) || str(obj.roleLabel, 12) || "文档";
      const subjectDomain = str(obj.subjectDomain, 24) || inferFallbackDomain(src.relPath);

      const card: AIFileCard = {
        contentHash: src.contentHash,
        displayTitle: str(obj.displayTitle, 32) || src.name.replace(/\.[^.]+$/, ""),
        subjectDomain,
        artifactType,
        roleLabel: artifactType,
        summary,
        entities,
        keywords: entities,
        maturity: mat,
        modelUsed: activeModelUsed,
        updatedAtUnix: nowUnix,
      };
      cardByNodeId[id] = card;
      if (src.contentHash) {
        cardsToPersist.push(card);
      }
    }

    if (cardsToPersist.length > 0 && onSaveCardsBatch) {
      await onSaveCardsBatch(cardsToPersist);
    }
    completedFiles += batch.length;
  }

  checkAbort();

  // =========================================================================
  // STAGE 2A: TAXONOMY INDUCTION (Zero file IDs; explicit inclusion/exclusion)
  // =========================================================================
  onProgress?.({
    stage: "induct",
    percent: 52,
    completedFiles,
    totalFiles: totalReadable,
    modelUsed: activeModelUsed || undefined,
    message: `阶段 2/4 · 正在归纳主题星系体系与明确边界定义（共 ${allStubs.length} 个文件）…`,
  });

  const domainHistogram = buildDomainHistogram(allStubs, cardByNodeId);
  const compactSummaries = allStubs.map((s) => {
    const c = cardByNodeId[s.id];
    return {
      domain: c?.subjectDomain || inferFallbackDomain(s.relPath),
      folder: parentFolderOf(s.relPath),
      title: c?.displayTitle || s.name,
      type: c?.artifactType || (s.binaryOrMedia ? "媒体/附件" : "文档"),
      summary: c?.summary || (s.binaryOrMedia ? `二进制/媒体文件(${s.sizeKb}KB)` : s.name),
      entities: c?.entities?.slice(0, 4),
    };
  });

  const inductRes = await callHostLlmJson({
    llm,
    systemPrompt: STAGE2A_INDUCTION_PROMPT,
    userPrompt: JSON.stringify({
      scopeName: plan.branchName,
      totalFiles: allStubs.length,
      domainDistribution: domainHistogram,
      fileOverview: compactSummaries,
    }),
    preferredRoute: lockedRoute,
    strictRoute: isStrict,
    signal,
  });

  if (!inductRes.parsed) {
    throw new Error(`阶段 2A 体系归纳失败：${inductRes.error || "模型未返回有效 JSON"}`);
  }
  lockWorkingRoute(inductRes.modelUsed);

  const overviewSummary =
    str(inductRes.parsed.overviewSummary, 90) || `已按内容脉络构建「${plan.branchName}」的知识星系图`;

  const taxonomy: TaxonomyGalaxy[] = [];
  const rawInduced = Array.isArray(inductRes.parsed.galaxies) ? inductRes.parsed.galaxies : [];
  for (let i = 0; i < rawInduced.length && taxonomy.length < 20; i++) {
    const g = rawInduced[i] as Record<string, unknown>;
    const title = str(g?.title, 26);
    if (!title) continue;
    taxonomy.push({
      id: `gal_${taxonomy.length + 1}`,
      title,
      roleLabel: str(g?.roleLabel, 14) || "主题星系",
      summary: str(g?.summary, 64) || "",
      inclusionCriteria: str(g?.inclusionCriteria, 80) || `属于「${title}」核心主题的内容`,
      exclusionCriteria: str(g?.exclusionCriteria, 80) || "明显属于其他独立主题域的文件不得归入",
      memberIds: [],
    });
  }

  if (taxonomy.length === 0) {
    taxonomy.push({
      id: "gal_1",
      title: plan.branchName || "核心主题",
      roleLabel: "核心主线",
      summary: overviewSummary,
      inclusionCriteria: "本目录核心文件",
      exclusionCriteria: "",
      memberIds: [],
    });
  }

  // =========================================================================
  // STAGE 2B: CRITERIA-BASED BATCHED ASSIGNMENT (Allows proposing NEW galaxies)
  // =========================================================================
  const totalAssignBatches = Math.max(1, Math.ceil(allStubs.length / ASSIGN_BATCH_SIZE));
  const assignedFileToGalaxy = new Map<string, string>();
  const proposedByTitle = new Map<string, TaxonomyGalaxy>();

  const taxonomyRefList = () =>
    taxonomy.map((g) => ({
      id: g.id,
      title: g.title,
      inclusionCriteria: g.inclusionCriteria,
      exclusionCriteria: g.exclusionCriteria,
    }));

  for (let ab = 0; ab < totalAssignBatches; ab++) {
    checkAbort();
    const batch = allStubs.slice(ab * ASSIGN_BATCH_SIZE, (ab + 1) * ASSIGN_BATCH_SIZE);
    const pct = 56 + Math.round((ab / totalAssignBatches) * 14);
    onProgress?.({
      stage: "assign",
      percent: pct,
      completedFiles,
      totalFiles: totalReadable,
      currentBatch: ab + 1,
      totalBatches: totalAssignBatches,
      modelUsed: activeModelUsed || undefined,
      message: `阶段 2/4 · 正在按边界定义逐批归类（批次 ${ab + 1}/${totalAssignBatches}）…`,
    });

    const batchItems = batch.map((s) => {
      const c = cardByNodeId[s.id];
      return {
        id: s.id,
        name: s.name,
        origFolder: parentFolderOf(s.relPath),
        subjectDomain: c?.subjectDomain || inferFallbackDomain(s.relPath),
        artifactType: c?.artifactType || (s.binaryOrMedia ? "媒体/附件" : "文档"),
        title: c?.displayTitle || s.name,
        summary: c?.summary || (s.binaryOrMedia ? `二进制/媒体文件(${s.sizeKb}KB)` : s.name),
        entities: c?.entities?.slice(0, 4),
      };
    });

    const assignRes = await callHostLlmJson({
      llm,
      systemPrompt: STAGE2B_ASSIGN_PROMPT,
      userPrompt: JSON.stringify({
        galaxies: taxonomyRefList(),
        files: batchItems,
      }),
      preferredRoute: lockedRoute,
      strictRoute: isStrict,
      signal,
    });

    if (!assignRes.parsed) {
      throw new Error(`阶段 2B 第 ${ab + 1}/${totalAssignBatches} 批归类失败：${assignRes.error || "非 JSON"}`);
    }

    const galIdSet = new Set(taxonomy.map((g) => g.id));
    const rawAssigns = Array.isArray(assignRes.parsed.assignments) ? assignRes.parsed.assignments : [];

    for (const item of rawAssigns) {
      if (!item || typeof item !== "object") continue;
      const a = item as Record<string, unknown>;
      const fid = typeof a.id === "string" ? a.id : "";
      if (!validIds.has(fid) || assignedFileToGalaxy.has(fid)) continue;
      const gid = typeof a.galaxyId === "string" ? a.galaxyId.trim() : "";

      if (gid && galIdSet.has(gid)) {
        assignedFileToGalaxy.set(fid, gid);
        continue;
      }

      if (gid.toUpperCase() === "NEW" && a.proposedNewGalaxy && typeof a.proposedNewGalaxy === "object") {
        const pg = a.proposedNewGalaxy as Record<string, unknown>;
        const pTitle = str(pg.title, 26);
        if (pTitle) {
          const normTitle = pTitle.toLowerCase();
          let existingNew = proposedByTitle.get(normTitle);
          if (!existingNew && taxonomy.length < 24) {
            existingNew = {
              id: `gal_${taxonomy.length + 1}`,
              title: pTitle,
              roleLabel: str(pg.roleLabel, 14) || "主题星系",
              summary: str(pg.summary, 64) || "",
              inclusionCriteria: str(pg.inclusionCriteria, 80) || `属于「${pTitle}」主题的文件`,
              exclusionCriteria: str(pg.exclusionCriteria, 80) || "",
              memberIds: [],
            };
            taxonomy.push(existingNew);
            galIdSet.add(existingNew.id);
            proposedByTitle.set(normTitle, existingNew);
          }
          if (existingNew) {
            assignedFileToGalaxy.set(fid, existingNew.id);
          }
        }
      }
    }
  }

  // Place any unassigned files temporarily before the Verify Judge audits everything
  const galaxyMap = new Map(taxonomy.map((g) => [g.id, g]));
  for (const [fid, gid] of assignedFileToGalaxy.entries()) {
    galaxyMap.get(gid)?.memberIds.push(fid);
  }
  const unassignedBeforeVerify = allStubs.filter((s) => !assignedFileToGalaxy.has(s.id)).map((s) => s.id);
  if (unassignedBeforeVerify.length > 0) {
    const miscGal: TaxonomyGalaxy = {
      id: `gal_${taxonomy.length + 1}`,
      title: "待归类与辅助资料",
      roleLabel: "辅助资料",
      summary: "尚未明确归类的辅助或零散文件",
      inclusionCriteria: "其他未归类文件",
      exclusionCriteria: "",
      memberIds: unassignedBeforeVerify,
    };
    taxonomy.push(miscGal);
    galaxyMap.set(miscGal.id, miscGal);
  }

  // =========================================================================
  // STAGE 2C: CLUSTER PURITY AUDIT / VERIFY GATE (Assign -> Verify closed loop)
  // =========================================================================
  checkAbort();
  onProgress?.({
    stage: "verify",
    percent: 72,
    completedFiles,
    totalFiles: totalReadable,
    modelUsed: activeModelUsed || undefined,
    message: `阶段 3/4 · 正在执行全局聚类纯度审计，检出并纠正跑题与过度合并…`,
  });

  const activeBeforeVerify = taxonomy.filter((g) => g.memberIds.length > 0);
  const verifyInput = activeBeforeVerify.map((g) => ({
    id: g.id,
    title: g.title,
    inclusionCriteria: g.inclusionCriteria,
    exclusionCriteria: g.exclusionCriteria,
    members: g.memberIds.map((mid) => {
      const s = stubById.get(mid);
      const c = cardByNodeId[mid];
      return {
        id: mid,
        name: s?.name,
        origFolder: s ? parentFolderOf(s.relPath) : ".",
        subjectDomain: c?.subjectDomain || (s ? inferFallbackDomain(s.relPath) : ""),
        title: c?.displayTitle || s?.name,
        entities: c?.entities?.slice(0, 3),
      };
    }),
  }));

  const verifyRes = await callHostLlmJson({
    llm,
    systemPrompt: STAGE2C_VERIFY_PROMPT,
    userPrompt: JSON.stringify({ galaxies: verifyInput }),
    preferredRoute: lockedRoute,
    strictRoute: isStrict,
    signal,
  });

  if (verifyRes.parsed) {
    applyVerifyCorrections(taxonomy, verifyRes.parsed, validIds);
  }

  // Normalize final galaxies & guarantee 100% file coverage with zero duplicates or losses
  const finalGalaxies = normalizeGalaxies(taxonomy, allStubs);

  // =========================================================================
  // STAGE 3: ENTITY-DRIVEN RELATION EXTRACTION & CORE/WASTE FINALIZATION
  // =========================================================================
  const allNodeUpdates: AIGalaxyCommitPayload["nodeUpdates"] = [];
  const allEdges: AIGalaxyCommitPayload["edges"] = [];
  const edgeSeen = new Set<string>();
  const roleSet = new Set<StarRole>(["core", "normal", "waste"]);
  const edgeSet = new Set<EdgeKind>(["evolution", "reference", "input_for", "companion", "similar"]);

  for (let gi = 0; gi < finalGalaxies.length; gi++) {
    checkAbort();
    const gal = finalGalaxies[gi];
    const pct = 76 + Math.round((gi / Math.max(1, finalGalaxies.length)) * 19);
    onProgress?.({
      stage: "relations",
      percent: pct,
      completedFiles,
      totalFiles: totalReadable,
      currentBatch: gi + 1,
      totalBatches: finalGalaxies.length,
      currentGalaxy: gal.title,
      modelUsed: activeModelUsed || undefined,
      message: `阶段 4/4 · 正在绘制「${gal.title}」星系联系网 (${gi + 1}/${finalGalaxies.length})…`,
    });

    if (gal.memberIds.length === 1 && finalGalaxies.length <= 1) {
      continue;
    }

    const memberPayload = gal.memberIds.map((mid) => {
      const s = stubById.get(mid);
      const c = cardByNodeId[mid];
      return {
        id: mid,
        name: s?.name,
        origPath: s?.relPath,
        daysAgo: s?.daysAgo,
        sizeKb: s?.sizeKb,
        subjectDomain: c?.subjectDomain,
        title: c?.displayTitle,
        role: c?.artifactType || c?.roleLabel,
        summary: c?.summary,
        entities: c?.entities,
        maturity: c?.maturity,
        hardLinks: s?.hardLinks,
      };
    });

    // Local 0-token entity-driven cross-galaxy candidate blocking (replaces naive "first 2 files")
    const crossCandidates = recallCrossGalaxyCandidates(gal, finalGalaxies, stubById, cardByNodeId, 12);

    const relRes = await callHostLlmJson({
      llm,
      systemPrompt: STAGE3_RELATIONS_PROMPT,
      userPrompt: JSON.stringify({
        galaxyTitle: gal.title,
        galaxySummary: gal.summary,
        members: memberPayload,
        crossGalaxyCandidates: crossCandidates,
      }),
      preferredRoute: lockedRoute,
      strictRoute: isStrict,
      signal,
    });

    if (!relRes.parsed) {
      continue;
    }

    const galMemberSet = new Set(gal.memberIds);
    const rawUpdates = Array.isArray(relRes.parsed.nodeUpdates) ? relRes.parsed.nodeUpdates : [];
    for (const item of rawUpdates) {
      if (!item || typeof item !== "object") continue;
      const u = item as Record<string, unknown>;
      const id = typeof u.id === "string" ? u.id : "";
      if (!galMemberSet.has(id)) continue;
      const sr =
        typeof u.starRole === "string" && roleSet.has(u.starRole as StarRole) ? (u.starRole as StarRole) : undefined;
      allNodeUpdates.push({
        id,
        displayTitle: str(u.displayTitle, 34),
        roleLabel: str(u.roleLabel, 14),
        summary: str(u.summary, 70),
        starRole: sr,
        roleReason: str(u.roleReason, 60),
      });
    }

    const rawEdges = Array.isArray(relRes.parsed.edges) ? relRes.parsed.edges : [];
    for (const item of rawEdges) {
      if (!item || typeof item !== "object") continue;
      const e = item as Record<string, unknown>;
      const sourceId = typeof e.sourceId === "string" ? e.sourceId : "";
      const targetId = typeof e.targetId === "string" ? e.targetId : "";
      if (!sourceId || !targetId || sourceId === targetId) continue;
      if (!validIds.has(sourceId) || !validIds.has(targetId)) continue;
      const key = `${sourceId}->${targetId}`;
      if (edgeSeen.has(key)) continue;
      edgeSeen.add(key);

      const kind = typeof e.kind === "string" && edgeSet.has(e.kind as EdgeKind) ? (e.kind as EdgeKind) : "input_for";
      allEdges.push({
        sourceId,
        targetId,
        kind,
        label: str(e.label, 12) || "关联",
        reason: str(e.reason, 72) || "AI 语义关联",
        confidence: typeof e.confidence === "number" ? Math.min(1, Math.max(0.45, e.confidence)) : 0.84,
      });
    }
  }

  onProgress?.({
    stage: "commit",
    percent: 97,
    completedFiles,
    totalFiles: totalReadable,
    modelUsed: activeModelUsed || undefined,
    message: "正在落盘独立 AI 星系图存档…",
  });

  return {
    workspaceId: plan.workspaceId,
    branchId: plan.branchId,
    modelUsed: activeModelUsed || "unknown",
    overviewSummary,
    analyzedFiles: itemsToAnalyze.length,
    cachedFiles: plan.cachedFiles,
    binaryFiles: plan.binaryFiles,
    galaxies: finalGalaxies.map((g) => ({
      id: g.id,
      title: g.title,
      roleLabel: g.roleLabel,
      summary: g.summary,
      memberIds: g.memberIds,
    })),
    cards: cardByNodeId,
    nodeUpdates: allNodeUpdates,
    edges: allEdges,
  };
}

// --- Deterministic Local Helpers (0 Token) ---

function parentFolderOf(relPath: string): string {
  const idx = relPath.lastIndexOf("/");
  return idx > 0 ? relPath.slice(0, idx) : ".";
}

function inferFallbackDomain(relPath: string): string {
  const folder = parentFolderOf(relPath);
  if (folder === ".") return "根目录资料";
  const parts = folder.split("/").filter(Boolean);
  return parts[parts.length - 1].slice(0, 18);
}

function buildDomainHistogram(
  stubs: AIGalaxyFileStub[],
  cards: Record<string, AIFileCard>,
): Array<{ domain: string; count: number; origFolders: string[]; sampleEntities: string[] }> {
  const map = new Map<string, { count: number; folders: Set<string>; entities: Set<string> }>();
  for (const s of stubs) {
    const c = cards[s.id];
    const domain = (c?.subjectDomain || inferFallbackDomain(s.relPath)).trim();
    let entry = map.get(domain);
    if (!entry) {
      entry = { count: 0, folders: new Set(), entities: new Set() };
      map.set(domain, entry);
    }
    entry.count++;
    entry.folders.add(parentFolderOf(s.relPath));
    for (const ent of c?.entities ?? []) {
      if (entry.entities.size < 6) entry.entities.add(ent);
    }
  }
  return [...map.entries()]
    .sort((a, b) => b[1].count - a[1].count)
    .map(([domain, info]) => ({
      domain,
      count: info.count,
      origFolders: [...info.folders].slice(0, 4),
      sampleEntities: [...info.entities].slice(0, 6),
    }));
}

function applyVerifyCorrections(
  taxonomy: TaxonomyGalaxy[],
  judge: Record<string, unknown>,
  validIds: Set<string>,
): void {
  const byId = new Map(taxonomy.map((g) => [g.id, g]));

  const removeFromAll = (fid: string) => {
    for (const g of taxonomy) {
      const idx = g.memberIds.indexOf(fid);
      if (idx >= 0) g.memberIds.splice(idx, 1);
    }
  };

  // 1. Merges
  if (Array.isArray(judge.merges)) {
    for (const raw of judge.merges) {
      if (!raw || typeof raw !== "object") continue;
      const m = raw as Record<string, unknown>;
      const fromId = typeof m.fromGalaxyId === "string" ? m.fromGalaxyId : "";
      const intoId = typeof m.intoGalaxyId === "string" ? m.intoGalaxyId : "";
      if (!fromId || !intoId || fromId === intoId) continue;
      const src = byId.get(fromId);
      const dst = byId.get(intoId);
      if (!src || !dst) continue;
      for (const mid of src.memberIds) {
        if (!dst.memberIds.includes(mid)) dst.memberIds.push(mid);
      }
      src.memberIds = [];
      const nt = str(m.newTitle, 26);
      const ns = str(m.newSummary, 64);
      if (nt) dst.title = nt;
      if (ns) dst.summary = ns;
    }
  }

  // 2. New split-out pure galaxies
  if (Array.isArray(judge.newGalaxies)) {
    for (const raw of judge.newGalaxies) {
      if (!raw || typeof raw !== "object") continue;
      const ng = raw as Record<string, unknown>;
      const title = str(ng.title, 26);
      const rawMembers = Array.isArray(ng.memberIds) ? ng.memberIds : [];
      const members = rawMembers.filter((id): id is string => typeof id === "string" && validIds.has(id));
      if (!title || members.length === 0) continue;
      const gid = str(ng.id, 24) || `gal_split_${taxonomy.length + 1}`;
      for (const mid of members) removeFromAll(mid);
      const created: TaxonomyGalaxy = {
        id: gid,
        title,
        roleLabel: str(ng.roleLabel, 14) || "主题星系",
        summary: str(ng.summary, 64) || "",
        inclusionCriteria: `属于「${title}」主题`,
        exclusionCriteria: "",
        memberIds: [...new Set(members)],
      };
      taxonomy.push(created);
      byId.set(created.id, created);
    }
  }

  // 3. Outlier moves
  if (Array.isArray(judge.moves)) {
    for (const raw of judge.moves) {
      if (!raw || typeof raw !== "object") continue;
      const mv = raw as Record<string, unknown>;
      const fid = typeof mv.fileId === "string" ? mv.fileId : "";
      const toId = typeof mv.toGalaxyId === "string" ? mv.toGalaxyId : "";
      const dst = byId.get(toId);
      if (!fid || !validIds.has(fid) || !dst) continue;
      removeFromAll(fid);
      if (!dst.memberIds.includes(fid)) dst.memberIds.push(fid);
    }
  }

  // 4. Title / summary corrections
  if (Array.isArray(judge.renames)) {
    for (const raw of judge.renames) {
      if (!raw || typeof raw !== "object") continue;
      const rn = raw as Record<string, unknown>;
      const gid = typeof rn.galaxyId === "string" ? rn.galaxyId : "";
      const target = byId.get(gid);
      if (!target) continue;
      const nt = str(rn.title, 26);
      const ns = str(rn.summary, 64);
      if (nt) target.title = nt;
      if (ns) target.summary = ns;
    }
  }
}

function normalizeGalaxies(taxonomy: TaxonomyGalaxy[], allStubs: AIGalaxyFileStub[]): TaxonomyGalaxy[] {
  const seenFiles = new Set<string>();
  const clean: TaxonomyGalaxy[] = [];
  for (const g of taxonomy) {
    const members: string[] = [];
    for (const mid of g.memberIds) {
      if (!seenFiles.has(mid)) {
        seenFiles.add(mid);
        members.push(mid);
      }
    }
    if (members.length === 0) continue;
    clean.push({
      ...g,
      id: `gal_${clean.length + 1}`,
      memberIds: members,
    });
  }

  const missing = allStubs.filter((s) => !seenFiles.has(s.id)).map((s) => s.id);
  if (missing.length > 0) {
    clean.push({
      id: `gal_${clean.length + 1}`,
      title: "其他与辅助资料",
      roleLabel: "辅助资料",
      summary: "其余未归入主线主题的文件",
      inclusionCriteria: "",
      exclusionCriteria: "",
      memberIds: missing,
    });
  }
  return clean;
}

// Local 0-token entity-driven blocking: finds external files sharing concrete entities, domain tokens, or hard links.
export function recallCrossGalaxyCandidates(
  gal: TaxonomyGalaxy,
  allGalaxies: TaxonomyGalaxy[],
  stubById: Map<string, AIGalaxyFileStub>,
  cardByNodeId: Record<string, AIFileCard>,
  limit = 12,
): Array<{ id: string; galaxy: string; title: string; summary: string; sharedEntities: string[] }> {
  const normToken = (t: string) => t.trim().toLowerCase();
  const galEntities = new Set<string>();
  const galHardTargets = new Set<string>();

  for (const mid of gal.memberIds) {
    const c = cardByNodeId[mid];
    const s = stubById.get(mid);
    for (const ent of c?.entities ?? []) {
      const nt = normToken(ent);
      if (nt.length >= 2) galEntities.add(nt);
    }
    if (c?.subjectDomain) {
      const nd = normToken(c.subjectDomain);
      if (nd.length >= 2) galEntities.add(nd);
    }
    for (const hl of s?.hardLinks ?? []) {
      const arrow = hl.indexOf("->");
      if (arrow >= 0) galHardTargets.add(hl.slice(arrow + 2).trim().toLowerCase());
    }
  }

  const scored: Array<{
    score: number;
    id: string;
    galaxy: string;
    title: string;
    summary: string;
    sharedEntities: string[];
  }> = [];

  for (const otherGal of allGalaxies) {
    if (otherGal.id === gal.id) continue;
    for (const oid of otherGal.memberIds) {
      const c = cardByNodeId[oid];
      const s = stubById.get(oid);
      if (!s) continue;

      let score = 0;
      const shared: string[] = [];

      // 1. Direct hard-link match (strongest signal)
      if (galHardTargets.has(s.name.toLowerCase())) {
        score += 5;
        shared.push("本地硬引用");
      }
      // 2. Shared concrete entities
      for (const ent of c?.entities ?? []) {
        const nt = normToken(ent);
        if (nt.length >= 2 && galEntities.has(nt)) {
          score += 2;
          if (!shared.includes(ent)) shared.push(ent);
        }
      }
      // 3. Shared subjectDomain
      if (c?.subjectDomain && galEntities.has(normToken(c.subjectDomain))) {
        score += 1.5;
        if (!shared.includes(c.subjectDomain)) shared.push(c.subjectDomain);
      }

      if (score > 0) {
        scored.push({
          score,
          id: oid,
          galaxy: otherGal.title,
          title: c?.displayTitle || s.name,
          summary: c?.summary || "",
          sharedEntities: shared.slice(0, 4),
        });
      }
    }
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length >= limit) {
    return scored.slice(0, limit).map(({ score: _s, ...rest }) => rest);
  }

  // Fill remaining slots with top gravity anchor from unrepresented galaxies (so major bridges aren't missed)
  const picked = new Set(scored.map((x) => x.id));
  const result = scored.map(({ score: _s, ...rest }) => rest);
  for (const otherGal of allGalaxies) {
    if (otherGal.id === gal.id || result.length >= limit) continue;
    const topId = otherGal.memberIds[0];
    if (!topId || picked.has(topId)) continue;
    picked.add(topId);
    const c = cardByNodeId[topId];
    const s = stubById.get(topId);
    result.push({
      id: topId,
      galaxy: otherGal.title,
      title: c?.displayTitle || s?.name || topId,
      summary: c?.summary || "",
      sharedEntities: [],
    });
  }
  return result;
}

function str(v: unknown, max = 80): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

function strList(v: unknown, maxItems = 5, maxLen = 20): string[] {
  if (!Array.isArray(v)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of v) {
    if (typeof item !== "string") continue;
    const t = item.trim().slice(0, maxLen);
    const k = t.toLowerCase();
    if (!t || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
    if (out.length >= maxItems) break;
  }
  return out;
}
