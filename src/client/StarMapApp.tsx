import React, { useEffect, useMemo, useRef, useState } from "react";
import { starMapApi, type PluginStatus } from "./api.js";
import { FolderPickerModal } from "./FolderPickerModal.js";
import { StarCanvas, type SectorSummary, type StarCanvasHandle } from "./StarCanvas.js";
import type {
  AIGalaxyPlan,
  AIGalaxyProgress,
  AIGalaxyScopeMeta,
  AIGalaxySnapshot,
  EdgeKind,
  QuickPlaces,
  ScanProgress,
  StarEdge,
  StarMapSnapshot,
  StarNode,
  StarRole,
} from "../types.js";

type NavTab = "core" | "dirs" | "waste";
type ViewMode = "physical" | "ai";

// Module-level session memory: survives DSH sidebar panel unmount/remount cleanly!
interface StarMapSessionMemory {
  snapshot: StarMapSnapshot | null;
  aiGalaxy: AIGalaxySnapshot | null;
  aiScopes: AIGalaxyScopeMeta[];
  viewMode: ViewMode;
  currentDirId: string;
  activeNodeId: string | null;
  focusGraphNodeId: string | null;
  focusGraphDepth: 1 | 2;
  navOpen: boolean;
  navTab: NavTab;
  showLabels: boolean;
  coreOnly: boolean;
  forceDarkCanvas: boolean;
  edgeFilter: EdgeKind[];
}

let cachedSession: StarMapSessionMemory | null = null;

function formatArchiveTime(unixSec: number): string {
  if (!unixSec) return "";
  const d = new Date(unixSec * 1000);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

function formatShortDate(unixSec: number): string {
  if (!unixSec) return "";
  const d = new Date(unixSec * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function detectHostTheme(): "dark" | "light" {
  if (typeof window === "undefined") return "dark";
  const html = document.documentElement;
  const body = document.body;
  const attr = (
    html.getAttribute("data-theme") ||
    html.getAttribute("data-color-scheme") ||
    body?.getAttribute("data-theme") ||
    ""
  ).toLowerCase();
  if (attr.includes("light")) return "light";
  if (attr.includes("dark")) return "dark";
  if (html.classList.contains("light") || body?.classList.contains("light")) return "light";
  if (html.classList.contains("dark") || body?.classList.contains("dark")) return "dark";

  for (const el of [body, html]) {
    if (!el) continue;
    const bg = window.getComputedStyle(el).backgroundColor;
    const m = bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (m) {
      const alpha = m[4] !== undefined ? Number(m[4]) : 1;
      if (alpha > 0.2) {
        const lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
        return lum > 0.55 ? "light" : "dark";
      }
    }
  }
  return "dark";
}

export function StarMapApp() {
  const canvasRef = useRef<StarCanvasHandle | null>(null);
  const scanAbortRef = useRef<AbortController | null>(null);
  const aiBuildAbortRef = useRef<AbortController | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [status, setStatus] = useState<PluginStatus | null>(null);
  const [places, setPlaces] = useState<QuickPlaces | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSeedPath, setPickerSeedPath] = useState<string>("");
  const [snapshot, setSnapshot] = useState<StarMapSnapshot | null>(() => cachedSession?.snapshot ?? null);
  const [aiGalaxy, setAiGalaxy] = useState<AIGalaxySnapshot | null>(() => cachedSession?.aiGalaxy ?? null);
  const [aiScopes, setAiScopes] = useState<AIGalaxyScopeMeta[]>(() => cachedSession?.aiScopes ?? []);
  const [viewMode, setViewMode] = useState<ViewMode>(() => cachedSession?.viewMode ?? "physical");
  const [loading, setLoading] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgress | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [aiPlanModal, setAiPlanModal] = useState<AIGalaxyPlan | null>(null);
  const [aiBuilding, setAiBuilding] = useState(false);
  const [aiBuildProgress, setAiBuildProgress] = useState<AIGalaxyProgress | null>(null);

  const [activeNodeId, setActiveNodeId] = useState<string | null>(() => cachedSession?.activeNodeId ?? null);
  const [currentDirId, setCurrentDirId] = useState<string>(() => cachedSession?.currentDirId ?? "root");
  const [focusGraphNodeId, setFocusGraphNodeId] = useState<string | null>(
    () => cachedSession?.focusGraphNodeId ?? null,
  );
  const [focusGraphDepth, setFocusGraphDepth] = useState<1 | 2>(() => cachedSession?.focusGraphDepth ?? 1);

  const [wasteModalOpen, setWasteModalOpen] = useState(false);
  const [wasteQuery, setWasteQuery] = useState("");
  const [coreOnly, setCoreOnly] = useState(() => cachedSession?.coreOnly ?? false);
  const [showLabels, setShowLabels] = useState(() => cachedSession?.showLabels ?? true);
  const [zenMode, setZenMode] = useState(false);

  const [navOpen, setNavOpen] = useState(() => cachedSession?.navOpen ?? true);
  const [navTab, setNavTab] = useState<NavTab>(() => cachedSession?.navTab ?? "core");
  const [navScopeOnly, setNavScopeOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [zoomPercent, setZoomPercent] = useState(100);
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [selectedModelKey, setSelectedModelKey] = useState<string>(() => {
    try {
      return window.localStorage.getItem("tianshu_selected_model_v1") ?? "";
    } catch {
      return "";
    }
  });
  const [legendOpen, setLegendOpen] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [dirMenu, setDirMenu] = useState<{ dirId: string; x: number; y: number } | null>(null);

  const [sectors, setSectors] = useState<SectorSummary[]>([]);
  const [edgeFilter, setEdgeFilter] = useState<Set<EdgeKind>>(
    () => new Set<EdgeKind>(cachedSession?.edgeFilter ?? ["evolution", "reference", "input_for", "companion", "similar"]),
  );
  const [toast, setToast] = useState<string | null>(null);
  const [hostTheme, setHostTheme] = useState<"dark" | "light">(() => detectHostTheme());
  const [forceDarkCanvas, setForceDarkCanvas] = useState(() => cachedSession?.forceDarkCanvas ?? false);
  const canvasTheme: "dark" | "light" = forceDarkCanvas ? "dark" : hostTheme;

  // Keep module-level memory synced so switching DSH sidebar tabs restores exact position instantaneously!
  useEffect(() => {
    cachedSession = {
      snapshot,
      aiGalaxy,
      aiScopes,
      viewMode,
      currentDirId,
      activeNodeId,
      focusGraphNodeId,
      focusGraphDepth,
      navOpen,
      navTab,
      showLabels,
      coreOnly,
      forceDarkCanvas,
      edgeFilter: Array.from(edgeFilter),
    };
  }, [
    snapshot,
    aiGalaxy,
    aiScopes,
    viewMode,
    currentDirId,
    activeNodeId,
    focusGraphNodeId,
    focusGraphDepth,
    navOpen,
    navTab,
    showLabels,
    coreOnly,
    forceDarkCanvas,
    edgeFilter,
  ]);

  const [editTitle, setEditTitle] = useState("");
  const [editNote, setEditNote] = useState("");

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  };

  const refreshPlaces = () => {
    starMapApi
      .fsPlaces()
      .then((p) => setPlaces(p))
      .catch(() => {});
  };

  const refreshStatus = () => {
    starMapApi
      .status()
      .then((s) => setStatus(s))
      .catch(() => {});
  };

  const selectedModelRoute = useMemo(() => {
    if (!selectedModelKey) return undefined;
    const idx = selectedModelKey.indexOf("::");
    if (idx <= 0) return undefined;
    const provider = selectedModelKey.slice(0, idx).trim();
    const model = selectedModelKey.slice(idx + 2).trim();
    return provider && model ? { provider, model } : undefined;
  }, [selectedModelKey]);

  const activeModelLabel = useMemo(() => {
    if (selectedModelRoute) return `${selectedModelRoute.provider} / ${selectedModelRoute.model}`;
    if (status?.defaultRoute) return `自动 (${status.defaultRoute.model})`;
    if (status?.llmAvailable && status.modelRoute) return `自动 (${status.modelRoute})`;
    return "本地模式";
  }, [selectedModelRoute, status]);

  const selectModelKey = (key: string) => {
    setSelectedModelKey(key);
    try {
      if (key) window.localStorage.setItem("tianshu_selected_model_v1", key);
      else window.localStorage.removeItem("tianshu_selected_model_v1");
    } catch {
      // ignore storage restrictions
    }
    setModelMenuOpen(false);
    if (!key) {
      showToast("已切换为自动跟随 DSH 默认模型");
    } else {
      const [, model] = key.split("::");
      showToast(`已指定 AI 整理模型：${model || key}`);
    }
  };

  useEffect(() => {
    refreshStatus();
    refreshPlaces();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setViewMenuOpen(false);
        setModelMenuOpen(false);
        setLegendOpen(false);
        setDirMenu(null);
        setSearchQuery((q) => (q ? "" : q));
        setZenMode((z) => {
          if (z) return false;
          setFocusGraphNodeId(null);
          return false;
        });
      }
    };
    window.addEventListener("keydown", onKey);
    const syncTheme = () => setHostTheme(detectHostTheme());
    syncTheme();
    const obs = new MutationObserver(syncTheme);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style", "data-theme", "data-color-scheme"],
    });
    if (document.body) {
      obs.observe(document.body, {
        attributes: true,
        attributeFilter: ["class", "style", "data-theme", "data-color-scheme"],
      });
    }
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", syncTheme);
    return () => {
      window.removeEventListener("keydown", onKey);
      obs.disconnect();
      mq?.removeEventListener?.("change", syncTheme);
      scanAbortRef.current?.abort();
      aiBuildAbortRef.current?.abort();
    };
  }, []);

  const activeSnapshot: StarMapSnapshot | null = useMemo(() => {
    if (viewMode === "ai" && aiGalaxy) return aiGalaxy;
    return snapshot;
  }, [viewMode, aiGalaxy, snapshot]);

  const activeSelectionSet = useMemo(
    () => new Set<string>(activeNodeId ? [activeNodeId] : []),
    [activeNodeId],
  );

  const nodeMap = useMemo(() => {
    const m = new Map<string, StarNode>();
    if (activeSnapshot) {
      for (const n of activeSnapshot.nodes ?? []) m.set(n.id, n);
    }
    return m;
  }, [activeSnapshot]);

  const activeNode = activeNodeId ? (nodeMap.get(activeNodeId) ?? null) : null;
  const dirMenuNode = dirMenu ? (nodeMap.get(dirMenu.dirId) ?? null) : null;

  useEffect(() => {
    if (!activeNode) return;
    setEditTitle(activeNode.displayTitle || "");
    setEditNote(activeNode.note || "");
    setNoteOpen(Boolean(activeNode.note));
  }, [activeNode]);

  const currentScopeDescendantIds = useMemo(() => {
    if (!activeSnapshot || currentDirId === "root") return null;
    const childrenMap = new Map<string, string[]>();
    for (const n of activeSnapshot.nodes ?? []) {
      const pKey = n.virtualParent && nodeMap.has(n.virtualParent) ? n.virtualParent : n.parentId;
      if (!pKey) continue;
      const arr = childrenMap.get(pKey) ?? [];
      arr.push(n.id);
      childrenMap.set(pKey, arr);
    }
    const set = new Set<string>([currentDirId]);
    const queue = [currentDirId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const ch of childrenMap.get(cur) ?? []) {
        if (!set.has(ch)) {
          set.add(ch);
          queue.push(ch);
        }
      }
    }
    return set;
  }, [activeSnapshot, nodeMap, currentDirId]);

  const coreNodes = useMemo(() => {
    if (!activeSnapshot) return [];
    const all = (activeSnapshot.coreNodeIds ?? []).map((id) => nodeMap.get(id)).filter((n): n is StarNode => Boolean(n));
    if (navScopeOnly && currentScopeDescendantIds) {
      return all.filter((n) => currentScopeDescendantIds.has(n.id));
    }
    return all;
  }, [activeSnapshot, nodeMap, navScopeOnly, currentScopeDescendantIds]);

  const wasteNodes = useMemo(() => {
    if (!activeSnapshot) return [];
    const all = (activeSnapshot.wasteNodeIds ?? []).map((id) => nodeMap.get(id)).filter((n): n is StarNode => Boolean(n));
    if (navScopeOnly && currentScopeDescendantIds) {
      return all.filter((n) => currentScopeDescendantIds.has(n.id));
    }
    return all;
  }, [activeSnapshot, nodeMap, navScopeOnly, currentScopeDescendantIds]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q || !activeSnapshot) return [];
    const matches: Array<{ node: StarNode; score: number }> = [];
    for (const n of activeSnapshot.nodes ?? []) {
      if (n.hidden || n.id === "root") continue;
      const title = (n.displayTitle || n.name).toLowerCase();
      const name = n.name.toLowerCase();
      const path = (n.relPath || "").toLowerCase();
      const summary = (n.summary || "").toLowerCase();
      const role = (n.roleLabel || "").toLowerCase();
      let score = 0;
      if (title === q || name === q) score = 100;
      else if (title.includes(q) || name.includes(q)) score = 70;
      else if (summary.includes(q) || role.includes(q)) score = 45;
      else if (path.includes(q)) score = 30;
      if (score > 0) {
        if (n.starRole === "core") score += 8;
        if (n.kind === "directory") score += 5;
        matches.push({ node: n, score });
      }
    }
    matches.sort((a, b) => b.score - a.score || b.node.gravityScore - a.node.gravityScore);
    return matches.slice(0, 30).map((m) => m.node);
  }, [searchQuery, activeSnapshot]);

  const activeEdges = useMemo(() => {
    if (!activeSnapshot || !activeNode) return [];
    return (activeSnapshot.edges ?? []).filter((e) => e.sourceId === activeNode.id || e.targetId === activeNode.id);
  }, [activeSnapshot, activeNode]);

  const edgeCounts = useMemo(() => {
    const c = { evolution: 0, reference: 0, semantic: 0 };
    for (const e of activeSnapshot?.edges ?? []) {
      if (e.kind === "evolution") c.evolution++;
      else if (e.kind === "reference") c.reference++;
      else if (e.kind === "input_for" || e.kind === "companion") c.semantic++;
    }
    return c;
  }, [activeSnapshot]);

  const toggleEdgeKind = (kinds: EdgeKind[]) => {
    setEdgeFilter((prev) => {
      const next = new Set(prev);
      const allOn = kinds.every((k) => next.has(k));
      for (const k of kinds) {
        if (allOn) next.delete(k);
        else next.add(k);
      }
      return next;
    });
  };

  const viewFilterCount = useMemo(() => {
    let n = 0;
    if (!showLabels) n++;
    if (coreOnly) n++;
    if (!edgeFilter.has("evolution")) n++;
    if (!edgeFilter.has("reference")) n++;
    if (!edgeFilter.has("input_for")) n++;
    return n;
  }, [showLabels, coreOnly, edgeFilter]);

  const loadSavedAiGalaxy = async (workspaceId: string, preferredBranchId = "") => {
    try {
      const res = await starMapApi.getAiGalaxy(workspaceId, preferredBranchId);
      setAiScopes(res.scopes ?? []);
      setAiGalaxy(res.hasGalaxy && res.snapshot ? res.snapshot : null);
    } catch {
      setAiScopes([]);
      setAiGalaxy(null);
    }
  };

  const openPath = async (targetPath: string) => {
    const clean = targetPath.trim();
    if (!clean) return;
    scanAbortRef.current?.abort();
    const ac = new AbortController();
    scanAbortRef.current = ac;

    setPickerOpen(false);
    setViewMenuOpen(false);
    setLegendOpen(false);
    setAiPlanModal(null);
    setLoading(true);
    setScanProgress({
      phase: "scanning",
      percent: 4,
      scannedFiles: 0,
      scannedDirs: 1,
      currentPath: clean,
      message: "正在连接本地分析引擎…",
    });

    try {
      const snap = await starMapApi.openWorkspaceStream(clean, (prog) => setScanProgress(prog), ac.signal);
      setSnapshot(snap);
      setAiGalaxy(null);
      setAiScopes([]);
      setViewMode("physical");
      setCurrentDirId("root");
      setFocusGraphNodeId(null);
      setActiveNodeId(null);
      setNavTab((snap.coreNodeIds ?? []).length > 0 ? "core" : "dirs");
      refreshPlaces();
      void loadSavedAiGalaxy(snap.workspaceId);
      showToast(
        `扫描完成（已存为独立存档）：${snap.stats.totalFiles} 个文件，${snap.stats.coreCount} 个核心`,
      );
    } catch (err) {
      if (!ac.signal.aborted) {
        showToast(`扫描失败：${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setLoading(false);
      setScanProgress(null);
    }
  };

  const openCachedArchive = async (archiveId: string) => {
    if (!archiveId || loading) return;
    setPickerOpen(false);
    setViewMenuOpen(false);
    setLegendOpen(false);
    setAiPlanModal(null);
    setLoading(true);
    try {
      const snap = await starMapApi.openCachedArchive(archiveId);
      setSnapshot(snap);
      setAiGalaxy(null);
      setAiScopes([]);
      setViewMode("physical");
      setCurrentDirId("root");
      setFocusGraphNodeId(null);
      setActiveNodeId(null);
      setNavTab((snap.coreNodeIds ?? []).length > 0 ? "core" : "dirs");
      refreshPlaces();
      void loadSavedAiGalaxy(snap.workspaceId);
      showToast(`已从缓存秒开：${snap.rootName}（${snap.stats.totalFiles} 个文件）`);
    } catch (err) {
      showToast(`读取缓存失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setLoading(false);
    }
  };

  const rebuildCurrentWorkspace = async () => {
    if (!snapshot || loading) return;
    scanAbortRef.current?.abort();
    const ac = new AbortController();
    scanAbortRef.current = ac;

    setViewMenuOpen(false);
    setAiPlanModal(null);
    setLoading(true);
    setScanProgress({
      phase: "scanning",
      percent: 4,
      scannedFiles: 0,
      scannedDirs: 1,
      currentPath: snapshot.rootPath,
      message: "正在重新扫描当前目录并重建存档…",
    });

    try {
      const snap = await starMapApi.rebuildWorkspaceStream(
        snapshot.workspaceId,
        (prog) => setScanProgress(prog),
        ac.signal,
      );
      setSnapshot(snap);
      setFocusGraphNodeId(null);
      setActiveNodeId(null);
      refreshPlaces();
      showToast(`目录已重建并更新缓存：${snap.stats.totalFiles} 个文件`);
    } catch (err) {
      if (!ac.signal.aborted) {
        showToast(`重建失败：${err instanceof Error ? err.message : String(err)}`);
      }
    } finally {
      setLoading(false);
      setScanProgress(null);
    }
  };

  const openPickerAt = (seedPath = "") => {
    setViewMenuOpen(false);
    setPickerSeedPath(seedPath || snapshot?.rootPath || "");
    setPickerOpen(true);
  };

  const openAiGalaxyPlanner = async (branchId: string) => {
    if (!snapshot || planLoading || aiBuilding) return;
    setPlanLoading(true);
    setViewMenuOpen(false);
    setModelMenuOpen(false);
    try {
      const plan = await starMapApi.planAiGalaxy(snapshot.workspaceId, branchId);
      setAiPlanModal(plan);
    } catch (err) {
      showToast(`预检失败：${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setPlanLoading(false);
    }
  };

  const startAiGalaxyBuild = async (plan: AIGalaxyPlan) => {
    if (!snapshot || aiBuilding || plan.tier === "red") return;
    aiBuildAbortRef.current?.abort();
    const ac = new AbortController();
    aiBuildAbortRef.current = ac;

    setAiPlanModal(null);
    setAiBuilding(true);
    setAiBuildProgress({
      stage: "prepare",
      percent: 3,
      completedFiles: plan.cachedFiles,
      totalFiles: plan.readableFiles,
      message: "正在准备文档正文骨架与语义缓存…",
    });

    try {
      const aiSnap = await starMapApi.buildAiGalaxyStream(
        snapshot.workspaceId,
        plan.branchId,
        (prog) => setAiBuildProgress(prog),
        selectedModelRoute,
        ac.signal,
      );
      setAiGalaxy(aiSnap);
      setViewMode("ai");
      setCurrentDirId("root");
      setFocusGraphNodeId(null);
      setActiveNodeId(null);
      setNavTab("dirs");
      void loadSavedAiGalaxy(snapshot.workspaceId, aiSnap.scopeBranchId);
      showToast(
        `✦ AI 星系已生成：${aiSnap.galaxyCount} 个主题星系 · ${aiSnap.edges.length} 条联系线（${aiSnap.modelUsed}）`,
      );
    } catch (err) {
      if (!ac.signal.aborted) {
        showToast(`AI 星系生成失败：${err instanceof Error ? err.message : String(err)}`);
      } else {
        showToast("已取消生成（已读完的文档语义卡片已保存在本地缓存）");
      }
    } finally {
      setAiBuilding(false);
      setAiBuildProgress(null);
    }
  };

  const switchViewMode = (mode: ViewMode) => {
    if (mode === viewMode) return;
    setViewMenuOpen(false);
    setModelMenuOpen(false);
    setFocusGraphNodeId(null);
    setActiveNodeId(null);
    if (mode === "ai") {
      if (!aiGalaxy) {
        void openAiGalaxyPlanner(currentOrganizeTarget.id);
        return;
      }
      setViewMode("ai");
      setCurrentDirId("root");
      setNavTab("dirs");
    } else {
      setViewMode("physical");
      setCurrentDirId("root");
    }
  };

  const locateInPhysicalMap = (nodeId: string) => {
    if (!snapshot) return;
    const physNode = (snapshot.nodes ?? []).find((n) => n.id === nodeId);
    if (!physNode) return;
    setViewMode("physical");
    setFocusGraphNodeId(null);
    setCurrentDirId(physNode.parentId || "root");
    setActiveNodeId(physNode.id);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        canvasRef.current?.focusNode(physNode.id);
      });
    });
  };

  const handlePatchNode = async (
    patch: {
      nodeId: string;
      displayTitle?: string;
      note?: string;
      starRole?: StarRole;
      roleReason?: string;
      aiIgnored?: boolean;
      pinState?: "pinned" | "none";
    },
    successMsg = "已保存（后续更新星系会保留你的修改）",
  ) => {
    if (!snapshot) return;
    const prevSnapshot = snapshot;
    const prevAiGalaxy = aiGalaxy;
    const nextPin = patch.pinState ?? "pinned";

    const applyLocalPatch = <T extends StarMapSnapshot>(cur: T): T => {
      const nextNodes = cur.nodes.map((n) => {
        if (n.id !== patch.nodeId) return n;
        return {
          ...n,
          displayTitle: patch.displayTitle !== undefined ? patch.displayTitle : n.displayTitle,
          note: patch.note !== undefined ? patch.note : n.note,
          starRole: patch.starRole !== undefined ? patch.starRole : n.starRole,
          roleReason: patch.roleReason !== undefined ? patch.roleReason : n.roleReason,
          aiIgnored: patch.aiIgnored !== undefined ? patch.aiIgnored : n.aiIgnored,
          pinState: nextPin,
        };
      });
      const coreNodeIds: string[] = [];
      const wasteNodeIds: string[] = [];
      for (const n of nextNodes) {
        if (n.kind === "file" && !n.hidden) {
          if (n.starRole === "core") coreNodeIds.push(n.id);
          else if (n.starRole === "waste") wasteNodeIds.push(n.id);
        }
      }
      return {
        ...cur,
        nodes: nextNodes,
        coreNodeIds,
        wasteNodeIds,
        stats: {
          ...cur.stats,
          coreCount: coreNodeIds.length,
          wasteCount: wasteNodeIds.length,
        },
      };
    };

    // Optimistic 0ms update on BOTH physical snapshot AND parallel AI Galaxy!
    if (nextPin !== "none") {
      setSnapshot((cur) => (cur ? applyLocalPatch(cur) : cur));
      setAiGalaxy((cur) => (cur ? applyLocalPatch(cur) : cur));
    }

    try {
      const snap = await starMapApi.patchOverlay({
        workspaceId: snapshot.workspaceId,
        ...patch,
        pinState: nextPin,
      });
      setSnapshot(snap);
      if (nextPin === "none") {
        // Restore auto state inside AI galaxy too if currently viewing it
        const restoredPhys = (snap.nodes ?? []).find((n) => n.id === patch.nodeId);
        if (restoredPhys) {
          setAiGalaxy((cur) =>
            cur
              ? applyLocalPatch({
                  ...cur,
                  nodes: cur.nodes.map((n) =>
                    n.id === patch.nodeId
                      ? { ...n, pinState: "ai_draft", starRole: restoredPhys.starRole, roleReason: restoredPhys.roleReason }
                      : n,
                  ),
                })
              : cur,
          );
        }
      }
      showToast(successMsg);
    } catch (err) {
      setSnapshot(prevSnapshot);
      setAiGalaxy(prevAiGalaxy);
      showToast(`保存失败：${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const dirBreadcrumbs = useMemo(() => {
    if (!activeSnapshot) return [] as Array<{ id: string; label: string }>;
    const chain: Array<{ id: string; label: string }> = [];
    const seen = new Set<string>();
    let curId = nodeMap.has(currentDirId) ? currentDirId : "root";
    while (curId && !seen.has(curId)) {
      seen.add(curId);
      const n = nodeMap.get(curId);
      if (!n) break;
      chain.push({
        id: n.id,
        label: n.id === "root" ? (viewMode === "ai" && aiGalaxy ? `✦ ${aiGalaxy.scopeName}` : activeSnapshot.rootName) : n.displayTitle || n.name,
      });
      if (n.id === "root") break;
      curId = n.parentId || "root";
    }
    if (chain.length === 0) {
      chain.push({ id: "root", label: activeSnapshot.rootName });
    }
    return chain.reverse();
  }, [activeSnapshot, viewMode, aiGalaxy, nodeMap, currentDirId]);

  const currentDirStats = useMemo(() => {
    if (!activeSnapshot) return { subDirs: 0, files: 0 };
    const effective = nodeMap.has(currentDirId) ? currentDirId : "root";
    let subDirs = 0;
    let files = 0;
    for (const n of activeSnapshot.nodes ?? []) {
      if (n.hidden) continue;
      const pKey = n.virtualParent && nodeMap.has(n.virtualParent) ? n.virtualParent : n.parentId;
      if (pKey !== effective) continue;
      if (n.kind === "file") {
        if (!coreOnly || n.starRole === "core") files++;
      } else {
        subDirs++;
      }
    }
    return { subDirs, files };
  }, [activeSnapshot, nodeMap, currentDirId, coreOnly]);

  const goParentDir = () => {
    if (dirBreadcrumbs.length <= 1) return;
    const parent = dirBreadcrumbs[dirBreadcrumbs.length - 2];
    setCurrentDirId(parent.id);
    setActiveNodeId(null);
  };

  const enterFocusGraph = (nodeId: string) => {
    const n = nodeMap.get(nodeId);
    if (!n || n.kind !== "file") return;
    setFocusGraphNodeId(nodeId);
    setActiveNodeId(nodeId);
  };

  const focusCenterNode = focusGraphNodeId ? (nodeMap.get(focusGraphNodeId) ?? null) : null;

  const jumpToNode = (nodeId: string, keepFocusMode = false) => {
    const target = nodeMap.get(nodeId);
    if (!target) return;
    if (target.kind === "directory" || target.kind === "virtual_group") {
      setFocusGraphNodeId(null);
      setCurrentDirId(target.id);
      setActiveNodeId(null);
      return;
    }
    if (keepFocusMode && focusGraphNodeId) {
      setActiveNodeId(target.id);
      window.requestAnimationFrame(() => canvasRef.current?.focusNode(target.id));
      return;
    }
    setFocusGraphNodeId(null);
    const parentContainer =
      target.virtualParent && nodeMap.has(target.virtualParent)
        ? target.virtualParent
        : target.parentId || "root";
    if (parentContainer !== currentDirId) {
      setCurrentDirId(parentContainer);
    }
    setActiveNodeId(target.id);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        canvasRef.current?.focusNode(target.id);
      });
    });
  };

  useEffect(() => {
    const onBackKey = (e: KeyboardEvent) => {
      if (e.key !== "Backspace" || pickerOpen || wasteModalOpen || aiPlanModal || focusGraphNodeId) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (dirBreadcrumbs.length > 1) {
        e.preventDefault();
        goParentDir();
      }
    };
    window.addEventListener("keydown", onBackKey);
    return () => window.removeEventListener("keydown", onBackKey);
  }, [dirBreadcrumbs, pickerOpen, wasteModalOpen, aiPlanModal, focusGraphNodeId]);

  const currentOrganizeTarget = useMemo(() => {
    if (activeNode?.kind === "directory") {
      return { id: activeNode.id, label: activeNode.displayTitle || activeNode.name };
    }
    const curDir = nodeMap.get(currentDirId);
    if (curDir && curDir.id !== "root") {
      return { id: curDir.id, label: curDir.displayTitle || curDir.name };
    }
    return { id: "root", label: snapshot?.rootName || "当前目录" };
  }, [activeNode, currentDirId, nodeMap, snapshot]);

  const displayCrumbs = useMemo(() => {
    if (dirBreadcrumbs.length <= 4) {
      return dirBreadcrumbs.map((b, i) => ({
        id: b.id,
        label: b.label,
        isEllipsis: false,
        isLast: i === dirBreadcrumbs.length - 1,
      }));
    }
    return [
      { id: dirBreadcrumbs[0].id, label: dirBreadcrumbs[0].label, isEllipsis: false, isLast: false },
      { id: dirBreadcrumbs[dirBreadcrumbs.length - 3].id, label: "…", isEllipsis: true, isLast: false },
      {
        id: dirBreadcrumbs[dirBreadcrumbs.length - 2].id,
        label: dirBreadcrumbs[dirBreadcrumbs.length - 2].label,
        isEllipsis: false,
        isLast: false,
      },
      {
        id: dirBreadcrumbs[dirBreadcrumbs.length - 1].id,
        label: dirBreadcrumbs[dirBreadcrumbs.length - 1].label,
        isEllipsis: false,
        isLast: true,
      },
    ];
  }, [dirBreadcrumbs]);

  return (
    <div
      className={`sm-root ${zenMode ? "is-zen" : ""}`}
      data-theme={hostTheme}
      data-canvas-theme={canvasTheme}
      onClick={() => {
        if (viewMenuOpen) setViewMenuOpen(false);
        if (modelMenuOpen) setModelMenuOpen(false);
        if (legendOpen) setLegendOpen(false);
        if (dirMenu) setDirMenu(null);
      }}
    >
      {/* Single Clean 44px Top Cockpit Bar (no second row, no floating top overlap!) */}
      {!zenMode && (
        <header className="sm-topbar">
          <div className="sm-top-left">
            <button
              type="button"
              className={`sm-brand ${snapshot ? "is-clickable" : ""}`}
              onClick={() => {
                if (!snapshot) return;
                setSnapshot(null);
                setAiGalaxy(null);
                setAiScopes([]);
                setViewMode("physical");
                setFocusGraphNodeId(null);
                setActiveNodeId(null);
                setSearchQuery("");
                setAiPlanModal(null);
                refreshPlaces();
              }}
              title={snapshot ? "返回首页（查看缓存存档或切换工作区）" : "天枢·星图 — 本地知识库双星图驾驶舱"}
            >
              <span className="sm-brand-dot" />
              <span>天枢·星图</span>
            </button>

            <button
              type="button"
              className="sm-folder-trigger"
              disabled={loading}
              onClick={() => openPickerAt()}
              title={snapshot ? `${snapshot.rootPath}（点击切换本地目录）` : "选择本地文件夹"}
            >
              <span className="sm-sym">⊞</span>
              <b>{loading ? "扫描中…" : snapshot ? snapshot.rootName : "选择文件夹"}</b>
              <span className="sm-folder-caret">▾</span>
            </button>

            {/* Parallel Dual Star-Map Switcher: Physical Directory vs Standalone AI Semantic Galaxy */}
            {snapshot && (
              <div className="sm-mode-switch" role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "physical"}
                  className={viewMode === "physical" ? "is-on" : ""}
                  onClick={() => switchViewMode("physical")}
                  title="第一套图：忠实映射硬盘物理文件夹（0 Token）"
                >
                  物理目录
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={viewMode === "ai"}
                  className={viewMode === "ai" ? "is-on is-ai" : ""}
                  onClick={() => switchViewMode("ai")}
                  title={
                    aiGalaxy
                      ? `第二套独立星图：AI 按内容脉络重塑的「${aiGalaxy.scopeName}」(${aiGalaxy.galaxyCount} 星系)`
                      : "点击预检并生成第二套独立并行的 AI 认知星系图"
                  }
                >
                  ✦ AI 星系
                  {aiGalaxy && <i className="sm-mode-dot" />}
                </button>
              </div>
            )}

            {/* Inline Path Breadcrumbs OR Focus-Graph Mode Banner */}
            {snapshot && focusGraphNodeId && focusCenterNode ? (
              <div className="sm-top-focus-pill">
                <span className="sm-focus-tag">◎ 关系聚焦</span>
                <span className="sm-focus-name" title={focusCenterNode.relPath}>
                  {focusCenterNode.displayTitle || focusCenterNode.name}
                </span>
                <div className="sm-mini-seg">
                  <button
                    type="button"
                    className={focusGraphDepth === 1 ? "is-on" : ""}
                    onClick={() => setFocusGraphDepth(1)}
                  >
                    1层
                  </button>
                  <button
                    type="button"
                    className={focusGraphDepth === 2 ? "is-on" : ""}
                    onClick={() => setFocusGraphDepth(2)}
                  >
                    2层
                  </button>
                </div>
                <button
                  type="button"
                  className="sm-btn sm-btn-xs sm-btn-primary"
                  onClick={() => setFocusGraphNodeId(null)}
                  title="退出关系聚焦，返回目录星盘 (Esc)"
                >
                  ✕ 退出
                </button>
              </div>
            ) : snapshot ? (
              <div className="sm-top-crumbs">
                {dirBreadcrumbs.length > 1 && (
                  <button
                    type="button"
                    className="sm-back-btn"
                    onClick={goParentDir}
                    title="返回上一级目录 (Backspace)"
                  >
                    ← 上一级
                  </button>
                )}
                <div className="sm-scope-crumbs" title={dirBreadcrumbs.map((b) => b.label).join(" / ")}>
                  {displayCrumbs.map((bc, idx) => (
                    <React.Fragment key={`${bc.id}-${idx}`}>
                      {idx > 0 && <span className="sm-crumb-sep">›</span>}
                      <button
                        type="button"
                        className={`sm-scope-crumb-btn ${bc.isLast ? "is-current" : ""}`}
                        onClick={() => {
                          setCurrentDirId(bc.id);
                          setActiveNodeId(null);
                        }}
                      >
                        {bc.label}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                <span className="sm-top-count">
                  {currentDirStats.subDirs > 0 ? `${currentDirStats.subDirs} 星系` : ""}
                  {currentDirStats.subDirs > 0 && currentDirStats.files > 0 ? " · " : ""}
                  {currentDirStats.files > 0 ? `${currentDirStats.files} 文件` : ""}
                </span>
                {viewMode === "ai" && aiGalaxy && aiScopes.length > 1 && (
                  <select
                    className="sm-scope-select"
                    value={aiGalaxy.scopeBranchId}
                    title="切换已生成的不同子目录 AI 星系存档"
                    onChange={(e) => {
                      setCurrentDirId("root");
                      setActiveNodeId(null);
                      void loadSavedAiGalaxy(snapshot.workspaceId, e.target.value);
                    }}
                  >
                    {aiScopes.map((sc) => (
                      <option key={sc.scopeBranchId} value={sc.scopeBranchId}>
                        {sc.scopeName} ({sc.galaxyCount}星系)
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : null}
          </div>

          {/* Right: Strictly 3 Primary Actions */}
          {snapshot ? (
            <div className="sm-top-right">
              <div className="sm-popover-anchor" onClick={(e) => e.stopPropagation()}>
                <div className="sm-split-btn">
                  <button
                    className="sm-btn sm-btn-primary sm-split-main"
                    type="button"
                    disabled={planLoading || aiBuilding || loading}
                    onClick={() =>
                      void openAiGalaxyPlanner(
                        viewMode === "ai" && aiGalaxy ? aiGalaxy.scopeBranchId : currentOrganizeTarget.id,
                      )
                    }
                    title={
                      viewMode === "ai" && aiGalaxy
                        ? `增量更新「${aiGalaxy.scopeName}」的 AI 认知星系（未改文件 0 Token 复用）· 模型：${activeModelLabel}`
                        : `为「${currentOrganizeTarget.label}」生成独立的 AI 认知星系图 · 模型：${activeModelLabel}`
                    }
                  >
                    {aiBuilding
                      ? "◌ 生成中…"
                      : planLoading
                        ? "检查中…"
                        : viewMode === "ai"
                          ? "↻ 更新星系"
                          : "✦ 生成 AI 星系"}
                  </button>
                  <button
                    className="sm-btn sm-btn-primary sm-split-caret"
                    type="button"
                    disabled={planLoading || aiBuilding || loading}
                    onClick={() => {
                      setViewMenuOpen(false);
                      setLegendOpen(false);
                      setModelMenuOpen((v) => {
                        const next = !v;
                        if (next) refreshStatus();
                        return next;
                      });
                    }}
                    title="选择生成 AI 星系使用的模型"
                  >
                    ▾
                  </button>
                </div>

                {modelMenuOpen && (
                  <div className="sm-popover sm-model-popover">
                    <div className="sm-model-head">
                      <span className="sm-pop-title">AI 星系所用模型</span>
                      <button type="button" className="sm-link-btn" onClick={refreshStatus}>
                        刷新
                      </button>
                    </div>
                    <div className="sm-model-list">
                      <button
                        type="button"
                        className={`sm-model-item ${!selectedModelKey ? "is-on" : ""}`}
                        onClick={() => selectModelKey("")}
                      >
                        <span className="sm-model-check">{!selectedModelKey ? "✓" : ""}</span>
                        <span className="sm-model-body">
                          <b>跟随 DSH 默认</b>
                          <small>
                            {status?.defaultRoute
                              ? `${status.defaultRoute.provider} / ${status.defaultRoute.model}`
                              : status?.llmAvailable
                                ? status.modelRoute
                                : "本地规则"}
                          </small>
                        </span>
                      </button>
                      {(status?.models ?? []).map((m) => {
                        const key = `${m.provider}::${m.model}`;
                        const active = selectedModelKey === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`sm-model-item ${active ? "is-on" : ""}`}
                            onClick={() => selectModelKey(key)}
                          >
                            <span className="sm-model-check">{active ? "✓" : ""}</span>
                            <span className="sm-model-body">
                              <b>{m.model}</b>
                              <small>{m.provider}</small>
                            </span>
                          </button>
                        );
                      })}
                      {(status?.models ?? []).length === 0 && (
                        <div className="sm-model-empty">未读取到宿主模型列表</div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              <div className="sm-popover-anchor" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className={`sm-btn ${viewMenuOpen || viewFilterCount > 0 ? "sm-btn-active" : ""}`}
                  onClick={() => {
                    setModelMenuOpen(false);
                    setLegendOpen(false);
                    setViewMenuOpen((v) => !v);
                  }}
                >
                  ⚙ 视图{viewFilterCount > 0 ? ` (${viewFilterCount})` : ""} ▾
                </button>

                {viewMenuOpen && (
                  <div className="sm-popover">
                    <div className="sm-pop-sec">
                      <div className="sm-pop-title">画布显示</div>
                      <label className="sm-pop-check">
                        <input
                          type="checkbox"
                          checked={showLabels}
                          onChange={(e) => setShowLabels(e.target.checked)}
                        />
                        <span>显示目录与文件文字</span>
                      </label>
                      <label className="sm-pop-check">
                        <input
                          type="checkbox"
                          checked={coreOnly}
                          onChange={(e) => setCoreOnly(e.target.checked)}
                        />
                        <span>只看核心文件</span>
                      </label>
                      {hostTheme === "light" && (
                        <label className="sm-pop-check">
                          <input
                            type="checkbox"
                            checked={forceDarkCanvas}
                            onChange={(e) => setForceDarkCanvas(e.target.checked)}
                          />
                          <span>始终使用深空暗底</span>
                        </label>
                      )}
                    </div>

                    <div className="sm-pop-sec">
                      <div className="sm-pop-title">关系连线筛选</div>
                      <div className="sm-hud-chips">
                        <button
                          type="button"
                          className={`sm-hud-chip ${edgeFilter.has("evolution") ? "is-on" : ""}`}
                          onClick={() => toggleEdgeKind(["evolution"])}
                        >
                          <i style={{ background: "#ffd166" }} /> 演进 ({edgeCounts.evolution})
                        </button>
                        <button
                          type="button"
                          className={`sm-hud-chip ${edgeFilter.has("reference") ? "is-on" : ""}`}
                          onClick={() => toggleEdgeKind(["reference"])}
                        >
                          <i style={{ background: "#6ce8ff" }} /> 引用 ({edgeCounts.reference})
                        </button>
                        <button
                          type="button"
                          className={`sm-hud-chip ${edgeFilter.has("input_for") ? "is-on" : ""}`}
                          onClick={() => toggleEdgeKind(["input_for", "companion"])}
                        >
                          <i style={{ background: "#c4a1ff" }} /> 关联 ({edgeCounts.semantic})
                        </button>
                      </div>
                    </div>

                    <div className="sm-pop-sec">
                      <div className="sm-pop-title">工作区维护</div>
                      <button
                        type="button"
                        className="sm-btn sm-btn-xs"
                        style={{ width: "100%", justifyContent: "flex-start" }}
                        disabled={loading}
                        onClick={() => void rebuildCurrentWorkspace()}
                      >
                        ↻ 重新扫描当前目录并刷新缓存
                      </button>
                    </div>

                    <div className="sm-pop-foot">
                      <i className={status?.llmAvailable ? "is-online" : ""} />
                      <span>{activeModelLabel}</span>
                    </div>
                  </div>
                )}
              </div>

              <button
                className="sm-btn sm-btn-magic"
                type="button"
                onClick={() => {
                  setViewMenuOpen(false);
                  setModelMenuOpen(false);
                  setLegendOpen(false);
                  setZenMode(true);
                }}
                title="隐藏全部界面，纯净欣赏文件星空 (Esc 退出)"
              >
                ✦ 纯净星空
              </button>
            </div>
          ) : (
            <div className="sm-popover-anchor" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="sm-btn sm-status-trigger"
                onClick={() => {
                  setModelMenuOpen((v) => {
                    const next = !v;
                    if (next) refreshStatus();
                    return next;
                  });
                }}
                title="选择 AI 星系使用的模型"
              >
                <i className={`sm-status-dot ${status?.llmAvailable ? "is-online" : ""}`} />
                <span>{activeModelLabel}</span>
                <span className="sm-folder-caret">▾</span>
              </button>

              {modelMenuOpen && (
                <div className="sm-popover sm-model-popover">
                  <div className="sm-model-head">
                    <span className="sm-pop-title">AI 星系所用模型</span>
                    <button type="button" className="sm-link-btn" onClick={refreshStatus}>
                      刷新
                    </button>
                  </div>
                  <div className="sm-model-list">
                    <button
                      type="button"
                      className={`sm-model-item ${!selectedModelKey ? "is-on" : ""}`}
                      onClick={() => selectModelKey("")}
                    >
                      <span className="sm-model-check">{!selectedModelKey ? "✓" : ""}</span>
                      <span className="sm-model-body">
                        <b>跟随 DSH 默认</b>
                        <small>
                          {status?.defaultRoute
                            ? `${status.defaultRoute.provider} / ${status.defaultRoute.model}`
                            : status?.llmAvailable
                              ? status.modelRoute
                              : "本地规则"}
                        </small>
                      </span>
                    </button>
                    {(status?.models ?? []).map((m) => {
                      const key = `${m.provider}::${m.model}`;
                      const active = selectedModelKey === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`sm-model-item ${active ? "is-on" : ""}`}
                          onClick={() => selectModelKey(key)}
                        >
                          <span className="sm-model-check">{active ? "✓" : ""}</span>
                          <span className="sm-model-body">
                            <b>{m.model}</b>
                            <small>{m.provider}</small>
                          </span>
                        </button>
                      );
                    })}
                    {(status?.models ?? []).length === 0 && (
                      <div className="sm-model-empty">未读取到宿主模型列表</div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </header>
      )}

      {/* Main Stage */}
      <div className="sm-stage">
        {!snapshot ? (
          <div className="sm-empty">
            <div className="sm-empty-code">TIANSHU</div>
            <h2>天枢·星图</h2>
            <p>选择本地文件夹，展开物理目录与 AI 认知双星图</p>

            <button
              type="button"
              className="sm-btn sm-btn-primary sm-btn-lg"
              disabled={loading}
              onClick={() => openPickerAt()}
            >
              ⊞ 选择文件夹
            </button>

            {places && (places.recent ?? []).length > 0 && (
              <div className="sm-quick-deck" style={{ maxWidth: 640 }}>
                <div className="sm-quick-block">
                  <div className="sm-quick-label">缓存存档</div>
                  <div className="sm-quick-cards">
                    {(places.recent ?? []).slice(0, 3).map((r) => (
                      <button
                        key={r.archiveId || `${r.path}-${r.lastOpenedAt}`}
                        type="button"
                        className="sm-quick-card"
                        title={r.path}
                        onClick={() => void openCachedArchive(r.archiveId)}
                      >
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                          <b>{r.name}</b>
                          <small style={{ color: "var(--sm-cyan)", fontFamily: "ui-monospace, Consolas, monospace" }}>
                            {formatArchiveTime(r.lastOpenedAt)}
                          </small>
                        </div>
                        <small>{r.fileCount} 个文件 · ★ {r.coreCount} 核心</small>
                        <small style={{ color: "var(--sm-text-dim)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {r.path}
                        </small>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Canvas Area — all canvas overlays stay cleanly bounded away from the Right Inspector! */}
            <div className="sm-canvas-area">
              <StarCanvas
                ref={canvasRef}
                snapshot={activeSnapshot!}
                currentDirId={currentDirId}
                focusGraphNodeId={focusGraphNodeId}
                focusGraphDepth={focusGraphDepth}
                canvasTheme={canvasTheme}
                selectedIds={activeSelectionSet}
                activeNodeId={activeNodeId}
                coreOnly={coreOnly}
                edgeFilter={edgeFilter}
                selectMode={false}
                showLabels={showLabels}
                zenMode={zenMode}
                onSectorsComputed={setSectors}
                onZoomChange={setZoomPercent}
                onEnterDir={(dirId) => {
                  setDirMenu(null);
                  setFocusGraphNodeId(null);
                  setCurrentDirId(dirId);
                  setActiveNodeId(null);
                }}
                onContextGalaxy={(dirId, x, y) => {
                  setViewMenuOpen(false);
                  setModelMenuOpen(false);
                  setLegendOpen(false);
                  setDirMenu({ dirId, x, y });
                }}
                onFocusGraphNode={(nodeId) => enterFocusGraph(nodeId)}
                onSelectNode={(id) => {
                  setActiveNodeId(id);
                }}
                onBoxSelect={() => {}}
              />

              {/* Zen Mode Exit Pill */}
              {zenMode && (
                <button
                  type="button"
                  className="sm-zen-exit"
                  onClick={() => setZenMode(false)}
                  title="按 Esc 也可退出"
                >
                  退出纯净星空
                </button>
              )}

              {/* Top-Left Unified 3-Tab Nav Panel (Core / Directories / Waste — zero duplicate buttons!) */}
              {!zenMode &&
                (navOpen ? (
                  <aside className="sm-nav">
                    <div className="sm-nav-tabs">
                      <button
                        type="button"
                        className={`sm-nav-tab ${navTab === "core" ? "is-on is-core" : ""}`}
                        onClick={() => setNavTab("core")}
                      >
                        ★ 核心 <em>{coreNodes.length}</em>
                      </button>
                      <button
                        type="button"
                        className={`sm-nav-tab ${navTab === "dirs" ? "is-on" : ""}`}
                        onClick={() => setNavTab("dirs")}
                      >
                        {viewMode === "ai" ? "星系" : "目录"} <em>{sectors.length}</em>
                      </button>
                      <button
                        type="button"
                        className={`sm-nav-tab ${navTab === "waste" ? "is-on" : ""}`}
                        onClick={() => setNavTab("waste")}
                      >
                        冗余 <em>{wasteNodes.length}</em>
                      </button>
                      <button
                        type="button"
                        className="sm-nav-collapse"
                        onClick={() => setNavOpen(false)}
                        title="收起导航面板，留出更大星空视野"
                      >
                        ‹
                      </button>
                    </div>

                    <div className="sm-nav-search">
                      <span className="sm-nav-search-icon">⌕</span>
                      <input
                        ref={searchInputRef}
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="搜索文件或星系…"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          className="sm-nav-search-clear"
                          onClick={() => setSearchQuery("")}
                          title="清空搜索"
                        >
                          ✕
                        </button>
                      )}
                    </div>

                    {searchQuery.trim() ? (
                      <div className="sm-nav-body">
                        <div className="sm-nav-scope-row">
                          <span>搜索结果 ({searchResults.length})</span>
                          <button type="button" className="sm-link-btn" onClick={() => setSearchQuery("")}>
                            返回列表
                          </button>
                        </div>
                        {searchResults.length === 0 ? (
                          <div className="sm-hud-empty">未找到匹配的文件或星系</div>
                        ) : (
                          <div className="sm-hud-list">
                            {searchResults.map((hit) => (
                              <button
                                key={hit.id}
                                type="button"
                                className={`sm-nav-item ${activeNodeId === hit.id ? "is-active" : ""}`}
                                title={hit.relPath}
                                onClick={() => {
                                  jumpToNode(hit.id);
                                  setSearchQuery("");
                                }}
                              >
                                <span className="sm-nav-star">
                                  {hit.kind === "directory" ? "✦" : hit.starRole === "core" ? "★" : "•"}
                                </span>
                                <div className="sm-nav-item-text">
                                  <b>{hit.displayTitle || hit.name}</b>
                                  <small>{hit.summary || hit.relPath}</small>
                                </div>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="sm-nav-body">
                        {currentDirId !== "root" && (navTab === "core" || navTab === "waste") && (
                          <div className="sm-nav-scope-row">
                            <span>范围：{navScopeOnly ? "当前目录" : "全库"}</span>
                            <button
                              type="button"
                              className="sm-link-btn"
                              onClick={() => setNavScopeOnly((v) => !v)}
                            >
                              {navScopeOnly ? "看全库" : "只看当前"}
                            </button>
                          </div>
                        )}

                        {navTab === "core" && (
                          <>
                            {coreNodes.length === 0 ? (
                              <div className="sm-hud-empty">
                                {navScopeOnly && currentDirId !== "root" ? "当前范围内暂无核心文件" : "暂无核心文件"}
                              </div>
                            ) : (
                              <div className="sm-hud-list">
                                {coreNodes.map((cn) => (
                                  <button
                                    key={cn.id}
                                    type="button"
                                    className={`sm-nav-item ${activeNodeId === cn.id ? "is-active" : ""}`}
                                    title={cn.roleReason || cn.relPath}
                                    onClick={() => jumpToNode(cn.id)}
                                  >
                                    <span className="sm-nav-star">★</span>
                                    <div className="sm-nav-item-text">
                                      <b>{cn.displayTitle || cn.name}</b>
                                      <small>{cn.summary || cn.roleReason || cn.relPath}</small>
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}

                        {navTab === "dirs" && (
                          <>
                            {sectors.length === 0 ? (
                              <div className="sm-hud-empty">
                                {viewMode === "ai" ? "当前星系内" : "无子目录"} · {currentDirStats.files} 个文件
                                {dirBreadcrumbs.length > 1 && (
                                  <button
                                    type="button"
                                    className="sm-btn sm-btn-xs"
                                    style={{ marginTop: 8, width: "100%" }}
                                    onClick={goParentDir}
                                  >
                                    ← 上一级
                                  </button>
                                )}
                              </div>
                            ) : (
                              <div className="sm-hud-list">
                                {sectors.map((sec) => (
                                  <div
                                    key={sec.key}
                                    className={`sm-dir-row ${sec.aiIgnored ? "is-ignored" : ""}`}
                                    onContextMenu={(e) => {
                                      e.preventDefault();
                                      setViewMenuOpen(false);
                                      setModelMenuOpen(false);
                                      setLegendOpen(false);
                                      setDirMenu({ dirId: sec.id, x: e.clientX, y: e.clientY });
                                    }}
                                  >
                                    <button
                                      type="button"
                                      className="sm-hud-link"
                                      title={
                                        viewMode === "physical" && sec.kind === "directory"
                                          ? `${sec.title}（右键可设置 AI 忽略）`
                                          : sec.summary || sec.title
                                      }
                                      onClick={() => {
                                        setDirMenu(null);
                                        setFocusGraphNodeId(null);
                                        setCurrentDirId(sec.id);
                                        setActiveNodeId(null);
                                      }}
                                    >
                                      <i style={{ background: sec.color }} />
                                      <div className="sm-hud-link-text">
                                        <span>{sec.kind === "virtual_group" ? `✦ ${sec.title}` : sec.title}</span>
                                        {viewMode === "ai" && sec.summary && <small>{sec.summary}</small>}
                                      </div>
                                      {sec.aiIgnored && <em className="sm-dir-ignored-tag">已忽略</em>}
                                      <b>{sec.count}</b>
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </>
                        )}

                        {navTab === "waste" && (
                          <>
                            {wasteNodes.length === 0 ? (
                              <div className="sm-hud-empty">
                                {navScopeOnly && currentDirId !== "root" ? "当前范围内暂无冗余文件" : "暂无冗余文件"}
                              </div>
                            ) : (
                              <div className="sm-hud-list">
                                {wasteNodes.slice(0, 40).map((w) => (
                                  <button
                                    key={w.id}
                                    type="button"
                                    className="sm-hud-waste-item"
                                    title={w.relPath}
                                    onClick={() => jumpToNode(w.id)}
                                  >
                                    <span>{w.displayTitle || w.name}</span>
                                    <small>{w.roleReason || w.relPath}</small>
                                  </button>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {!searchQuery.trim() && navTab === "waste" && wasteNodes.length > 10 && (
                      <div className="sm-nav-foot">
                        <button
                          type="button"
                          className="sm-btn"
                          style={{ width: "100%" }}
                          onClick={() => setWasteModalOpen(true)}
                        >
                          打开完整筛查列表 ({wasteNodes.length}) ›
                        </button>
                      </div>
                    )}
                  </aside>
                ) : (
                  <button
                    type="button"
                    className="sm-nav-pill"
                    onClick={() => setNavOpen(true)}
                    title="展开核心/目录/冗余导航"
                  >
                    <span>☰ 导航</span>
                    <em>★{coreNodes.length}</em>
                    <small>{sectors.length} 星系</small>
                  </button>
                ))}

              {/* Bottom-Right Compact Map Tool Dock (Zoom -/100%/+, Fit, Legend) */}
              {!zenMode && (
                <div className="sm-dock" onClick={(e) => e.stopPropagation()}>
                  {legendOpen && (
                    <div className="sm-legend-pop">
                      <div className="sm-pop-title">图例与快捷键</div>
                      <div className="sm-legend-dots">
                        <span>
                          <i style={{ background: "#ffd479", boxShadow: "0 0 6px #ffd479" }} /> 核心文件
                        </span>
                        <span>
                          <i style={{ background: "#5ce1ff" }} /> 文档
                        </span>
                        <span>
                          <i style={{ background: "#84baff" }} /> 代码
                        </span>
                        <span>
                          <i style={{ background: "#c29eff" }} /> 配置
                        </span>
                      </div>
                      <ul className="sm-legend-tips">
                        <li><b>单击星云</b>：进入子目录或主题星系</li>
                        <li><b>右键星云</b>：设置 AI 忽略或快捷操作</li>
                        <li><b>单击星点</b>：查看详情与关联文件</li>
                        <li><b>双击星点</b>：聚焦它的全部关系网</li>
                        <li><b>Backspace / Esc</b>：返回上一级 / 退出聚焦</li>
                      </ul>
                    </div>
                  )}

                  <div className="sm-dock-group">
                    <button
                      type="button"
                      className="sm-dock-btn sm-dock-icon"
                      onClick={() => canvasRef.current?.zoomBy(0.8)}
                      title="缩小画布"
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="sm-dock-btn sm-dock-zoom"
                      onClick={() => canvasRef.current?.resetView()}
                      title="点击重置并适配画布视角"
                    >
                      {zoomPercent}%
                    </button>
                    <button
                      type="button"
                      className="sm-dock-btn sm-dock-icon"
                      onClick={() => canvasRef.current?.zoomBy(1.25)}
                      title="放大画布"
                    >
                      +
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`sm-dock-btn ${legendOpen ? "is-on" : ""}`}
                    onClick={() => {
                      setViewMenuOpen(false);
                      setLegendOpen((v) => !v);
                    }}
                    title="星点图例与快捷键说明"
                  >
                    ?
                  </button>
                </div>
              )}
            </div>

            {/* Right Clean Details Drawer — slides open when clicking any file star */}
            {!zenMode && activeNode && (
              <aside className="sm-inspector">
                <div className="sm-inspector-head">
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                    <div className="sm-inspector-kind" style={{ marginBottom: 0 }}>
                      {activeNode.kind === "file"
                        ? activeNode.starRole === "core"
                          ? "★ 核心文件"
                          : activeNode.starRole === "waste"
                            ? "旧版 / 冗余"
                            : "普通文件"
                        : "目录分组"}
                      {activeNode.roleLabel ? ` · ${activeNode.roleLabel}` : ""}
                    </div>
                    <button
                      type="button"
                      className="sm-btn sm-btn-xs"
                      onClick={() => setActiveNodeId(null)}
                      title="关闭右侧面板"
                    >
                      ✕
                    </button>
                  </div>
                  <h3 className="sm-inspector-title" style={{ marginTop: 6 }}>
                    {activeNode.displayTitle || activeNode.name}
                  </h3>
                  <div className="sm-inspector-path-row">
                    <p className="sm-inspector-sub" title={activeNode.absPath || activeNode.relPath}>
                      {activeNode.relPath || activeNode.name}
                    </p>
                    <button
                      type="button"
                      className="sm-link-btn"
                      onClick={() => {
                        const target = activeNode.absPath || activeNode.relPath || activeNode.name;
                        void navigator.clipboard?.writeText(target);
                        showToast("已复制文件路径");
                      }}
                      title="复制绝对路径到剪贴板"
                    >
                      复制
                    </button>
                  </div>
                  {activeNode.kind === "file" && (
                    <div className="sm-inspector-meta">
                      <span>{formatFileSize(activeNode.size)}</span>
                      {activeNode.modTimeUnix > 0 && <span>更新于 {formatShortDate(activeNode.modTimeUnix)}</span>}
                      {activeNode.sector && <span>{activeNode.sector}</span>}
                      {viewMode === "ai" && (
                        <button
                          type="button"
                          className="sm-link-btn"
                          onClick={() => locateInPhysicalMap(activeNode.id)}
                          title="切换到物理目录视图并高亮此文件"
                        >
                          ⌖ 定位到物理目录
                        </button>
                      )}
                    </div>
                  )}
                </div>

                <div className="sm-inspector-body">
                  {/* 1. Primary Action */}
                  {activeNode.kind === "file" ? (
                    focusGraphNodeId === activeNode.id ? (
                      <button
                        type="button"
                        className="sm-btn sm-btn-active"
                        style={{ width: "100%" }}
                        onClick={() => setFocusGraphNodeId(null)}
                      >
                        ✕ 退出聚焦
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="sm-btn sm-btn-magic"
                        style={{ width: "100%" }}
                        disabled={activeEdges.length === 0}
                        onClick={() => enterFocusGraph(activeNode.id)}
                        title={
                          activeEdges.length === 0
                            ? "暂未检测到关联连线，可先点「生成 AI 星系」挖掘语义关联"
                            : "隐藏所有无关节点和目录，仅展开此节点涉及的全部连线"
                        }
                      >
                        {activeEdges.length === 0 ? "◎ 无连线" : `◎ 聚焦关系 (${activeEdges.length})`}
                      </button>
                    )
                  ) : viewMode === "physical" ? (
                    <button
                      type="button"
                      className="sm-btn sm-btn-primary"
                      disabled={planLoading || aiBuilding}
                      onClick={() => void openAiGalaxyPlanner(activeNode.id)}
                    >
                      {aiBuilding ? "◌ 正在生成…" : "✦ 为此目录生成 AI 星系"}
                    </button>
                  ) : null}

                  {/* 2. Summary & Reason (Reading-first!) */}
                  {(activeNode.summary || activeNode.roleReason || activeNode.evidence) && (
                    <div className="sm-section">
                      <span className="sm-section-title">说明</span>
                      <div className="sm-box">
                        {activeNode.summary && <div>{activeNode.summary}</div>}
                        {activeNode.roleReason && (
                          <div style={{ marginTop: activeNode.summary ? 6 : 0, color: "var(--sm-amber)" }}>
                            判断依据：{activeNode.roleReason}
                          </div>
                        )}
                        {activeNode.evidence && (
                          <div style={{ marginTop: 4, color: "var(--sm-text-muted)", fontSize: 11.5 }}>
                            原文摘录：{activeNode.evidence}
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* 3. Related Files (Immediately readable right below summary!) */}
                  {activeEdges.length > 0 && (
                    <div className="sm-section">
                      <span className="sm-section-title">关联的文件 ({activeEdges.length})</span>
                      <div className="sm-rel-list">
                        {activeEdges.map((ed: StarEdge) => {
                          const isOut = ed.sourceId === activeNode.id;
                          const otherId = isOut ? ed.targetId : ed.sourceId;
                          const other = nodeMap.get(otherId);
                          if (!other) return null;
                          return (
                            <button
                              key={ed.id}
                              type="button"
                              className="sm-rel-item"
                              onClick={() => jumpToNode(other.id, Boolean(focusGraphNodeId))}
                            >
                              <b>
                                {isOut ? `→ [${ed.label}] ` : `← [${ed.label}] `}
                                {other.displayTitle || other.name}
                              </b>
                              <small>{ed.reason}</small>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 4. Document Outline & Excerpt */}
                  {((activeNode.outline && activeNode.outline.length > 0) || activeNode.excerpt) && (
                    <div className="sm-section">
                      <span className="sm-section-title">内容预览</span>
                      <div className="sm-box sm-box-muted">
                        {activeNode.outline && activeNode.outline.length > 0 && (
                          <div className="sm-outline-list" style={{ marginBottom: activeNode.excerpt ? 8 : 0 }}>
                            {activeNode.outline.slice(0, 7).map((o, idx) => (
                              <div
                                key={idx}
                                className="sm-outline-item"
                                style={{ paddingLeft: Math.max(0, (o.level - 1) * 10) }}
                              >
                                • {o.title}
                              </div>
                            ))}
                          </div>
                        )}
                        {activeNode.excerpt && <div>{activeNode.excerpt}</div>}
                      </div>
                    </div>
                  )}

                  {/* 5. Older Versions Folded Here */}
                  {activeNode.versions && activeNode.versions.length > 0 && (
                    <div className="sm-section">
                      <span className="sm-section-title">同系列旧版本 ({activeNode.versions.length})</span>
                      <div className="sm-rel-list">
                        {activeNode.versions.map((v) => (
                          <div key={v.nodeId} className="sm-box sm-box-muted">
                            <b style={{ color: "var(--sm-text)" }}>{v.name}</b>
                            <div style={{ fontSize: 11.5, marginTop: 2 }}>{v.reason}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 6. Secondary Adjustments: Role Classification & Human Note */}
                  {activeNode.kind === "file" && (
                    <div className="sm-section">
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <span className="sm-section-title">文件分类</span>
                        {activeNode.pinState === "pinned" && (
                          <button
                            type="button"
                            className="sm-link-btn"
                            onClick={() =>
                              void handlePatchNode(
                                { nodeId: activeNode.id, pinState: "none" },
                                "已恢复系统自动判断",
                              )
                            }
                          >
                            恢复自动判断
                          </button>
                        )}
                      </div>
                      <div className="sm-segmented">
                        <button
                          type="button"
                          className={activeNode.starRole === "core" ? "is-active is-core" : ""}
                          onClick={() => {
                            if (activeNode.starRole === "core") return;
                            void handlePatchNode(
                              { nodeId: activeNode.id, starRole: "core", roleReason: "你手动标记为核心文件" },
                              "已实时标记为核心文件",
                            );
                          }}
                        >
                          {activeNode.starRole === "core" ? "✓ ★ 核心" : "★ 设为核心"}
                        </button>
                        <button
                          type="button"
                          className={activeNode.starRole === "normal" ? "is-active" : ""}
                          onClick={() => {
                            if (activeNode.starRole === "normal") return;
                            void handlePatchNode(
                              { nodeId: activeNode.id, starRole: "normal", roleReason: "你手动设为普通文件" },
                              "已实时改为普通文件",
                            );
                          }}
                        >
                          {activeNode.starRole === "normal" ? "✓ 普通" : "设为普通"}
                        </button>
                        <button
                          type="button"
                          className={activeNode.starRole === "waste" ? "is-active is-waste" : ""}
                          onClick={() => {
                            if (activeNode.starRole === "waste") return;
                            void handlePatchNode(
                              { nodeId: activeNode.id, starRole: "waste", roleReason: "你手动归入旧版与冗余" },
                              "已实时移入旧版与冗余",
                            );
                          }}
                        >
                          {activeNode.starRole === "waste" ? "✓ 冗余" : "移入冗余"}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Collapsible Human Note — keeps drawer crisp until needed */}
                  <div className="sm-section">
                    <button
                      type="button"
                      className="sm-note-toggle"
                      onClick={() => setNoteOpen((v) => !v)}
                    >
                      <span>✎ 别名与备注</span>
                      <span>{noteOpen ? "▾" : "▸"}</span>
                    </button>
                    {noteOpen && (
                      <div className="sm-field-row">
                        <input
                          className="sm-input"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          placeholder="自定义标题"
                        />
                        <textarea
                          className="sm-textarea"
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder="添加备注"
                        />
                        <button
                          type="button"
                          className="sm-btn"
                          onClick={() =>
                            void handlePatchNode(
                              { nodeId: activeNode.id, displayTitle: editTitle, note: editNote },
                              "备注已保存",
                            )
                          }
                        >
                          保存备注
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </aside>
            )}
          </>
        )}

        {/* Live Radar Scan Progress Overlay */}
        {loading && scanProgress && (
          <div className="sm-scan-overlay">
            <div className="sm-scan-card">
              <div className="sm-scan-main">
                <div className="sm-scan-radar">
                  <div className="sm-scan-ring" />
                  <div className="sm-scan-sweep" />
                  <div className="sm-scan-pct">{scanProgress.percent}%</div>
                </div>
                <div className="sm-scan-info">
                  <div className="sm-scan-code">正在扫描本地目录</div>
                  <h3>{scanProgress.message}</h3>
                  <div className="sm-scan-bar">
                    <i style={{ width: `${Math.max(4, scanProgress.percent)}%` }} />
                  </div>
                  <div className="sm-scan-metrics">
                    <span>已扫描文件 <b>{scanProgress.scannedFiles}</b></span>
                    <span>已扫描目录 <b>{scanProgress.scannedDirs}</b></span>
                  </div>
                  {scanProgress.currentPath && (
                    <div className="sm-scan-path" title={scanProgress.currentPath}>
                      {scanProgress.currentPath}
                    </div>
                  )}
                </div>
              </div>
              <div className="sm-scan-foot">
                <button
                  type="button"
                  className="sm-btn sm-btn-xs"
                  onClick={() => scanAbortRef.current?.abort()}
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Live 4-Stage AI Galaxy Build Progress Overlay */}
        {aiBuilding && aiBuildProgress && (
          <div className="sm-scan-overlay">
            <div className="sm-scan-card sm-ai-build-card">
              <div className="sm-scan-main">
                <div className="sm-scan-radar">
                  <div className="sm-scan-ring" />
                  <div className="sm-scan-sweep" />
                  <div className="sm-scan-pct">{aiBuildProgress.percent}%</div>
                </div>
                <div className="sm-scan-info">
                  <div className="sm-scan-code">
                    模型 · {aiBuildProgress.modelUsed || activeModelLabel}
                  </div>
                  <h3>{aiBuildProgress.message}</h3>
                  <div className="sm-ai-steps">
                    <span className={aiBuildProgress.stage === "map" ? "is-cur" : ["induct", "assign", "verify", "relations", "commit", "done"].includes(aiBuildProgress.stage) ? "is-done" : ""}>
                      1. 精读
                    </span>
                    <span className={aiBuildProgress.stage === "induct" || aiBuildProgress.stage === "assign" ? "is-cur" : ["verify", "relations", "commit", "done"].includes(aiBuildProgress.stage) ? "is-done" : ""}>
                      2. 归类
                    </span>
                    <span className={aiBuildProgress.stage === "verify" ? "is-cur" : ["relations", "commit", "done"].includes(aiBuildProgress.stage) ? "is-done" : ""}>
                      3. 审计
                    </span>
                    <span className={aiBuildProgress.stage === "relations" || aiBuildProgress.stage === "commit" ? "is-cur" : aiBuildProgress.stage === "done" ? "is-done" : ""}>
                      4. 联系网
                    </span>
                  </div>
                  <div className="sm-scan-bar">
                    <i style={{ width: `${Math.max(4, aiBuildProgress.percent)}%` }} />
                  </div>
                  <div className="sm-scan-metrics">
                    <span>已理解文档 <b>{aiBuildProgress.completedFiles} / {aiBuildProgress.totalFiles}</b></span>
                    {aiBuildProgress.currentGalaxy && (
                      <span>当前星系 <b>{aiBuildProgress.currentGalaxy}</b></span>
                    )}
                  </div>
                </div>
              </div>
              <div className="sm-scan-foot">
                <button
                  type="button"
                  className="sm-btn sm-btn-xs"
                  onClick={() => aiBuildAbortRef.current?.abort()}
                >
                  取消
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Pre-flight Confirmation Modal (Green / Yellow / Red Tier) */}
        {aiPlanModal && (
          <div className="sm-modal-mask" onClick={() => setAiPlanModal(null)}>
            <div className="sm-modal sm-plan-modal" onClick={(e) => e.stopPropagation()}>
              <header>
                <span>✦ 生成 AI 认知星系 · {aiPlanModal.branchName}</span>
                <button type="button" className="sm-btn sm-btn-xs" onClick={() => setAiPlanModal(null)}>
                  ✕
                </button>
              </header>
              <div className="sm-plan-body">
                <div className="sm-plan-grid">
                  <div className="sm-plan-stat">
                    <span>目录总文件</span>
                    <b>{aiPlanModal.totalFiles}</b>
                  </div>
                  <div className="sm-plan-stat">
                    <span>本次需精读</span>
                    <b>{aiPlanModal.needAnalyzeFiles}</b>
                    <small>{aiPlanModal.estimatedBatches > 0 ? `约 ${aiPlanModal.estimatedBatches} 批` : "免重复读"}</small>
                  </div>
                  <div className="sm-plan-stat">
                    <span>本地缓存复用</span>
                    <b style={{ color: "var(--sm-green)" }}>{aiPlanModal.cachedFiles}</b>
                    <small>0 Token</small>
                  </div>
                  <div className="sm-plan-stat">
                    <span>仅元数据 / 大文档抽样</span>
                    <b>{aiPlanModal.binaryFiles} / {aiPlanModal.largeDocFiles}</b>
                    <small>不全文传 AI</small>
                  </div>
                </div>

                <div className={`sm-plan-tier is-${aiPlanModal.tier}`}>
                  <b>
                    {aiPlanModal.tier === "green"
                      ? "✓ 范围适中，可直接生成"
                      : aiPlanModal.tier === "yellow"
                        ? "⚠ 文件较多，耗时与 Token 消耗较高"
                        : "✕ 超出单图精析上限，已拦截"}
                  </b>
                  <p>{aiPlanModal.tierMessage}</p>
                </div>

                <div className="sm-plan-model-row">
                  <span>调用模型：<b>{activeModelLabel}</b></span>
                  {(aiPlanModal.ignoredFiles ?? 0) > 0 && (
                    <span className="sm-plan-ignored-note">
                      已忽略 {aiPlanModal.ignoredFiles} 个标记路径文件
                      {aiPlanModal.ignoredPaths && aiPlanModal.ignoredPaths.length > 0
                        ? `：${aiPlanModal.ignoredPaths.slice(0, 4).join("、")}${aiPlanModal.ignoredPaths.length > 4 ? "…" : ""}`
                        : ""}
                    </span>
                  )}
                </div>
              </div>
              <footer>
                <button type="button" className="sm-btn" onClick={() => setAiPlanModal(null)}>
                  取消
                </button>
                {aiPlanModal.tier !== "red" && (
                  <button
                    type="button"
                    className={`sm-btn ${aiPlanModal.tier === "yellow" ? "sm-btn-warn" : "sm-btn-primary"}`}
                    onClick={() => void startAiGalaxyBuild(aiPlanModal)}
                  >
                    {aiPlanModal.tier === "yellow" ? "继续生成" : "开始生成"}
                  </button>
                )}
              </footer>
            </div>
          </div>
        )}

        {toast && <div className="sm-toast">{toast}</div>}

        {dirMenu && dirMenuNode && (
          <div
            className="sm-ctx-menu"
            style={{
              left: Math.max(8, Math.min(dirMenu.x, (typeof window !== "undefined" ? window.innerWidth : 1200) - 228)),
              top: Math.max(8, Math.min(dirMenu.y, (typeof window !== "undefined" ? window.innerHeight : 800) - 168)),
            }}
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => e.preventDefault()}
          >
            <div className="sm-ctx-head" title={dirMenuNode.relPath || dirMenuNode.name}>
              {dirMenuNode.displayTitle || dirMenuNode.name}
            </div>
            <button
              type="button"
              className="sm-ctx-item"
              onClick={() => {
                const targetId = dirMenuNode.id;
                setDirMenu(null);
                setFocusGraphNodeId(null);
                setCurrentDirId(targetId);
                setActiveNodeId(null);
              }}
            >
              <span>↳ 进入此{viewMode === "ai" ? "星系" : "目录"}</span>
            </button>
            {viewMode === "physical" && dirMenuNode.kind === "directory" && (
              <>
                <button
                  type="button"
                  className={`sm-ctx-item ${dirMenuNode.aiIgnored ? "is-restore" : "is-danger"}`}
                  onClick={() => {
                    const next = !dirMenuNode.aiIgnored;
                    const label = dirMenuNode.displayTitle || dirMenuNode.name;
                    setDirMenu(null);
                    void handlePatchNode(
                      { nodeId: dirMenuNode.id, aiIgnored: next },
                      next
                        ? `已标记「${label}」为 AI 忽略（物理目录不受影响）`
                        : `已恢复「${label}」参与 AI 星系生成`,
                    );
                  }}
                >
                  <span>{dirMenuNode.aiIgnored ? "✓ 取消 AI 忽略（恢复参与）" : "⊘ 生成 AI 星系时忽略"}</span>
                </button>
                {!dirMenuNode.aiIgnored && (
                  <button
                    type="button"
                    className="sm-ctx-item"
                    disabled={planLoading || aiBuilding}
                    onClick={() => {
                      const targetId = dirMenuNode.id;
                      setDirMenu(null);
                      void openAiGalaxyPlanner(targetId);
                    }}
                  >
                    <span>✦ 仅为此目录生成 AI 星系</span>
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {pickerOpen && (
          <FolderPickerModal
            initialPath={pickerSeedPath}
            activeArchiveId={snapshot?.workspaceId}
            places={places}
            onSelect={(path) => void openPath(path)}
            onOpenCached={(archiveId) => void openCachedArchive(archiveId)}
            onClose={() => setPickerOpen(false)}
          />
        )}

        {wasteModalOpen && (
          <div className="sm-modal-mask" onClick={() => setWasteModalOpen(false)}>
            <div className="sm-modal" onClick={(e) => e.stopPropagation()}>
              <header>
                <span>旧版与冗余 ({wasteNodes.length})</span>
                <button type="button" className="sm-btn sm-btn-xs" onClick={() => setWasteModalOpen(false)}>
                  ✕
                </button>
              </header>
              <div style={{ padding: "10px 16px", borderBottom: "1px solid var(--sm-border)" }}>
                <input
                  className="sm-input"
                  style={{ width: "100%" }}
                  value={wasteQuery}
                  onChange={(e) => setWasteQuery(e.target.value)}
                  placeholder="搜索文件名、路径或原因…"
                />
              </div>
              <div className="sm-waste-list">
                {wasteNodes
                  .filter((w) => {
                    const q = wasteQuery.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      w.name.toLowerCase().includes(q) ||
                      w.relPath.toLowerCase().includes(q) ||
                      (w.roleReason || "").toLowerCase().includes(q)
                    );
                  })
                  .slice(0, 120)
                  .map((w) => (
                    <div key={w.id} className="sm-waste-row">
                      <div className="sm-waste-meta">
                        <b>{w.name}</b>
                        <small>{w.relPath}</small>
                        <span className="sm-waste-reason">{w.roleReason || "临时或冗余文件"}</span>
                      </div>
                      <div style={{ display: "flex", gap: 6, flex: "none" }}>
                        <button
                          type="button"
                          className="sm-btn sm-btn-xs"
                          onClick={() => {
                            setWasteModalOpen(false);
                            jumpToNode(w.id);
                          }}
                        >
                          定位
                        </button>
                        <button
                          type="button"
                          className="sm-btn sm-btn-xs sm-btn-primary"
                          onClick={() =>
                            void handlePatchNode(
                              { nodeId: w.id, starRole: "normal", roleReason: "你手动移回正常文件" },
                              `已把 ${w.name} 移回正常文件`,
                            )
                          }
                        >
                          移回正常
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
