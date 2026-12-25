import { IncomingMessage, ServerResponse } from "node:http";
import { Readable, Writable } from "node:stream";

//#region src/core-client.d.ts
interface DshSubprocessHandle {
  stdin?: Writable;
  stdout?: Readable;
  done: Promise<{
    exitCode?: number | null;
    signal?: string | null;
  }>;
  terminate(): void;
  waitForExit(signal?: AbortSignal): Promise<boolean>;
}
interface DshSubprocessService {
  spawn(options: {
    argv: string[];
    cwd: string;
    stdio: {
      stdin: "pipe";
      stdout: "pipe";
      stderr: "inherit";
    };
    graceMs?: number;
  }): DshSubprocessHandle;
}
//#endregion
//#region src/types.d.ts
type StarRole = "core" | "normal" | "waste";
type EdgeKind = "evolution" | "reference" | "input_for" | "companion" | "similar";
interface AIFileCard {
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
interface AIGalaxyFileDigest {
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
interface AIGalaxyFileStub {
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
interface AIGalaxyPlan {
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
interface AIGalaxyProgress {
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
//#endregion
//#region src/llm-reveal.d.ts
interface DshLlmModelInfo {
  id?: string;
  model?: string;
  provider?: string;
}
interface DshLlmService {
  stream(options: {
    provider: string;
    model: string;
    system?: string;
    messages: Array<{
      role: "user" | "assistant" | "system";
      content: Array<{
        type: "text";
        text: string;
      }>;
    }>;
    temperature?: number;
    maxTokens?: number;
    reasoningEffort?: "off" | "low" | "medium" | "high";
    signal?: AbortSignal;
    purpose?: string;
  }): AsyncIterable<Record<string, unknown>> | Promise<AsyncIterable<Record<string, unknown>>>;
  listModels?(provider?: string): Promise<DshLlmModelInfo[]> | DshLlmModelInfo[];
  listProviders?(): string[];
  providers?: Map<string, unknown> | Record<string, unknown>;
}
//#endregion
//#region src/ai-galaxy.d.ts
interface AIGalaxyCommitPayload {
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
declare function runAiGalaxyPipeline(options: {
  llm?: DshLlmService;
  plan: AIGalaxyPlan;
  preferredRoute?: {
    provider?: string;
    model?: string;
  };
  strictRoute?: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: AIGalaxyProgress) => void;
  onSaveCardsBatch?: (cards: AIFileCard[]) => Promise<void>;
}): Promise<AIGalaxyCommitPayload>;
//#endregion
//#region src/index.d.ts
declare const name = "tianshu-dsh";
declare const inject: readonly ["subprocess", "tools", "webServer", "llm"];
interface DshPluginContext {
  subprocess: DshSubprocessService;
  tools: {
    register(tool: unknown): () => void;
  };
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
  logger?: {
    info(msg: string): void;
    error(msg: string): void;
    warn?(msg: string): void;
  };
  effect(fn: () => void | (() => void | Promise<void>), label?: string): void;
}
declare function apply(ctx: DshPluginContext): void;
//#endregion
export { apply, inject, name, runAiGalaxyPipeline };