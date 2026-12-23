export type NodeKind = "directory" | "file" | "virtual_group";
export type PinState = "none" | "ai_draft" | "pinned";
export type StarRole = "core" | "normal" | "waste";
export type EdgeKind = "evolution" | "reference" | "input_for" | "companion" | "similar";

export interface OutlineItem {
  level: number;
  title: string;
}

export interface VersionMember {
  nodeId: string;
  name: string;
  relPath: string;
  modTimeUnix: number;
  size: number;
  similarity: number;
  reason: string;
}

export interface StarNode {
  id: string;
  parentId: string;
  virtualParent?: string;
  kind: NodeKind;
  name: string;
  displayTitle?: string;
  roleLabel?: string;
  summary?: string;
  note?: string;
  evidence?: string;
  relPath: string;
  absPath: string;
  extension?: string;
  depth: number;
  size: number;
  modTimeUnix: number;
  heat: number;
  gravityScore: number;
  starRole: StarRole;
  roleReason?: string;
  sector?: string;
  pinState: PinState;
  revealed: boolean;
  hidden: boolean;
  aiIgnored?: boolean;
  fileCount?: number;
  outline?: OutlineItem[];
  excerpt?: string;
  versionCount?: number;
  versions?: VersionMember[];
  duplicateOf?: string;
  contentHash?: string;
}

export interface StarEdge {
  id: string;
  sourceId: string;
  targetId: string;
  kind: EdgeKind;
  label: string;
  reason: string;
  confidence: number;
  hard: boolean;
  pinState: PinState;
}

export interface WorkspaceStats {
  totalFiles: number;
  totalDirs: number;
  coreCount: number;
  wasteCount: number;
  duplicateCount: number;
  capsuleCount: number;
  hardEdgeCount: number;
  revealedCount: number;
  pinnedCount: number;
  skippedCount: number;
}

export interface StarMapSnapshot {
  workspaceId: string;
  rootPath: string;
  rootName: string;
  scannedAtUnix: number;
  scanMs: number;
  stats: WorkspaceStats;
  coreNodeIds: string[];
  wasteNodeIds: string[];
  nodes: StarNode[];
  edges: StarEdge[];
}

export interface BranchBriefItem {
  id: string;
  kind: NodeKind;
  name: string;
  relPath: string;
  ext?: string;
  daysAgo: number;
  sizeKb: number;
  gravity: number;
  localHint: StarRole;
  hintReason?: string;
  versions?: number;
  outlines?: string[];
  excerpt?: string;
  hardLinks?: string[];
  clusterHint?: string;
  cached?: boolean;
}

export interface BranchBriefPayload {
  workspaceId: string;
  branchId: string;
  branchName: string;
  branchRelPath: string;
  totalCandidates: number;
  includedCount: number;
  truncated: boolean;
  estimatedTokens: number;
  tokenBudget: number;
  items: BranchBriefItem[];
  existingPinned?: string[];
}

export interface RevealProposal {
  workspaceId: string;
  branchId: string;
  branchSummary?: string;
  branchRole?: string;
  virtualGroups?: Array<{
    id?: string;
    title: string;
    roleLabel?: string;
    summary?: string;
    memberIds: string[];
  }>;
  nodeUpdates?: Array<{
    id: string;
    displayTitle?: string;
    roleLabel?: string;
    summary?: string;
    evidence?: string;
    starRole?: StarRole;
    roleReason?: string;
  }>;
  edges?: Array<{
    sourceId: string;
    targetId: string;
    kind: EdgeKind;
    label: string;
    reason: string;
    confidence?: number;
  }>;
  modelUsed?: string;
}

export interface OverlayPatch {
  workspaceId: string;
  nodeId: string;
  displayTitle?: string;
  roleLabel?: string;
  summary?: string;
  note?: string;
  starRole?: StarRole;
  roleReason?: string;
  pinState?: PinState;
  hidden?: boolean;
  aiIgnored?: boolean;
  virtualParent?: string;
}

export interface ContextExportResult {
  promptText: string;
  filePaths: string[];
  nodeCount: number;
  mode: "files" | "summary";
}

export interface RevealResponse {
  snapshot: StarMapSnapshot;
  briefTokens: number;
  modelUsed: string;
  mode: "dsh_llm" | "local_fallback";
}

export interface FolderEntry {
  name: string;
  path: string;
}

export interface FolderBreadcrumb {
  name: string;
  path: string;
}

export interface FolderListing {
  path: string;
  parent: string;
  breadcrumbs?: FolderBreadcrumb[];
  folders: FolderEntry[];
  truncated?: boolean;
}

export interface RecentWorkspace {
  archiveId: string;
  name: string;
  path: string;
  lastOpenedAt: number;
  fileCount: number;
  coreCount: number;
}

export interface QuickPlaces {
  recent: RecentWorkspace[];
  shortcuts: FolderEntry[];
  drives: FolderEntry[];
}

export interface ScanProgress {
  requestId?: string;
  phase: "scanning" | "analyzing" | "ranking" | "done";
  percent: number;
  scannedFiles: number;
  scannedDirs: number;
  currentPath?: string;
  message: string;
}

export interface AIFileCard {
  contentHash: string;
  displayTitle: string;
  subjectDomain?: string;
  artifactType?: string;
  roleLabel?: string;
  summary: string;
  entities?: string[];
  keywords?: string[];
  maturity?: "final" | "wip" | "reference" | "draft_or_old";
  modelUsed?: string;
  updatedAtUnix?: number;
}

export interface AIGalaxyFileDigest {
  id: string;
  contentHash: string;
  name: string;
  relPath: string;
  ext?: string;
  sizeKb: number;
  daysAgo: number;
  largeDoc?: boolean;
  outlines?: string[];
  digest: string;
  hardLinks?: string[];
}

export interface AIGalaxyFileStub {
  id: string;
  contentHash?: string;
  name: string;
  relPath: string;
  ext?: string;
  sizeKb: number;
  daysAgo: number;
  binaryOrMedia?: boolean;
  largeDoc?: boolean;
  localHint: StarRole;
  hintReason?: string;
  gravity: number;
  hardLinks?: string[];
}

export interface AIGalaxyPlan {
  workspaceId: string;
  branchId: string;
  branchName: string;
  branchRelPath: string;
  tier: "green" | "yellow" | "red";
  tierMessage: string;
  totalFiles: number;
  readableFiles: number;
  cachedFiles: number;
  needAnalyzeFiles: number;
  binaryFiles: number;
  largeDocFiles: number;
  ignoredFiles?: number;
  ignoredPaths?: string[];
  estimatedBatches: number;
  cachedCards?: Record<string, AIFileCard>;
  itemsToAnalyze?: AIGalaxyFileDigest[];
  allFileStubs?: AIGalaxyFileStub[];
}

export interface AIGalaxyScopeMeta {
  scopeBranchId: string;
  scopeName: string;
  scopeRelPath: string;
  generatedAtUnix: number;
  modelUsed: string;
  galaxyCount: number;
  totalFiles: number;
}

export interface AIGalaxySnapshot extends StarMapSnapshot {
  scopeBranchId: string;
  scopeName: string;
  scopeRelPath: string;
  generatedAtUnix: number;
  modelUsed: string;
  overviewSummary?: string;
  analyzedFiles: number;
  cachedFiles: number;
  binaryFiles: number;
  galaxyCount: number;
}

export interface AIGalaxyGetResult {
  hasGalaxy: boolean;
  snapshot?: AIGalaxySnapshot;
  scopes: AIGalaxyScopeMeta[];
}

export interface AIGalaxyProgress {
  stage: "prepare" | "map" | "induct" | "assign" | "verify" | "relations" | "commit" | "done";
  percent: number;
  completedFiles: number;
  totalFiles: number;
  currentBatch?: number;
  totalBatches?: number;
  currentGalaxy?: string;
  modelUsed?: string;
  message: string;
}
