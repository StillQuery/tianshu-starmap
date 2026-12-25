import React, { useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import type { EdgeKind, StarEdge, StarMapSnapshot, StarNode } from "../types.js";

export interface StarCanvasHandle {
  focusNode(nodeId: string): void;
  focusSector(sectorKey: string): void;
  resetView(): void;
  zoomBy(factor: number): void;
}

export interface SectorSummary {
  key: string;
  id: string;
  title: string;
  summary?: string;
  kind: "directory" | "virtual_group" | "file";
  count: number;
  coreCount: number;
  revealed: boolean;
  aiIgnored?: boolean;
  color: string;
  branchId: string;
  topFiles: string[];
}

interface StarCanvasProps {
  snapshot: StarMapSnapshot;
  currentDirId: string;
  focusGraphNodeId: string | null;
  focusGraphDepth: 1 | 2;
  canvasTheme?: "dark" | "light";
  selectedIds: Set<string>;
  activeNodeId: string | null;
  coreOnly: boolean;
  edgeFilter: Set<EdgeKind>;
  selectMode: boolean;
  showLabels: boolean;
  zenMode: boolean;
  onEnterDir(dirId: string): void;
  onContextGalaxy?(dirId: string, clientX: number, clientY: number): void;
  onFocusGraphNode?(nodeId: string): void;
  onSelectNode(nodeId: string, multi: boolean): void;
  onBoxSelect(nodeIds: string[]): void;
  onSectorsComputed?(sectors: SectorSummary[]): void;
  onZoomChange?(zoomPercent: number): void;
}

type SpectralKey = "gold" | "cyan" | "blue" | "white" | "violet" | "dust";

interface NebulaMote {
  ox: number;
  oy: number;
  r: number;
  a: number;
  phase: number;
  tint: SpectralKey;
}

interface GalaxyNode2D {
  id: string;
  node: StarNode;
  title: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  spectral: SpectralKey;
  fileCount: number;
  subDirCount: number;
  coreCount: number;
  wasteCount: number;
  revealed: boolean;
  topFiles: string[];
  motes: NebulaMote[];
  tilt: number;
}

interface FileStar2D {
  id: string;
  node: StarNode;
  x: number;
  y: number;
  size: number;
  spectral: SpectralKey;
  alpha: number;
  phase: number;
  isCore: boolean;
  isBright: boolean;
  isWaste: boolean;
  isFocusCenter?: boolean;
  hop?: number;
  priority: number;
}

interface AggregatedLane {
  key: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx: number;
  cy: number;
  kind: EdgeKind;
  count: number;
  label: string;
  isAggregate: boolean;
  strength: number;
}

interface LevelScene {
  isFocusMode: boolean;
  focusCenterId: string | null;
  tableRadius: number;
  galaxies: GalaxyNode2D[];
  galaxyById: Map<string, GalaxyNode2D>;
  stars: FileStar2D[];
  starById: Map<string, FileStar2D>;
  lanes: AggregatedLane[];
}

interface Camera2D {
  tx: number;
  ty: number;
  scale: number;
}

// Remember last camera viewport across DSH panel unmount/remount
let cachedCamKey = "";
let cachedCamVal: Camera2D | null = null;

const SPECTRAL_RGB: Record<SpectralKey, [number, number, number]> = {
  gold: [255, 212, 118],
  cyan: [92, 225, 255],
  blue: [132, 186, 255],
  white: [242, 248, 255],
  violet: [194, 158, 255],
  dust: [116, 136, 168],
};

// Refined Astronomical Atlas palette for Light Mode (jewel-toned ink cores + airy watercolor nebula washes!)
const LIGHT_SPECTRAL_RGB: Record<SpectralKey, [number, number, number]> = {
  gold: [217, 119, 6],     // Warm amber gold
  cyan: [2, 132, 199],     // Crisp cerulean
  blue: [59, 89, 245],     // DeepSeek cobalt indigo
  white: [51, 65, 85],     // Deep slate pinpoint
  violet: [124, 58, 237],  // Soft royal amethyst
  dust: [100, 116, 139],   // Muted stone slate
};

const LIGHT_SPECTRAL_HEX: Record<SpectralKey, string> = {
  gold: "#d97706",
  cyan: "#0284c7",
  blue: "#3b59f5",
  white: "#334155",
  violet: "#7c3aed",
  dust: "#64748b",
};

const GALAXY_PALETTE: Array<{ hex: string; spectral: SpectralKey }> = [
  { hex: "#5ce1ff", spectral: "cyan" },
  { hex: "#7ab4ff", spectral: "blue" },
  { hex: "#c29dff", spectral: "violet" },
  { hex: "#ffd278", spectral: "gold" },
  { hex: "#5eead4", spectral: "cyan" },
  { hex: "#93c5fd", spectral: "blue" },
  { hex: "#d8b4fe", spectral: "violet" },
  { hex: "#fde68a", spectral: "gold" },
];

const EDGE_COLORS: Record<EdgeKind, string> = {
  evolution: "#ffd166",
  reference: "#5ce8ff",
  input_for: "#c4a1ff",
  companion: "#8bb8ff",
  similar: "#78a6ff",
};

const LIGHT_EDGE_COLORS: Record<EdgeKind, string> = {
  evolution: "#d97706",
  reference: "#3b59f5",
  input_for: "#7c3aed",
  companion: "#0284c7",
  similar: "#64748b",
};

const EDGE_KIND_ZH: Record<EdgeKind, string> = {
  evolution: "版本演进",
  reference: "引用依赖",
  input_for: "业务流转",
  companion: "配套文件",
  similar: "内容相关",
};

// Deterministic avalanche hash [0, 1)
function hashUnit(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

function hashGaussian(seedA: string, seedB: string): number {
  const u1 = Math.max(0.0001, hashUnit(seedA));
  const u2 = hashUnit(seedB);
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function spectralForFile(node: StarNode): SpectralKey {
  if (node.starRole === "core") return "gold";
  if (node.starRole === "waste") return "dust";
  const ext = (node.extension || "").toLowerCase();
  if ([".md", ".markdown", ".docx", ".pdf", ".txt", ".pptx"].includes(ext)) return "cyan";
  if ([".go", ".ts", ".tsx", ".js", ".jsx", ".py", ".rs", ".java", ".c", ".cpp", ".sh"].includes(ext)) return "blue";
  if ([".json", ".yaml", ".yml", ".toml", ".xml", ".sql"].includes(ext)) return "violet";
  return "white";
}

interface SpriteSet {
  pinpoints: Record<SpectralKey, HTMLCanvasElement>;
  glows: Record<SpectralKey, HTMLCanvasElement>;
  nebulas: Record<SpectralKey, HTMLCanvasElement>;
}

function createSpriteCache(): { dark: SpriteSet; light: SpriteSet } {
  const dark: SpriteSet = {
    pinpoints: {} as Record<SpectralKey, HTMLCanvasElement>,
    glows: {} as Record<SpectralKey, HTMLCanvasElement>,
    nebulas: {} as Record<SpectralKey, HTMLCanvasElement>,
  };
  const light: SpriteSet = {
    pinpoints: {} as Record<SpectralKey, HTMLCanvasElement>,
    glows: {} as Record<SpectralKey, HTMLCanvasElement>,
    nebulas: {} as Record<SpectralKey, HTMLCanvasElement>,
  };

  (Object.keys(SPECTRAL_RGB) as SpectralKey[]).forEach((key) => {
    const [r, g, b] = SPECTRAL_RGB[key];

    const pc = document.createElement("canvas");
    pc.width = 32;
    pc.height = 32;
    const pctx = pc.getContext("2d")!;
    const pg = pctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    pg.addColorStop(0, "rgba(255,255,255,1)");
    pg.addColorStop(0.18, "rgba(255,255,255,0.92)");
    pg.addColorStop(0.38, `rgba(${r},${g},${b},0.55)`);
    pg.addColorStop(0.72, `rgba(${r},${g},${b},0.08)`);
    pg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    pctx.fillStyle = pg;
    pctx.fillRect(0, 0, 32, 32);
    dark.pinpoints[key] = pc;

    const gc = document.createElement("canvas");
    gc.width = 64;
    gc.height = 64;
    const gctx = gc.getContext("2d")!;
    const gg = gctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gg.addColorStop(0, "rgba(255,255,255,0.95)");
    gg.addColorStop(0.16, `rgba(${r},${g},${b},0.65)`);
    gg.addColorStop(0.48, `rgba(${r},${g},${b},0.16)`);
    gg.addColorStop(1, `rgba(${r},${g},${b},0)`);
    gctx.fillStyle = gg;
    gctx.fillRect(0, 0, 64, 64);
    dark.glows[key] = gc;

    const nc = document.createElement("canvas");
    nc.width = 256;
    nc.height = 256;
    const nctx = nc.getContext("2d")!;
    const ng = nctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    ng.addColorStop(0, `rgba(255,255,255,0.28)`);
    ng.addColorStop(0.22, `rgba(${r},${g},${b},0.28)`);
    ng.addColorStop(0.52, `rgba(${r},${g},${b},0.12)`);
    ng.addColorStop(0.8, `rgba(${r},${g},${b},0.03)`);
    ng.addColorStop(1, `rgba(${r},${g},${b},0)`);
    nctx.fillStyle = ng;
    nctx.fillRect(0, 0, 256, 256);
    dark.nebulas[key] = nc;

    // Light-Mode Celestial Atlas Sprites (crisp jewel ink core + soft translucent watercolor wash!)
    const [lr, lg, lb] = LIGHT_SPECTRAL_RGB[key];

    const lpc = document.createElement("canvas");
    lpc.width = 32;
    lpc.height = 32;
    const lpctx = lpc.getContext("2d")!;
    const lpg = lpctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    lpg.addColorStop(0, `rgba(${Math.max(0, lr - 40)},${Math.max(0, lg - 40)},${Math.max(0, lb - 30)},0.98)`);
    lpg.addColorStop(0.26, `rgba(${lr},${lg},${lb},0.88)`);
    lpg.addColorStop(0.52, `rgba(${lr},${lg},${lb},0.24)`);
    lpg.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
    lpctx.fillStyle = lpg;
    lpctx.fillRect(0, 0, 32, 32);
    light.pinpoints[key] = lpc;

    const lgc = document.createElement("canvas");
    lgc.width = 64;
    lgc.height = 64;
    const lgctx = lgc.getContext("2d")!;
    const lgg = lgctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    lgg.addColorStop(0, `rgba(${lr},${lg},${lb},0.48)`);
    lgg.addColorStop(0.32, `rgba(${lr},${lg},${lb},0.20)`);
    lgg.addColorStop(0.68, `rgba(${lr},${lg},${lb},0.05)`);
    lgg.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
    lgctx.fillStyle = lgg;
    lgctx.fillRect(0, 0, 64, 64);
    light.glows[key] = lgc;

    const lnc = document.createElement("canvas");
    lnc.width = 256;
    lnc.height = 256;
    const lnctx = lnc.getContext("2d")!;
    const lng = lnctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    lng.addColorStop(0, `rgba(${lr},${lg},${lb},0.22)`);
    lng.addColorStop(0.32, `rgba(${lr},${lg},${lb},0.13)`);
    lng.addColorStop(0.65, `rgba(${lr},${lg},${lb},0.045)`);
    lng.addColorStop(1, `rgba(${lr},${lg},${lb},0)`);
    lnctx.fillStyle = lng;
    lnctx.fillRect(0, 0, 256, 256);
    light.nebulas[key] = lnc;
  });

  return { dark, light };
}

const DEEP_BG_STARS = Array.from({ length: 260 }, (_, i) => {
  const tier = hashUnit(`bg:t:${i}`);
  return {
    u: hashUnit(`bg:u:${i}`),
    v: hashUnit(`bg:v:${i}`),
    r: tier > 0.93 ? 1.3 : tier > 0.68 ? 0.8 : 0.45,
    a: tier > 0.93 ? 0.55 : tier > 0.68 ? 0.28 : 0.14,
    tint: i % 6 === 0 ? "165,222,255" : i % 9 === 0 ? "255,226,178" : "225,238,255",
  };
});

/**
 * Progressive Per-Level LOD Holographic Scene Builder:
 * - Child directories of `currentDirId` -> Blurred atmospheric Galaxies (symbolic scale + subtle dust motes, zero clutter!)
 * - Direct files of `currentDirId` -> Crisp individual luminous Star Points
 * - Edges between descendants -> Aggregated into clean arched Galaxy-to-Galaxy / File-to-File Hyperlanes!
 */
function buildLevelScene(
  snapshot: StarMapSnapshot,
  currentDirId: string,
  coreOnly: boolean,
  edgeFilter: Set<EdgeKind>,
): LevelScene {
  const nodes = snapshot.nodes ?? [];
  const nodeById = new Map<string, StarNode>();
  const childrenByParent = new Map<string, StarNode[]>();

  for (const n of nodes) {
    nodeById.set(n.id, n);
    if (n.hidden) continue;
    // Respect AI virtual_group parent when inside that group or its parent directory
    const pKey = n.virtualParent && nodeById.has(n.virtualParent) ? n.virtualParent : n.parentId;
    const list = childrenByParent.get(pKey) ?? [];
    list.push(n);
    childrenByParent.set(pKey, list);
  }

  // Second pass to make sure virtualParent links work regardless of array ordering
  childrenByParent.clear();
  for (const n of nodes) {
    if (n.hidden) continue;
    const pKey = n.virtualParent && nodeById.has(n.virtualParent) ? n.virtualParent : n.parentId;
    const list = childrenByParent.get(pKey) ?? [];
    list.push(n);
    childrenByParent.set(pKey, list);
  }

  const effectiveDirId = nodeById.has(currentDirId) ? currentDirId : "root";
  const directChildren = childrenByParent.get(effectiveDirId) ?? [];

  const childDirs = directChildren.filter((n) => n.kind === "directory" || n.kind === "virtual_group");
  const directFilesRaw = directChildren.filter((n) => n.kind === "file");
  const directFiles = coreOnly ? directFilesRaw.filter((f) => f.starRole === "core") : directFilesRaw;

  // Map every descendant file ID to its visible representative at this level (childDir.id or directFile.id)
  const fileToRep = new Map<string, string>();
  for (const f of directFiles) fileToRep.set(f.id, f.id);

  // Gather recursive stats for each child directory
  interface DirMeta {
    node: StarNode;
    fileCount: number;
    subDirCount: number;
    coreCount: number;
    wasteCount: number;
    topFiles: string[];
  }

  const dirMetas: DirMeta[] = [];
  for (const dir of childDirs) {
    let fileCount = 0;
    let coreCount = 0;
    let wasteCount = 0;
    const subDirCount = (childrenByParent.get(dir.id) ?? []).filter(
      (c) => c.kind === "directory" || c.kind === "virtual_group",
    ).length;
    const candidates: StarNode[] = [];

    // Iterative BFS over descendants
    const queue: string[] = [dir.id];
    while (queue.length > 0) {
      const cur = queue.pop()!;
      const kids = childrenByParent.get(cur) ?? [];
      for (const k of kids) {
        if (k.kind === "file") {
          if (coreOnly && k.starRole !== "core") continue;
          fileCount++;
          if (k.starRole === "core") coreCount++;
          if (k.starRole === "waste") wasteCount++;
          fileToRep.set(k.id, dir.id);
          if (k.starRole !== "waste") candidates.push(k);
        } else {
          queue.push(k.id);
        }
      }
    }

    if (coreOnly && fileCount === 0) continue;
    candidates.sort((a, b) => b.gravityScore - a.gravityScore);
    dirMetas.push({
      node: dir,
      fileCount,
      subDirCount,
      coreCount,
      wasteCount,
      topFiles: candidates.slice(0, 2).map((f) => f.displayTitle || f.name),
    });
  }

  dirMetas.sort((a, b) => b.fileCount - a.fileCount || a.node.name.localeCompare(b.node.name));

  // 1. Place Blurred Directory Galaxies cleanly across the holographic table
  const galaxies: GalaxyNode2D[] = dirMetas.map((dm, idx) => {
    const pal = GALAXY_PALETTE[idx % GALAXY_PALETTE.length];
    // Logarithmic visual scale: clearly differentiates 2 files vs 98 vs 1364 vs 4655 without overpowering!
    const radius = Math.min(132, Math.max(36, 28 + Math.log10(dm.fileCount + 1.5) * 27));

    let gx = 0;
    let gy = 0;
    if (dirMetas.length === 1 && directFiles.length === 0) {
      gx = 0;
      gy = 0;
    } else if (idx === 0 && dirMetas.length >= 3) {
      // Largest galaxy takes hero center-left/center anchor
      gx = 0;
      gy = -8;
    } else {
      const ringItems = dirMetas.length >= 3 ? dirMetas.length - 1 : dirMetas.length;
      const ringIdx = dirMetas.length >= 3 ? idx - 1 : idx;
      const baseAng = (ringIdx / Math.max(1, ringItems)) * Math.PI * 2 - Math.PI * 0.62;
      const jitter = (hashUnit(dm.node.id + ":a") - 0.5) * 0.22;
      const ang = baseAng + jitter;
      const dist = dirMetas.length >= 3 ? 210 + (ringIdx % 2) * 62 + Math.floor(ringIdx / 8) * 125 : 150;
      gx = Math.cos(ang) * dist * 1.15;
      gy = Math.sin(ang) * dist * 0.86;
    }

    // Symbolic blurred stardust motes (capped 10..68 so it ALWAYS feels hazy, organic, and lightweight!)
    const moteCount = Math.min(68, Math.max(10, Math.round(10 + Math.log10(dm.fileCount + 1) * 16)));
    const tilt = (hashUnit(dm.node.id + ":tilt") - 0.5) * Math.PI;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const motes: NebulaMote[] = [];
    for (let m = 0; m < moteCount; m++) {
      let lx = hashGaussian(`${dm.node.id}:mx:${m}`, `${dm.node.id}:mx2:${m}`) * radius * 0.42;
      let ly = hashGaussian(`${dm.node.id}:my:${m}`, `${dm.node.id}:my2:${m}`) * radius * 0.29;
      const lim = radius * 0.88;
      const d = Math.hypot(lx, ly);
      if (d > lim) {
        lx = (lx / d) * lim;
        ly = (ly / d) * lim;
      }
      const ox = lx * cosT - ly * sinT;
      const oy = lx * sinT + ly * cosT;
      const tier = hashUnit(`${dm.node.id}:mt:${m}`);
      motes.push({
        ox,
        oy,
        r: tier > 0.86 ? 2.4 : tier > 0.45 ? 1.5 : 0.95,
        a: tier > 0.86 ? 0.62 : tier > 0.45 ? 0.36 : 0.2,
        phase: hashUnit(`${dm.node.id}:mp:${m}`) * Math.PI * 2,
        tint: tier > 0.9 && dm.coreCount > 0 ? "gold" : m % 5 === 0 ? "white" : pal.spectral,
      });
    }

    return {
      id: dm.node.id,
      node: dm.node,
      title: dm.node.displayTitle || dm.node.name,
      x: gx,
      y: gy,
      radius,
      color: pal.hex,
      spectral: pal.spectral,
      fileCount: dm.fileCount,
      subDirCount: dm.subDirCount,
      coreCount: dm.coreCount,
      wasteCount: dm.wasteCount,
      revealed: dm.node.revealed,
      topFiles: dm.topFiles,
      motes,
      tilt,
    };
  });

  // Circle-packing relaxation so blurred galaxies never collide and stay crisp & clickable
  for (let iter = 0; iter < 48; iter++) {
    for (let i = 0; i < galaxies.length; i++) {
      for (let j = i + 1; j < galaxies.length; j++) {
        const a = galaxies[i];
        const b = galaxies[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01;
        const minGap = a.radius + b.radius + 78;
        if (d < minGap) {
          const push = (minGap - d) * 0.5;
          const nx = dx / d;
          const ny = dy / d;
          if (i === 0 && galaxies.length >= 3) {
            b.x += nx * push * 1.6;
            b.y += ny * push * 1.6;
          } else {
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
    }
  }

  // Compute bounding radius of galaxies so direct files orbit cleanly around or fill the stage if leaf folder
  let galaxyOuterR = 0;
  for (const g of galaxies) {
    galaxyOuterR = Math.max(galaxyOuterR, Math.hypot(g.x, g.y) + g.radius);
  }

  // 2. Place Direct Single Files as crisp, well-spaced individual stars!
  const sortedFiles = [...directFiles].sort((a, b) => {
    const ra = a.starRole === "core" ? 2 : a.starRole === "waste" ? 0 : 1;
    const rb = b.starRole === "core" ? 2 : b.starRole === "waste" ? 0 : 1;
    if (ra !== rb) return rb - ra;
    return b.gravityScore - a.gravityScore;
  });

  const stars: FileStar2D[] = [];
  const hasGalaxies = galaxies.length > 0;

  sortedFiles.forEach((f, idx) => {
    const isCore = f.starRole === "core";
    const isWaste = f.starRole === "waste";
    const isBright = isCore || (!isWaste && (idx < 5 || f.gravityScore >= 0.62));

    let sx = 0;
    let sy = 0;

    if (!hasGalaxies) {
      // Leaf directory (direct files only): phyllotaxis constellation across the full holo-table!
      // Core files claim the prestigious inner ring; normal files spread cleanly; waste files drift to outer halo
      if (isCore) {
        const coreIdx = idx;
        const ang = coreIdx * 2.3999632 - Math.PI / 2;
        const r = coreIdx === 0 && sortedFiles.length > 1 ? 0 : 58 + coreIdx * 22;
        sx = Math.cos(ang) * r;
        sy = Math.sin(ang) * r * 0.88;
      } else {
        const ang = idx * 2.3999632 + 0.4;
        const spacing = sortedFiles.length > 160 ? 22 : sortedFiles.length > 50 ? 32 : 46;
        const baseR = (isWaste ? 150 : 75) + Math.sqrt(idx + 1) * spacing;
        sx = Math.cos(ang) * baseR * 1.12;
        sy = Math.sin(ang) * baseR * 0.86;
      }
    } else {
      // Mixed directory (both child galaxies AND direct files):
      // Place direct files on clean dedicated orbital tracks outside/between the blurred galaxies!
      const ringBase = Math.max(155, galaxyOuterR + 48);
      const perRing = Math.max(12, Math.floor((2 * Math.PI * ringBase) / 56));
      const ringNum = Math.floor(idx / perRing);
      const posInRing = idx % perRing;
      const ang = (posInRing / Math.min(perRing, sortedFiles.length - ringNum * perRing)) * Math.PI * 2 - Math.PI * 0.5 + ringNum * 0.35;
      const r = ringBase + ringNum * 56 + (isWaste ? 34 : 0) + (hashUnit(f.id + ":r") - 0.5) * 14;
      sx = Math.cos(ang) * r * 1.12;
      sy = Math.sin(ang) * r * 0.88;
    }

    const spectral = spectralForFile(f);
    const size = isCore ? 6.2 : isBright ? 4.2 : isWaste ? 2.4 : 3.2;
    const alpha = isCore ? 1.0 : isBright ? 0.92 : isWaste ? 0.45 : 0.84;
    const priority =
      (isCore ? 100 : isWaste ? -20 : 0) +
      (isBright ? 30 : 0) +
      f.gravityScore * 45 +
      (f.pinState === "pinned" ? 25 : 0);

    stars.push({
      id: f.id,
      node: f,
      x: sx,
      y: sy,
      size,
      spectral,
      alpha,
      phase: hashUnit(f.id + ":ph") * Math.PI * 2,
      isCore,
      isBright,
      isWaste,
      priority,
    });
  });

  // Gentle de-overlap pass for direct file stars (fast when <= 400 direct files)
  if (stars.length > 1 && stars.length <= 450) {
    const minStarDist = stars.length > 150 ? 22 : 34;
    for (let iter = 0; iter < 16; iter++) {
      for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
          const a = stars[i];
          const b = stars[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d < minStarDist) {
            const push = (minStarDist - d) * 0.45;
            const nx = dx / d;
            const ny = dy / d;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
      // Keep direct stars clear of blurred galaxies
      for (const s of stars) {
        for (const g of galaxies) {
          const dx = s.x - g.x;
          const dy = s.y - g.y;
          const d = Math.hypot(dx, dy) || 0.01;
          const safe = g.radius + 28;
          if (d < safe) {
            s.x = g.x + (dx / d) * safe;
            s.y = g.y + (dy / d) * safe;
          }
        }
      }
    }
  }

  const galaxyById = new Map<string, GalaxyNode2D>();
  for (const g of galaxies) galaxyById.set(g.id, g);
  const starById = new Map<string, FileStar2D>();
  for (const s of stars) starById.set(s.id, s);

  let maxExtent = 240;
  for (const g of galaxies) maxExtent = Math.max(maxExtent, Math.hypot(g.x, g.y) + g.radius + 45);
  for (const s of stars) maxExtent = Math.max(maxExtent, Math.hypot(s.x, s.y) + 55);
  const tableRadius = Math.max(300, maxExtent + 40);

  // 3. Aggregate Relationship Hyperlanes at the Current Level
  const posOfRep = (id: string): { x: number; y: number } | null => {
    const g = galaxyById.get(id);
    if (g) return { x: g.x, y: g.y };
    const s = starById.get(id);
    if (s) return { x: s.x, y: s.y };
    return null;
  };

  const laneBuckets = new Map<
    string,
    {
      fromId: string;
      toId: string;
      kind: EdgeKind;
      count: number;
      label: string;
      bestConf: number;
      isAggregate: boolean;
    }
  >();

  for (const e of snapshot.edges ?? []) {
    if (!edgeFilter.has(e.kind)) continue;
    const rA = fileToRep.get(e.sourceId);
    const rB = fileToRep.get(e.targetId);
    if (!rA || !rB || rA === rB) continue;

    const isAgg = galaxyById.has(rA) || galaxyById.has(rB);
    const pairKey = rA < rB ? `${rA}|${rB}` : `${rB}|${rA}`;
    const existing = laneBuckets.get(pairKey);
    if (!existing) {
      laneBuckets.set(pairKey, {
        fromId: rA,
        toId: rB,
        kind: e.kind,
        count: 1,
        label: e.label || EDGE_KIND_ZH[e.kind] || "关联",
        bestConf: e.confidence,
        isAggregate: isAgg,
      });
    } else {
      existing.count++;
      // Prefer evolution > reference > semantic for visual tint
      const pri = (k: EdgeKind) => (k === "evolution" ? 3 : k === "reference" ? 2 : 1);
      if (pri(e.kind) > pri(existing.kind) || e.confidence > existing.bestConf) {
        existing.kind = e.kind;
        existing.bestConf = Math.max(existing.bestConf, e.confidence);
      }
    }
  }

  const lanes: AggregatedLane[] = [];
  for (const [key, b] of laneBuckets.entries()) {
    const p1 = posOfRep(b.fromId);
    const p2 = posOfRep(b.toId);
    if (!p1 || !p2) continue;
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const dist = Math.hypot(dx, dy) || 1;
    const bend = Math.min(82, dist * 0.2) * (hashUnit(key) > 0.5 ? 1 : -1);
    const cx = (p1.x + p2.x) * 0.5 - (dy / dist) * bend;
    const cy = (p1.y + p2.y) * 0.5 + (dx / dist) * bend;
    lanes.push({
      key,
      fromId: b.fromId,
      toId: b.toId,
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      cx,
      cy,
      kind: b.kind,
      count: b.count,
      label: b.isAggregate ? `${EDGE_KIND_ZH[b.kind]} · ${b.count} 处` : b.label,
      isAggregate: b.isAggregate,
      strength: b.count * 2 + b.bestConf * 3 + (b.kind === "evolution" ? 4 : 0),
    });
  }

  lanes.sort((a, b) => b.strength - a.strength);

  return { isFocusMode: false, focusCenterId: null, tableRadius, galaxies, galaxyById, stars, starById, lanes };
}

/**
 * Ego-Centric Focus Graph Scene:
 * Hides ALL unrelated directories and nodes, puts the chosen node at (0, 0),
 * and lays out every 1-hop (and optional 2-hop) connected file across the entire workspace
 * with exact directional hyperlanes & labels so users can trace chains unobstructed!
 */
function buildFocusGraphScene(
  snapshot: StarMapSnapshot,
  focusNodeId: string,
  depth: 1 | 2,
  edgeFilter: Set<EdgeKind>,
): LevelScene {
  const nodeById = new Map<string, StarNode>();
  for (const n of snapshot.nodes ?? []) nodeById.set(n.id, n);

  const centerNode = nodeById.get(focusNodeId);
  if (!centerNode) {
    return buildLevelScene(snapshot, "root", false, edgeFilter);
  }

  const allEdges = (snapshot.edges ?? []).filter((e) => edgeFilter.has(e.kind));
  const hopMap = new Map<string, number>();
  const parentAngle = new Map<string, number>();
  const firstEdgeKind = new Map<string, EdgeKind>();

  hopMap.set(focusNodeId, 0);

  // Collect 1-hop neighbors
  const hop1Ids: string[] = [];
  for (const e of allEdges) {
    if (e.sourceId === focusNodeId && nodeById.has(e.targetId) && !hopMap.has(e.targetId)) {
      hopMap.set(e.targetId, 1);
      hop1Ids.push(e.targetId);
      firstEdgeKind.set(e.targetId, e.kind);
    } else if (e.targetId === focusNodeId && nodeById.has(e.sourceId) && !hopMap.has(e.sourceId)) {
      hopMap.set(e.sourceId, 1);
      hop1Ids.push(e.sourceId);
      firstEdgeKind.set(e.sourceId, e.kind);
    }
  }

  // Group 1-hop neighbors neatly by relationship kind & gravity so similar lines don't cross wildly
  const kindOrder: Record<EdgeKind, number> = {
    evolution: 0,
    reference: 1,
    input_for: 2,
    companion: 3,
    similar: 4,
  };
  hop1Ids.sort((a, b) => {
    const ka = kindOrder[firstEdgeKind.get(a) ?? "reference"] ?? 5;
    const kb = kindOrder[firstEdgeKind.get(b) ?? "reference"] ?? 5;
    if (ka !== kb) return ka - kb;
    return (nodeById.get(b)?.gravityScore ?? 0) - (nodeById.get(a)?.gravityScore ?? 0);
  });

  const stars: FileStar2D[] = [];
  const makeStar = (n: StarNode, x: number, y: number, hop: number): FileStar2D => {
    const isCenter = hop === 0;
    const isCore = n.starRole === "core";
    const isWaste = n.starRole === "waste";
    return {
      id: n.id,
      node: n,
      x,
      y,
      size: isCenter ? 7.4 : isCore ? 5.8 : hop === 1 ? 4.4 : 3.4,
      spectral: isCenter ? "gold" : spectralForFile(n),
      alpha: isCenter ? 1.0 : hop === 1 ? 0.96 : 0.82,
      phase: hashUnit(n.id + ":ph") * Math.PI * 2,
      isCore: isCenter || isCore,
      isBright: hop <= 1,
      isWaste,
      isFocusCenter: isCenter,
      hop,
      priority: isCenter ? 200 : hop === 1 ? 100 + n.gravityScore * 40 : 40 + n.gravityScore * 20,
    };
  };

  stars.push(makeStar(centerNode, 0, 0, 0));

  const ring1Base = Math.min(280, Math.max(155, 115 + hop1Ids.length * 11));
  hop1Ids.forEach((id, idx) => {
    const n = nodeById.get(id)!;
    const ang = (idx / Math.max(1, hop1Ids.length)) * Math.PI * 2 - Math.PI / 2;
    const stagger = hop1Ids.length > 14 ? (idx % 2 === 0 ? -24 : 26) : 0;
    const r = ring1Base + stagger;
    const sx = Math.cos(ang) * r * 1.14;
    const sy = Math.sin(ang) * r * 0.9;
    parentAngle.set(id, ang);
    stars.push(makeStar(n, sx, sy, 1));
  });

  // Optional 2-hop extended chain on outer ring
  if (depth === 2 && hop1Ids.length > 0) {
    const hop2Candidates: Array<{ id: string; viaId: string }> = [];
    for (const e of allEdges) {
      if (hopMap.get(e.sourceId) === 1 && nodeById.has(e.targetId) && !hopMap.has(e.targetId)) {
        hopMap.set(e.targetId, 2);
        hop2Candidates.push({ id: e.targetId, viaId: e.sourceId });
      } else if (hopMap.get(e.targetId) === 1 && nodeById.has(e.sourceId) && !hopMap.has(e.sourceId)) {
        hopMap.set(e.sourceId, 2);
        hop2Candidates.push({ id: e.sourceId, viaId: e.targetId });
      }
      if (hop2Candidates.length >= 48) break;
    }

    // Group 2-hop nodes around their 1-hop parent's angle so chains radiate cleanly outward!
    const byVia = new Map<string, string[]>();
    for (const c of hop2Candidates) {
      const arr = byVia.get(c.viaId) ?? [];
      arr.push(c.id);
      byVia.set(c.viaId, arr);
    }

    const ring2R = ring1Base + 152;
    for (const [viaId, kids] of byVia.entries()) {
      const baseA = parentAngle.get(viaId) ?? 0;
      const fanStep = Math.min(0.24, 1.0 / Math.max(2, kids.length));
      kids.forEach((kidId, ki) => {
        const n = nodeById.get(kidId)!;
        const offset = (ki - (kids.length - 1) / 2) * fanStep;
        const ang = baseA + offset;
        const r = ring2R + (ki % 2) * 28;
        stars.push(makeStar(n, Math.cos(ang) * r * 1.14, Math.sin(ang) * r * 0.9, 2));
      });
    }
  }

  // Gentle de-overlap among non-center stars
  if (stars.length > 2) {
    const minGap = 46;
    for (let it = 0; it < 20; it++) {
      for (let i = 1; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
          const a = stars[i];
          const b = stars[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d < minGap) {
            const push = (minGap - d) * 0.45;
            const nx = dx / d;
            const ny = dy / d;
            a.x -= nx * push;
            a.y -= ny * push;
            b.x += nx * push;
            b.y += ny * push;
          }
        }
      }
    }
  }

  const starById = new Map<string, FileStar2D>();
  for (const s of stars) starById.set(s.id, s);

  // Include ALL exact directional edges between included stars!
  const lanes: AggregatedLane[] = [];
  const seenDir = new Set<string>();
  for (const e of allEdges) {
    const a = starById.get(e.sourceId);
    const b = starById.get(e.targetId);
    if (!a || !b || a.id === b.id) continue;
    const dirKey = `${a.id}->${b.id}:${e.kind}`;
    if (seenDir.has(dirKey)) continue;
    seenDir.add(dirKey);

    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy) || 1;
    // Slight arc bend so bidirectional edges never overlap on top of each other
    const hasReverse = seenDir.has(`${b.id}->${a.id}:${e.kind}`);
    const bendSign = hasReverse ? -1 : hashUnit(dirKey) > 0.5 ? 1 : -1;
    const bend = Math.min(54, dist * 0.14) * bendSign;
    const cx = (a.x + b.x) * 0.5 - (dy / dist) * bend;
    const cy = (a.y + b.y) * 0.5 + (dx / dist) * bend;
    const touchesCenter = a.id === focusNodeId || b.id === focusNodeId;

    lanes.push({
      key: dirKey,
      fromId: a.id,
      toId: b.id,
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      cx,
      cy,
      kind: e.kind,
      count: 1,
      label: e.label || EDGE_KIND_ZH[e.kind] || "关联",
      isAggregate: false,
      strength: (touchesCenter ? 20 : 5) + e.confidence * 5,
    });
  }

  lanes.sort((a, b) => b.strength - a.strength);

  let maxR = 230;
  for (const s of stars) maxR = Math.max(maxR, Math.hypot(s.x, s.y) + 64);
  const tableRadius = Math.max(280, maxR + 36);

  return {
    isFocusMode: true,
    focusCenterId: focusNodeId,
    tableRadius,
    galaxies: [],
    galaxyById: new Map(),
    stars,
    starById,
    lanes,
  };
}

export const StarCanvas = React.forwardRef<StarCanvasHandle, StarCanvasProps>(function StarCanvas(
  {
    snapshot,
    currentDirId,
    focusGraphNodeId,
    focusGraphDepth,
    canvasTheme = "dark",
    selectedIds,
    activeNodeId,
    coreOnly,
    edgeFilter,
    selectMode,
    showLabels,
    zenMode,
    onEnterDir,
    onContextGalaxy,
    onFocusGraphNode,
    onSelectNode,
    onBoxSelect,
    onSectorsComputed,
    onZoomChange,
  },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const spritesRef = useRef<ReturnType<typeof createSpriteCache> | null>(null);
  const cameraRef = useRef<Camera2D>({ tx: 0, ty: 0, scale: 0.9 });
  const targetCamRef = useRef<Camera2D | null>(null);
  const warpAlphaRef = useRef(0);

  const [hoveredEntity, setHoveredEntity] = useState<{ kind: "galaxy" | "star"; id: string } | null>(null);

  const dragRef = useRef<{
    kind: "pan" | "box";
    startX: number;
    startY: number;
    origTx: number;
    origTy: number;
    curX: number;
    curY: number;
    moved: boolean;
  } | null>(null);

  const scene = useMemo(
    () =>
      focusGraphNodeId
        ? buildFocusGraphScene(snapshot, focusGraphNodeId, focusGraphDepth, edgeFilter)
        : buildLevelScene(snapshot, currentDirId, coreOnly, edgeFilter),
    [snapshot, currentDirId, focusGraphNodeId, focusGraphDepth, coreOnly, edgeFilter],
  );
  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const propsRef = useRef({
    selectedIds,
    activeNodeId,
    hoveredEntity,
    showLabels,
    zenMode,
    canvasTheme,
  });
  propsRef.current = { selectedIds, activeNodeId, hoveredEntity, showLabels, zenMode, canvasTheme };

  const lastZoomPctRef = useRef(-1);
  const onZoomChangeRef = useRef(onZoomChange);
  onZoomChangeRef.current = onZoomChange;

  useEffect(() => {
    if (!onSectorsComputed) return;
    const list: SectorSummary[] = scene.galaxies.map((g) => ({
      key: g.id,
      id: g.id,
      title: g.title,
      summary: g.node.summary,
      kind: g.node.kind === "virtual_group" ? "virtual_group" : "directory",
      count: g.fileCount,
      coreCount: g.coreCount,
      revealed: g.revealed,
      aiIgnored: Boolean(g.node.aiIgnored),
      color: g.color,
      branchId: g.id,
      topFiles: g.topFiles,
    }));
    onSectorsComputed(list);
  }, [scene.galaxies, onSectorsComputed]);

  const computeFitCamera = (): Camera2D => {
    const canvas = canvasRef.current;
    const sc = sceneRef.current;
    if (!canvas) return { tx: 450, ty: 320, scale: 0.85 };
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(300, rect.width);
    const h = Math.max(240, rect.height);
    const span = sc.tableRadius * 2.04;
    const scale = Math.min(1.25, Math.max(0.28, Math.min((w - 84) / span, (h - 92) / span)));
    return {
      scale,
      tx: w * 0.5,
      ty: h * 0.52,
    };
  };

  // Restore exact camera if returning to the same view after switching DSH sidebar tabs,
  // otherwise play smooth zoom-in arrival when changing workspace or drilling into a directory!
  useEffect(() => {
    const viewKey = `${snapshot.workspaceId}|${snapshot.stats.totalDirs}|${snapshot.nodes.length}|${currentDirId}|${focusGraphNodeId ?? ""}|${focusGraphDepth}|${coreOnly}`;
    if (cachedCamKey === viewKey && cachedCamVal) {
      cameraRef.current = { ...cachedCamVal };
      targetCamRef.current = null;
      warpAlphaRef.current = 0;
      setHoveredEntity(null);
      return;
    }
    const fit = computeFitCamera();
    cameraRef.current = {
      tx: fit.tx,
      ty: fit.ty,
      scale: fit.scale * 0.82,
    };
    targetCamRef.current = fit;
    warpAlphaRef.current = 0.55;
    cachedCamKey = viewKey;
    cachedCamVal = { ...fit };
    setHoveredEntity(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snapshot.workspaceId, snapshot.stats.totalDirs, snapshot.nodes.length, currentDirId, focusGraphNodeId, focusGraphDepth, coreOnly]);

  // Save latest camera pan/zoom on unmount so switching DSH tabs returns to exact pixel!
  useEffect(() => {
    return () => {
      cachedCamVal = { ...cameraRef.current };
    };
  }, []);

  const flyTo = (worldX: number, worldY: number, desiredScale: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    targetCamRef.current = {
      scale: desiredScale,
      tx: rect.width * 0.5 - worldX * desiredScale,
      ty: rect.height * 0.52 - worldY * desiredScale,
    };
  };

  useImperativeHandle(ref, () => ({
    resetView() {
      targetCamRef.current = computeFitCamera();
    },
    zoomBy(factor: number) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      const base = targetCamRef.current ?? cameraRef.current;
      const nextScale = Math.min(4.0, Math.max(0.22, base.scale * factor));
      const cx = rect.width * 0.5;
      const cy = rect.height * 0.5;
      const wx = (cx - base.tx) / base.scale;
      const wy = (cy - base.ty) / base.scale;
      targetCamRef.current = {
        scale: nextScale,
        tx: cx - wx * nextScale,
        ty: cy - wy * nextScale,
      };
    },
    focusNode(nodeId: string) {
      const st = sceneRef.current.starById.get(nodeId);
      if (st) {
        flyTo(st.x, st.y, Math.max(cameraRef.current.scale, 1.45));
        return;
      }
      const g = sceneRef.current.galaxyById.get(nodeId);
      if (g) {
        flyTo(g.x, g.y, Math.max(cameraRef.current.scale, 1.15));
      }
    },
    focusSector(sectorKey: string) {
      const g = sceneRef.current.galaxyById.get(sectorKey);
      if (g) {
        onEnterDir(g.id);
      }
    },
  }));

  const screenToWorld = (sx: number, sy: number) => {
    const c = cameraRef.current;
    return { x: (sx - c.tx) / c.scale, y: (sy - c.ty) / c.scale };
  };

  // Pixel-accurate hit testing: direct stars take priority when cursor is directly on them,
  // otherwise any point inside a blurred galaxy's generous halo hits that directory!
  const hitTest = (sx: number, sy: number): { kind: "star" | "galaxy"; id: string } | null => {
    const { x, y } = screenToWorld(sx, sy);
    const cam = cameraRef.current;
    const sc = sceneRef.current;

    // 1. Direct file stars (crisp pinpoint target)
    let bestStar: FileStar2D | null = null;
    let bestStarDist = Infinity;
    const starThresh = 16 / cam.scale;
    for (const s of sc.stars) {
      const d = Math.hypot(x - s.x, y - s.y);
      const t = s.isCore ? starThresh * 1.45 : starThresh;
      if (d <= t && d < bestStarDist) {
        bestStarDist = d;
        bestStar = s;
      }
    }
    if (bestStar) return { kind: "star", id: bestStar.id };

    // 2. Blurred directory galaxies (generous full-nebula + label hitbox — effortless to click!)
    let bestGal: GalaxyNode2D | null = null;
    let bestGalRatio = Infinity;
    for (const g of sc.galaxies) {
      const d = Math.hypot(x - g.x, y - g.y);
      const hitR = Math.max(g.radius * 1.08, 34 / cam.scale);
      // Also include the title label bar right below the galaxy center
      const labelHit = Math.abs(x - g.x) <= Math.max(g.radius * 0.9, 64 / cam.scale) && y >= g.y && y <= g.y + g.radius + 36 / cam.scale;
      if (d <= hitR || labelHit) {
        const ratio = d / hitR;
        if (ratio < bestGalRatio) {
          bestGalRatio = ratio;
          bestGal = g;
        }
      }
    }
    if (bestGal) return { kind: "galaxy", id: bestGal.id };

    return null;
  };

  // Main 60fps 2D Holographic Star Table Render Loop
  useEffect(() => {
    if (!spritesRef.current) spritesRef.current = createSpriteCache();

    let rafId = 0;

    const frame = (nowMs: number) => {
      rafId = window.requestAnimationFrame(frame);
      const tSec = nowMs * 0.001;

      const canvas = canvasRef.current;
      const allSprites = spritesRef.current;
      const sc = sceneRef.current;
      if (!canvas || !allSprites) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Smooth camera interpolation
      const tgt = targetCamRef.current;
      if (tgt) {
        const c = cameraRef.current;
        const ease = 0.14;
        c.tx += (tgt.tx - c.tx) * ease;
        c.ty += (tgt.ty - c.ty) * ease;
        c.scale += (tgt.scale - c.scale) * ease;
        if (
          Math.abs(c.tx - tgt.tx) < 0.4 &&
          Math.abs(c.ty - tgt.ty) < 0.4 &&
          Math.abs(c.scale - tgt.scale) < 0.0025
        ) {
          cameraRef.current = { ...tgt };
          targetCamRef.current = null;
        }
      }

      if (warpAlphaRef.current > 0.005) {
        warpAlphaRef.current *= 0.88;
      } else {
        warpAlphaRef.current = 0;
      }

      const cam = cameraRef.current;
      const {
        selectedIds: sel,
        activeNodeId: actId,
        hoveredEntity: hov,
        showLabels: lblOn,
        zenMode: zen,
        canvasTheme: cTheme,
      } = propsRef.current;
      const isLight = cTheme === "light";
      const sprites = isLight ? allSprites.light : allSprites.dark;
      const edgePalette = isLight ? LIGHT_EDGE_COLORS : EDGE_COLORS;
      const uiFont =
        (typeof window !== "undefined" && window.getComputedStyle(canvas).fontFamily) ||
        'system-ui, -apple-system, "Segoe UI", sans-serif';

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cw = Math.max(1, Math.floor(rect.width));
      const ch = Math.max(1, Math.floor(rect.height));
      if (canvas.width !== Math.floor(cw * dpr) || canvas.height !== Math.floor(ch * dpr)) {
        canvas.width = Math.floor(cw * dpr);
        canvas.height = Math.floor(ch * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const zoomPct = Math.round(cam.scale * 100);
      if (zoomPct !== lastZoomPctRef.current) {
        lastZoomPctRef.current = zoomPct;
        onZoomChangeRef.current?.(zoomPct);
      }

      // 1. Background Void: Deep Obsidian Space (Dark) OR Alabaster Silver Celestial Atlas (Light)
      const bg = ctx.createRadialGradient(cw * 0.5, ch * 0.5, 0, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.85);
      if (isLight) {
        bg.addColorStop(0, "#fcfdff");
        bg.addColorStop(0.58, "#f3f6fb");
        bg.addColorStop(1, "#e9eef7");
      } else {
        bg.addColorStop(0, "#101728");
        bg.addColorStop(0.55, "#0a0d16");
        bg.addColorStop(1, "#08090e");
      }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);

      // 2. Parallax Distant Starfield / Celestial Atlas Micro-Dots
      for (let i = 0; i < DEEP_BG_STARS.length; i++) {
        const s = DEEP_BG_STARS[i];
        const px = (((s.u * cw + cam.tx * 0.03) % cw) + cw) % cw;
        const py = (((s.v * ch + cam.ty * 0.03) % ch) + ch) % ch;
        const twinkle = 0.8 + 0.2 * Math.sin(tSec * 1.2 + i * 2.3);
        ctx.fillStyle = isLight
          ? `rgba(71, 85, 130, ${(s.a * 0.42 * twinkle).toFixed(2)})`
          : `rgba(${s.tint}, ${(s.a * twinkle).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(px, py, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(cam.tx, cam.ty);
      ctx.scale(cam.scale, cam.scale);

      // 3. 2D Bridge Holographic Polar Star Table (Obsidian Holo OR Silver-Cobalt Astronomical Atlas!)
      const R = sc.tableRadius;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, Math.PI * 2);
      ctx.clip();

      const gridStep = 64;
      ctx.strokeStyle = isLight ? "rgba(59, 89, 245, 0.048)" : "rgba(124, 180, 255, 0.036)";
      ctx.lineWidth = 1 / cam.scale;
      ctx.beginPath();
      for (let gx = -Math.ceil(R / gridStep) * gridStep; gx <= R; gx += gridStep) {
        ctx.moveTo(gx, -R);
        ctx.lineTo(gx, R);
      }
      for (let gy = -Math.ceil(R / gridStep) * gridStep; gy <= R; gy += gridStep) {
        ctx.moveTo(-R, gy);
        ctx.lineTo(R, gy);
      }
      ctx.stroke();

      // Slow rotating holographic bridge radar sweep wedge
      const sweepAng = (tSec * 0.22) % (Math.PI * 2);
      ctx.save();
      ctx.rotate(sweepAng);
      const sweepGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
      if (isLight) {
        sweepGrad.addColorStop(0, "rgba(77, 107, 254, 0.075)");
        sweepGrad.addColorStop(0.65, "rgba(77, 107, 254, 0.032)");
        sweepGrad.addColorStop(1, "rgba(77, 107, 254, 0)");
      } else {
        sweepGrad.addColorStop(0, "rgba(116, 178, 255, 0.065)");
        sweepGrad.addColorStop(0.65, "rgba(116, 178, 255, 0.03)");
        sweepGrad.addColorStop(1, "rgba(116, 178, 255, 0)");
      }
      ctx.fillStyle = sweepGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, R, -0.45, 0);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = isLight ? "rgba(77, 107, 254, 0.22)" : "rgba(148, 206, 255, 0.18)";
      ctx.lineWidth = 1.2 / cam.scale;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(R, 0);
      ctx.stroke();
      ctx.restore();

      const pulseFrac = (tSec * 0.11) % 1;
      ctx.strokeStyle = isLight
        ? `rgba(77, 107, 254, ${((1 - pulseFrac) * 0.13).toFixed(3)})`
        : `rgba(148, 206, 255, ${((1 - pulseFrac) * 0.1).toFixed(3)})`;
      ctx.lineWidth = 1.4 / cam.scale;
      ctx.beginPath();
      ctx.arc(0, 0, R * pulseFrac, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Concentric polar range rings
      const ringFracs = [0.22, 0.46, 0.72, 0.94, 1.0];
      ringFracs.forEach((f, idx) => {
        ctx.strokeStyle = isLight
          ? idx === 4
            ? "rgba(59, 89, 245, 0.24)"
            : "rgba(59, 89, 245, 0.11)"
          : idx === 4
            ? "rgba(130, 188, 255, 0.24)"
            : "rgba(124, 180, 255, 0.1)";
        ctx.lineWidth = (idx === 4 ? 1.3 : 1) / cam.scale;
        ctx.beginPath();
        ctx.arc(0, 0, R * f, 0, Math.PI * 2);
        ctx.stroke();
      });

      // 12 radial azimuth spokes + outer precision compass degree ticks
      ctx.strokeStyle = isLight ? "rgba(59, 89, 245, 0.08)" : "rgba(124, 180, 255, 0.075)";
      ctx.lineWidth = 1 / cam.scale;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        ctx.moveTo(Math.cos(a) * R * 0.16, Math.sin(a) * R * 0.16);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      ctx.stroke();

      ctx.strokeStyle = isLight ? "rgba(59, 89, 245, 0.22)" : "rgba(148, 206, 255, 0.22)";
      ctx.lineWidth = 1 / cam.scale;
      ctx.beginPath();
      for (let deg = 0; deg < 360; deg += 5) {
        const a = (deg * Math.PI) / 180;
        const major = deg % 30 === 0;
        const inner = R * (major ? 0.955 : 0.98);
        ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      ctx.stroke();

      // 4. Curved Glowing Hyperlanes (Aggregated across blurred galaxies + Exact between direct files!)
      const focusId = hov?.id || (sc.isFocusMode ? null : actId) || null;
      const maxAmbientLanes = sc.isFocusMode ? sc.lanes.length : 16;
      const drawnLanes = focusId
        ? sc.lanes.filter((l) => l.fromId === focusId || l.toId === focusId).slice(0, sc.isFocusMode ? 80 : 32)
        : sc.lanes.slice(0, maxAmbientLanes);

      // Always keep dim ambient lanes behind when hovering so the cosmos doesn't flash abruptly
      const lanesToRender = focusId
        ? [
            ...sc.lanes.slice(0, maxAmbientLanes).map((l) => ({ lane: l, hot: l.fromId === focusId || l.toId === focusId })),
            ...drawnLanes
              .filter((l) => !sc.lanes.slice(0, maxAmbientLanes).includes(l))
              .map((l) => ({ lane: l, hot: true })),
          ]
        : sc.lanes.slice(0, maxAmbientLanes).map((l) => ({
            lane: l,
            hot: sc.isFocusMode && (l.fromId === sc.focusCenterId || l.toId === sc.focusCenterId),
          }));

      for (let i = 0; i < lanesToRender.length; i++) {
        const { lane, hot } = lanesToRender[i];
        const col = edgePalette[lane.kind] ?? (isLight ? "#3b59f5" : "#5ce8ff");
        const alpha = focusId
          ? hot
            ? 0.9
            : sc.isFocusMode
              ? 0.16
              : 0.1
          : sc.isFocusMode
            ? hot
              ? 0.78
              : 0.42
            : lane.isAggregate
              ? isLight
                ? 0.42
                : 0.34
              : isLight
                ? 0.38
                : 0.3;

        ctx.save();
        ctx.strokeStyle = col;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = (hot ? 2.0 : lane.isAggregate ? 1.35 : 1.15) / cam.scale;
        if (lane.kind === "similar") ctx.setLineDash([5 / cam.scale, 5 / cam.scale]);
        ctx.beginPath();
        ctx.moveTo(lane.x1, lane.y1);
        ctx.quadraticCurveTo(lane.cx, lane.cy, lane.x2, lane.y2);
        ctx.stroke();

        // Crisp directional arrowhead in Focus Graph Mode so tracing chains (source -> target) is unambiguous!
        if (sc.isFocusMode && (!focusId || hot)) {
          const tArr = 0.86;
          const invA = 1 - tArr;
          const ax = invA * invA * lane.x1 + 2 * invA * tArr * lane.cx + tArr * tArr * lane.x2;
          const ay = invA * invA * lane.y1 + 2 * invA * tArr * lane.cy + tArr * tArr * lane.y2;
          const tx = 2 * invA * (lane.cx - lane.x1) + 2 * tArr * (lane.x2 - lane.cx);
          const ty = 2 * invA * (lane.cy - lane.y1) + 2 * tArr * (lane.y2 - lane.cy);
          const ang = Math.atan2(ty, tx);
          const aLen = 8.5 / cam.scale;
          ctx.setLineDash([]);
          ctx.fillStyle = col;
          ctx.globalAlpha = Math.min(1, alpha + 0.12);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(ax - aLen * Math.cos(ang - 0.42), ay - aLen * Math.sin(ang - 0.42));
          ctx.lineTo(ax - aLen * Math.cos(ang + 0.42), ay - aLen * Math.sin(ang + 0.42));
          ctx.closePath();
          ctx.fill();
        }

        // Flowing glowing energy pulse bead gliding along the curve!
        if (!focusId || hot) {
          const speed = hot ? 0.38 : 0.16;
          const t = (tSec * speed + (i * 0.37) % 1) % 1;
          const inv = 1 - t;
          const px = inv * inv * lane.x1 + 2 * inv * t * lane.cx + t * t * lane.x2;
          const py = inv * inv * lane.y1 + 2 * inv * t * lane.cy + t * t * lane.y2;
          ctx.globalAlpha = hot ? 0.98 : 0.82;
          ctx.fillStyle = isLight ? col : "#ffffff";
          ctx.shadowColor = col;
          ctx.shadowBlur = isLight ? 6 : 10;
          ctx.beginPath();
          ctx.arc(px, py, (hot ? 2.8 : 2.1) / cam.scale, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Focus Graph Center Beacon Ring at (0, 0)
      if (sc.isFocusMode) {
        ctx.save();
        ctx.strokeStyle = isLight ? "rgba(217, 119, 6, 0.55)" : "rgba(255, 209, 102, 0.55)";
        ctx.lineWidth = 1.4 / cam.scale;
        ctx.setLineDash([6 / cam.scale, 5 / cam.scale]);
        ctx.beginPath();
        ctx.arc(0, 0, 26 / cam.scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.rotate(-tSec * 0.45);
        ctx.strokeStyle = isLight ? "rgba(59, 89, 245, 0.65)" : "rgba(92, 232, 255, 0.72)";
        ctx.lineWidth = 1.6 / cam.scale;
        ctx.beginPath();
        ctx.arc(0, 0, 34 / cam.scale, 0, Math.PI * 0.42);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 34 / cam.scale, Math.PI, Math.PI * 1.42);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Blurred Subdirectory Galaxies (Additive Nebula on Dark OR Soft Watercolor Nebula Wash on Light!)
      const blendMode: GlobalCompositeOperation = isLight ? "source-over" : "lighter";
      for (const g of sc.galaxies) {
        const isHov = hov?.kind === "galaxy" && hov.id === g.id;
        const breathe = 1 + 0.025 * Math.sin(tSec * 0.9 + g.tilt * 3);
        const r = g.radius * breathe;
        const gAccent = isLight ? LIGHT_SPECTRAL_HEX[g.spectral] : g.color;

        ctx.save();
        ctx.translate(g.x, g.y);

        ctx.save();
        ctx.globalCompositeOperation = blendMode;
        ctx.rotate(g.tilt + tSec * 0.012);
        const neb = sprites.nebulas[g.spectral];

        ctx.globalAlpha = isHov ? (isLight ? 1.0 : 0.92) : isLight ? 0.88 : 0.72;
        ctx.drawImage(neb, -r * 1.38, -r * 1.02, r * 2.76, r * 2.04);

        ctx.globalAlpha = isHov ? 0.62 : isLight ? 0.55 : 0.38;
        ctx.drawImage(neb, -r * 0.95, -r * 1.12, r * 2.25, r * 1.85);

        ctx.globalAlpha = isHov ? 0.82 : isLight ? 0.65 : 0.52;
        const coreSprite = g.coreCount > 0 ? sprites.glows.gold : sprites.glows[g.spectral];
        const coreR = Math.max(18, r * 0.42);
        ctx.drawImage(coreSprite, -coreR, -coreR, coreR * 2, coreR * 2);
        ctx.restore();

        // Symbolic blurred stardust motes inside the galaxy
        ctx.save();
        ctx.globalCompositeOperation = blendMode;
        for (let m = 0; m < g.motes.length; m++) {
          const mt = g.motes[m];
          const tw = 0.75 + 0.25 * Math.sin(tSec * 1.4 + mt.phase);
          const spr = sprites.pinpoints[mt.tint];
          const sz = mt.r * (isLight ? 3.0 : 3.4);
          ctx.globalAlpha = mt.a * tw * (isHov ? 1.2 : isLight ? 0.78 : 0.92);
          ctx.drawImage(spr, mt.ox - sz * 0.5, mt.oy - sz * 0.5, sz, sz);
        }

        if (g.coreCount > 0) {
          const dots = Math.min(3, g.coreCount);
          for (let c = 0; c < dots; c++) {
            const ang = (c / dots) * Math.PI * 2 + 0.6;
            const cr = dots === 1 ? 0 : r * 0.16;
            const cx = Math.cos(ang) * cr;
            const cy = Math.sin(ang) * cr;
            const pulse = 0.8 + 0.2 * Math.sin(tSec * 2.2 + c);
            ctx.globalAlpha = 0.85 * pulse;
            const gs = 18;
            ctx.drawImage(sprites.glows.gold, cx - gs / 2, cy - gs / 2, gs, gs);
          }
        }
        ctx.restore();

        // Delicate Holographic Orbital Targeting Frame around the galaxy
        ctx.strokeStyle = gAccent;
        ctx.globalAlpha = isHov ? 0.85 : isLight ? 0.28 : 0.2;
        ctx.lineWidth = (isHov ? 1.6 : 1) / cam.scale;
        ctx.setLineDash([7 / cam.scale, 6 / cam.scale]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.98, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        if (isHov) {
          ctx.save();
          ctx.rotate(tSec * 0.9);
          ctx.strokeStyle = isLight ? "#3b59f5" : "#ffffff";
          ctx.globalAlpha = 0.85;
          ctx.lineWidth = 1.8 / cam.scale;
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.07, 0, Math.PI * 0.42);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, r * 1.07, Math.PI, Math.PI * 1.42);
          ctx.stroke();
          ctx.restore();

          ctx.strokeStyle = gAccent;
          ctx.globalAlpha = 0.95;
          ctx.lineWidth = 1.8 / cam.scale;
          for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) / 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92);
            ctx.lineTo(Math.cos(a) * r * 1.13, Math.sin(a) * r * 1.13);
            ctx.stroke();
          }
        }

        ctx.restore();
      }

      // 6. Direct Single-File Stars
      ctx.save();
      ctx.globalCompositeOperation = blendMode;
      for (const s of sc.stars) {
        const isSel = sel.has(s.id);
        const isAct = actId === s.id;
        const isHov = hov?.kind === "star" && hov.id === s.id;
        const tw = 0.86 + 0.14 * Math.sin(tSec * 2.1 + s.phase);
        const boost = isHov || isAct || isSel ? 1.35 : 1.0;

        if (s.isCore || s.isBright || isHov || isAct) {
          const glowSpr = sprites.glows[s.spectral];
          const gs = s.size * (s.isCore ? 8.5 : 5.4) * boost;
          ctx.globalAlpha = (s.isCore ? 0.85 : 0.52) * tw;
          ctx.drawImage(glowSpr, s.x - gs / 2, s.y - gs / 2, gs, gs);
        }

        const pinSpr = sprites.pinpoints[s.spectral];
        const ps = s.size * 4.2 * boost;
        ctx.globalAlpha = Math.min(1, s.alpha * tw * boost);
        ctx.drawImage(pinSpr, s.x - ps / 2, s.y - ps / 2, ps, ps);

        if (s.isCore) {
          const spLen = s.size * 3.8 * tw * boost;
          ctx.save();
          ctx.translate(s.x, s.y);
          ctx.strokeStyle = isLight ? "rgba(217, 119, 6, 0.92)" : "rgba(255, 240, 195, 0.92)";
          ctx.lineWidth = 1.25 / cam.scale;
          ctx.beginPath();
          ctx.moveTo(-spLen, 0);
          ctx.lineTo(spLen, 0);
          ctx.moveTo(0, -spLen);
          ctx.lineTo(0, spLen);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();

      // Selection / Active tactical corner brackets in world space
      const drawWorldBracket = (wx: number, wy: number, radiusPx: number, color: string, spin: number) => {
        const r = radiusPx / cam.scale;
        const seg = r * 0.48;
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(spin);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5 / cam.scale;
        for (let k = 0; k < 4; k++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(r, -r + seg);
          ctx.lineTo(r, -r);
          ctx.lineTo(r - seg, -r);
          ctx.stroke();
        }
        ctx.restore();
      };

      for (const id of sel) {
        const st = sc.starById.get(id);
        if (st) drawWorldBracket(st.x, st.y, st.isCore ? 15 : 11, isLight ? "#3b59f5" : "#7cc4ff", 0);
      }
      if (actId) {
        const st = sc.starById.get(actId);
        if (st) drawWorldBracket(st.x, st.y, st.isCore ? 18 : 14, isLight ? "#d97706" : "#e5bf6a", tSec * 0.55);
      }
      if (hov?.kind === "star") {
        const st = sc.starById.get(hov.id);
        if (st) drawWorldBracket(st.x, st.y, 15, isLight ? "#3b59f5" : "#7cc4ff", -tSec * 0.8);
      }

      ctx.restore(); // End world transform

      // 7. Pixel-Snapped Crisp Screen-Space HUD Labels, Tooltips & Box Marquee (hidden in Zen Mode!)
      if (!zen) {
        const toScreen = (wx: number, wy: number) => ({
          sx: Math.round(wx * cam.scale + cam.tx),
          sy: Math.round(wy * cam.scale + cam.ty),
        });

        const occupied: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
        const canPlace = (x1: number, y1: number, x2: number, y2: number) => {
          if (x2 < 8 || x1 > cw - 8 || y2 < 8 || y1 > ch - 8) return false;
          for (const b of occupied) {
            if (!(x2 < b.x1 - 5 || x1 > b.x2 + 5 || y2 < b.y1 - 4 || y1 > b.y2 + 4)) return false;
          }
          occupied.push({ x1, y1, x2, y2 });
          return true;
        };

        if (lblOn) {
          // A. Blurred Galaxy Directory Labels (pixel-snapped, crisp in both Light & Dark!)
          for (const g of sc.galaxies) {
            const p = toScreen(g.x, g.y + g.radius * 0.96);
            const isHov = hov?.kind === "galaxy" && hov.id === g.id;
            const gAccent = isLight ? LIGHT_SPECTRAL_HEX[g.spectral] : g.color;
            const isVg = g.node.kind === "virtual_group";
            const baseTitle = isVg ? `✦ ${g.title}` : g.title;
            const rawTitle = g.node.aiIgnored ? `⊘ ${baseTitle}` : baseTitle;
            const titleText = rawTitle.length > 22 ? `${rawTitle.slice(0, 21)}…` : rawTitle;
            const metaText = `${g.fileCount}`;

            ctx.font = `500 12px ${uiFont}`;
            const tw = Math.ceil(ctx.measureText(titleText).width);
            ctx.font = "500 11px ui-monospace, Consolas, monospace";
            const mw = Math.ceil(ctx.measureText(metaText).width);
            const pillW = tw + mw + 26;
            const lx = Math.round(p.sx - pillW / 2);
            const ly = Math.round(p.sy + 14);

            if (!isHov && !canPlace(lx, ly - 11, lx + pillW, ly + 11)) continue;

            ctx.save();
            ctx.fillStyle = isLight
              ? isHov
                ? "rgba(255, 255, 255, 0.98)"
                : "rgba(255, 255, 255, 0.88)"
              : isHov
                ? "rgba(22, 24, 32, 0.95)"
                : "rgba(18, 20, 27, 0.78)";
            ctx.strokeStyle = isHov
              ? gAccent
              : isLight
                ? "rgba(15, 23, 42, 0.14)"
                : "rgba(255, 255, 255, 0.14)";
            ctx.lineWidth = isHov ? 1.3 : 1;
            ctx.fillRect(lx, ly - 11, pillW, 22);
            ctx.strokeRect(lx + 0.5, ly - 10.5, pillW - 1, 21);

            ctx.fillStyle = gAccent;
            ctx.fillRect(lx, ly - 11, 3, 22);

            ctx.font = `500 12px ${uiFont}`;
            ctx.fillStyle = isLight ? "#18181b" : "#f3f4f6";
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.fillText(titleText, lx + 10, ly);

            ctx.font = "500 11px ui-monospace, Consolas, monospace";
            ctx.fillStyle = gAccent;
            ctx.fillText(metaText, lx + 16 + tw, ly);
            ctx.restore();
          }

          // B. Direct File Star Labels
          const maxFileLabels = sc.isFocusMode ? 80 : cam.scale > 1.35 ? 60 : cam.scale > 0.9 ? 28 : 16;
          const labelCandidates = [...sc.stars]
            .sort((a, b) => b.priority - a.priority)
            .slice(0, maxFileLabels);

          for (const s of labelCandidates) {
            const p = toScreen(s.x, s.y);
            const raw = s.node.displayTitle || s.node.name;
            const text = raw.length > 22 ? `${raw.slice(0, 21)}…` : raw;
            const display = s.isFocusCenter
              ? `◎ ${text}`
              : s.node.aiIgnored
                ? `⊘ ${text}`
                : s.isCore
                  ? `★ ${text}`
                  : text;
            ctx.font = s.isFocusCenter || s.isCore ? `600 12px ${uiFont}` : `400 11.5px ${uiFont}`;
            const tw = Math.ceil(ctx.measureText(display).width);
            const tx = Math.round(p.sx + (s.isFocusCenter ? 14 : 10));
            const ty = Math.round(p.sy);
            const boxH = sc.isFocusMode ? 24 : 18;
            if (!s.isFocusCenter && !canPlace(tx - 2, ty - boxH / 2, tx + tw + 6, ty + boxH / 2)) continue;
            if (s.isFocusCenter) occupied.push({ x1: tx - 2, y1: ty - 14, x2: tx + tw + 10, y2: ty + 14 });

            ctx.save();
            ctx.textAlign = "left";
            ctx.textBaseline = "middle";
            ctx.shadowColor = isLight ? "rgba(248, 250, 252, 0.96)" : "rgba(8, 10, 16, 0.96)";
            ctx.shadowBlur = isLight ? 4 : 5;
            ctx.fillStyle = isLight
              ? s.isFocusCenter || s.isCore
                ? "#b45309"
                : s.isWaste
                  ? "#94a3b8"
                  : "#1e293b"
              : s.isFocusCenter || s.isCore
                ? "#f5d78e"
                : s.isWaste
                  ? "rgba(148, 168, 198, 0.72)"
                  : "rgba(232, 238, 248, 0.92)";
            ctx.fillText(display, tx, sc.isFocusMode ? ty - 5 : ty);

            if (sc.isFocusMode) {
              const parts = s.node.relPath.split("/");
              const folderHint = parts.length > 1 ? parts.slice(0, -1).join("/") : "(根目录)";
              const shortDir = folderHint.length > 26 ? `…${folderHint.slice(folderHint.length - 25)}` : folderHint;
              ctx.font = "400 10px ui-monospace, Consolas, monospace";
              ctx.fillStyle = isLight ? "#64748b" : "rgba(148, 163, 184, 0.85)";
              ctx.fillText(shortDir, tx, ty + 9);
            }
            ctx.restore();
          }

          // C. Active / Hovered / Focus-Mode Hyperlane Badges
          const badgeLanes = focusId
            ? drawnLanes.slice(0, 10)
            : sc.isFocusMode
              ? sc.lanes.filter((l) => l.fromId === sc.focusCenterId || l.toId === sc.focusCenterId).slice(0, 14)
              : [];
          if (badgeLanes.length > 0) {
            for (const l of badgeLanes) {
              const mp = toScreen(
                0.25 * l.x1 + 0.5 * l.cx + 0.25 * l.x2,
                0.25 * l.y1 + 0.5 * l.cy + 0.25 * l.y2,
              );
              ctx.font = `500 10.5px ${uiFont}`;
              const tw = Math.ceil(ctx.measureText(l.label).width) + 12;
              const bx = Math.round(mp.sx - tw / 2);
              const by = Math.round(mp.sy - 8);
              if (!canPlace(bx, by - 1, bx + tw, by + 17)) continue;
              ctx.save();
              ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.94)" : "rgba(20, 22, 29, 0.92)";
              ctx.strokeStyle = edgePalette[l.kind] ?? (isLight ? "#3b59f5" : "#7cc4ff");
              ctx.lineWidth = 0.9;
              ctx.fillRect(bx, by, tw, 16);
              ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 15);
              ctx.fillStyle = isLight ? "#18181b" : "#f3f4f6";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText(l.label, mp.sx, mp.sy);
              ctx.restore();
            }
          }
        }

        // D. Rich Hover HUD Card (pixel-snapped, crisp in both Light & Dark!)
        if (hov) {
          if (hov.kind === "galaxy") {
            const g = sc.galaxyById.get(hov.id);
            if (g) {
              const gAccent = isLight ? LIGHT_SPECTRAL_HEX[g.spectral] : g.color;
              const p = toScreen(g.x, g.y - g.radius * 0.72);
              const cardW = 264;
              const lines: string[] = [
                `${g.fileCount} 个文件${g.subDirCount > 0 ? ` · ${g.subDirCount} 个子目录` : ""}${g.coreCount > 0 ? ` · ★ ${g.coreCount} 核心` : ""}`,
              ];
              if (g.topFiles.length > 0) lines.push(`代表：${g.topFiles.join(" / ")}`);
              const cardH = 54 + lines.length * 16;
              let cx = Math.round(p.sx - cardW / 2);
              let cy = Math.round(p.sy - cardH - 12);
              if (cx < 12) cx = 12;
              if (cx + cardW > cw - 12) cx = cw - cardW - 12;
              if (cy < 54) cy = Math.round(toScreen(g.x, g.y + g.radius).sy + 34);

              ctx.save();
              ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.97)" : "rgba(24, 25, 31, 0.95)";
              ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.16)";
              ctx.lineWidth = 1;
              ctx.fillRect(cx, cy, cardW, cardH);
              ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);
              ctx.fillStyle = gAccent;
              ctx.fillRect(cx, cy, 3, cardH);

              ctx.font = `600 12.5px ${uiFont}`;
              ctx.fillStyle = isLight ? "#18181b" : "#f3f4f6";
              ctx.textAlign = "left";
              ctx.textBaseline = "top";
              const title = g.title.length > 22 ? `${g.title.slice(0, 21)}…` : g.title;
              const prefix = g.node.kind === "virtual_group" ? "✦ AI 主题 · " : "📂 ";
              ctx.fillText(`${prefix}${title}`, cx + 11, cy + 9);

              ctx.font = `400 11.5px ${uiFont}`;
              ctx.fillStyle = isLight ? "#52525b" : "#a1a1aa";
              lines.forEach((ln, idx) => {
                const cut = ln.length > 34 ? `${ln.slice(0, 33)}…` : ln;
                ctx.fillText(cut, cx + 11, cy + 30 + idx * 16);
              });

              ctx.font = `500 11px ${uiFont}`;
              ctx.fillStyle = isLight ? "#3b59f5" : "#7cc4ff";
              ctx.fillText("点击进入 →", cx + 11, cy + cardH - 20);
              ctx.restore();
            }
          } else {
            const st = sc.starById.get(hov.id);
            if (st) {
              const p = toScreen(st.x, st.y);
              const title = st.node.displayTitle || st.node.name;
              const sub = st.node.relPath;
              const roleBadge =
                st.node.starRole === "core"
                  ? "★ 核心文件"
                  : st.node.starRole === "waste"
                    ? "旧版 / 冗余"
                    : st.node.roleLabel || "普通文件";

              ctx.font = `600 12px ${uiFont}`;
              const w1 = ctx.measureText(title).width;
              ctx.font = "400 11px ui-monospace, Consolas, monospace";
              const w2 = ctx.measureText(sub).width;
              const cardW = Math.round(Math.min(340, Math.max(w1 + 92, w2 + 24, 184)));
              const cardH = 50;
              let cx = Math.round(p.sx + 18);
              let cy = Math.round(p.sy - 25);
              if (cx + cardW > cw - 12) cx = Math.round(p.sx - cardW - 18);
              if (cy < 12) cy = 12;
              if (cy + cardH > ch - 12) cy = ch - cardH - 12;

              const accentCol = st.isCore ? (isLight ? "#d97706" : "#e5bf6a") : isLight ? "#3b59f5" : "#7cc4ff";
              ctx.save();
              ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.97)" : "rgba(24, 25, 31, 0.95)";
              ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.14)" : "rgba(255, 255, 255, 0.16)";
              ctx.lineWidth = 1;
              ctx.fillRect(cx, cy, cardW, cardH);
              ctx.strokeRect(cx + 0.5, cy + 0.5, cardW - 1, cardH - 1);
              ctx.fillStyle = accentCol;
              ctx.fillRect(cx, cy, 3, cardH);

              ctx.font = `600 12px ${uiFont}`;
              ctx.fillStyle = isLight ? "#18181b" : "#f3f4f6";
              ctx.textAlign = "left";
              ctx.textBaseline = "top";
              ctx.fillText(title.length > 26 ? `${title.slice(0, 25)}…` : title, cx + 10, cy + 8);

              ctx.font = `500 10.5px ${uiFont}`;
              ctx.fillStyle = accentCol;
              ctx.textAlign = "right";
              ctx.fillText(roleBadge, cx + cardW - 10, cy + 9);

              ctx.font = "400 11px ui-monospace, Consolas, monospace";
              ctx.fillStyle = isLight ? "#64748b" : "#a1a1aa";
              ctx.textAlign = "left";
              ctx.fillText(sub.length > 44 ? `…${sub.slice(sub.length - 43)}` : sub, cx + 10, cy + 28);
              ctx.restore();
            }
          }
        }

        // E. Box-Select Marquee Rectangle
        const d = dragRef.current;
        if (d && d.kind === "box" && d.moved) {
          const rx = Math.min(d.startX, d.curX);
          const ry = Math.min(d.startY, d.curY);
          const rw = Math.abs(d.curX - d.startX);
          const rh = Math.abs(d.curY - d.startY);
          ctx.save();
          ctx.fillStyle = "rgba(0, 229, 255, 0.12)";
          ctx.strokeStyle = "rgba(0, 229, 255, 0.85)";
          ctx.lineWidth = 1.2;
          ctx.setLineDash([5, 4]);
          ctx.fillRect(rx, ry, rw, rh);
          ctx.strokeRect(rx, ry, rw, rh);
          ctx.restore();
        }
      }

      // Subtle warp-entry cyan flash ring when jumping into a directory
      if (warpAlphaRef.current > 0.01) {
        const wa = warpAlphaRef.current;
        const wr = Math.max(cw, ch) * (0.55 - wa * 0.4);
        ctx.save();
        ctx.strokeStyle = `rgba(92, 232, 255, ${(wa * 0.45).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cw * 0.5, ch * 0.52, Math.max(10, wr), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    targetCamRef.current = null;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    dragRef.current = {
      kind: selectMode ? "box" : "pan",
      startX: sx,
      startY: sy,
      origTx: cameraRef.current.tx,
      origTy: cameraRef.current.ty,
      curX: sx,
      curY: sy,
      moved: false,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const d = dragRef.current;

    if (d) {
      d.curX = sx;
      d.curY = sy;
      if (Math.hypot(sx - d.startX, sy - d.startY) > 4) d.moved = true;
      if (d.kind === "pan") {
        cameraRef.current.tx = d.origTx + (sx - d.startX);
        cameraRef.current.ty = d.origTy + (sy - d.startY);
        return;
      }
      if (d.kind === "box") return;
    }

    const hit = hitTest(sx, sy);
    if (hit?.id !== hoveredEntity?.id || hit?.kind !== hoveredEntity?.kind) {
      setHoveredEntity(hit);
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    dragRef.current = null;
    if (!d) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (d.kind === "box" && d.moved) {
      const p1 = screenToWorld(Math.min(d.startX, sx), Math.min(d.startY, sy));
      const p2 = screenToWorld(Math.max(d.startX, sx), Math.max(d.startY, sy));
      const picked: string[] = [];
      for (const s of sceneRef.current.stars) {
        if (s.x >= p1.x && s.x <= p2.x && s.y >= p1.y && s.y <= p2.y) {
          picked.push(s.id);
        }
      }
      onBoxSelect(picked);
      return;
    }

    if (!d.moved) {
      const hit = hitTest(sx, sy);
      if (!hit) return;
      if (hit.kind === "galaxy") {
        // Direct, effortless single-click drill-down into blurred galaxy directory!
        onEnterDir(hit.id);
      } else {
        onSelectNode(hit.id, e.shiftKey || e.ctrlKey || e.metaKey);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    targetCamRef.current = null;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const cam = cameraRef.current;
    const factor = e.deltaY < 0 ? 1.13 : 0.88;
    const nextScale = Math.min(4.2, Math.max(0.2, cam.scale * factor));
    const wx = (sx - cam.tx) / cam.scale;
    const wy = (sy - cam.ty) / cam.scale;
    cameraRef.current = {
      scale: nextScale,
      tx: sx - wx * nextScale,
      ty: sy - wy * nextScale,
    };
  };

  const handleDoubleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = hitTest(sx, sy);
    if (hit && hit.kind === "star" && onFocusGraphNode) {
      // Double-click any star to smoothly center the Focus Graph on it (awesome for walking chains!)
      onFocusGraphNode(hit.id);
    }
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onContextGalaxy) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = hitTest(sx, sy);
    if (hit && hit.kind === "galaxy") {
      e.preventDefault();
      onContextGalaxy(hit.id, e.clientX, e.clientY);
    }
  };

  return (
    <div className="sm-canvas-wrap">
      <canvas
        ref={canvasRef}
        className="sm-canvas"
        style={{
          cursor: selectMode
            ? "crosshair"
            : hoveredEntity
              ? "pointer"
              : undefined,
        }}
        data-mode={selectMode ? "select" : "pan"}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onDoubleClick={handleDoubleClick}
        onContextMenu={handleContextMenu}
        onMouseLeave={() => {
          dragRef.current = null;
          setHoveredEntity(null);
        }}
        onWheel={handleWheel}
      />
    </div>
  );
});
