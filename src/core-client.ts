import { spawn as nodeSpawn, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import type { Readable, Writable } from "node:stream";

export const PROTOCOL_VERSION = 1;
export const SERVICE_NAME = "tianshu_core";

export interface DshSubprocessHandle {
  stdin?: Writable;
  stdout?: Readable;
  done: Promise<{ exitCode?: number | null; signal?: string | null }>;
  terminate(): void;
  waitForExit(signal?: AbortSignal): Promise<boolean>;
}

export interface DshSubprocessService {
  spawn(options: {
    argv: string[];
    cwd: string;
    stdio: { stdin: "pipe"; stdout: "pipe"; stderr: "inherit" };
    graceMs?: number;
  }): DshSubprocessHandle;
}

interface PendingCall {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
  removeAbort?: () => void;
}

function wrapNodeChild(child: ChildProcess): DshSubprocessHandle {
  const done = new Promise<{ exitCode?: number | null; signal?: string | null }>((resolve, reject) => {
    child.once("exit", (code, signal) => resolve({ exitCode: code, signal }));
    child.once("error", reject);
  });
  return {
    stdin: child.stdin ?? undefined,
    stdout: child.stdout ?? undefined,
    done,
    terminate() {
      if (!child.killed) child.kill();
    },
    async waitForExit(signal?: AbortSignal) {
      if (child.exitCode !== null) return true;
      return new Promise<boolean>((resolve) => {
        const onExit = () => resolve(true);
        const onAbort = () => {
          child.off("exit", onExit);
          resolve(false);
        };
        child.once("exit", onExit);
        if (signal) {
          if (signal.aborted) {
            onAbort();
            return;
          }
          signal.addEventListener("abort", onAbort, { once: true });
        }
      });
    },
  };
}

export class CoreClient {
  readonly #subprocess?: DshSubprocessService;
  readonly #executable: string;
  readonly #cwd: string;
  readonly #dataDir: string;
  #handle?: DshSubprocessHandle;
  #pending = new Map<string, PendingCall>();
  #listeners = new Set<(method: string, params: unknown) => void>();
  #seq = 0;
  #disposed = false;
  #starting?: Promise<void>;

  constructor(options: {
    subprocess?: DshSubprocessService;
    executable: string;
    cwd: string;
    dataDir: string;
  }) {
    this.#subprocess = options.subprocess;
    this.#executable = options.executable;
    this.#cwd = options.cwd;
    this.#dataDir = options.dataDir;
  }

  get isRunning(): boolean {
    return this.#handle !== undefined && !this.#disposed;
  }

  onNotification(listener: (method: string, params: unknown) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async ensureStarted(): Promise<void> {
    if (this.#disposed) throw new Error("tianshu core client is disposed");
    if (this.#handle !== undefined) return;
    if (this.#starting) return this.#starting;
    this.#starting = this.#startInternal().finally(() => {
      this.#starting = undefined;
    });
    return this.#starting;
  }

  async #startInternal(): Promise<void> {
    const argv = [this.#executable, "--data-dir", this.#dataDir];
    const handle = this.#subprocess
      ? this.#subprocess.spawn({
          argv,
          cwd: this.#cwd,
          stdio: { stdin: "pipe", stdout: "pipe", stderr: "inherit" },
          graceMs: 5000,
        })
      : wrapNodeChild(
          nodeSpawn(argv[0], argv.slice(1), {
            cwd: this.#cwd,
            stdio: ["pipe", "pipe", "inherit"],
          }),
        );

    if (!handle.stdin || !handle.stdout) {
      handle.terminate();
      throw new Error("tianshu core failed to open stdio pipes");
    }

    this.#handle = handle;
    const rl = createInterface({ input: handle.stdout, crlfDelay: Infinity });
    rl.on("line", (line) => this.#acceptLine(line));

    handle.done.then(
      (outcome) => {
        if (this.#handle === handle) this.#handle = undefined;
        this.#failAll(new Error(`tianshu core exited (${outcome.exitCode ?? outcome.signal ?? "unknown"})`));
      },
      (err) => {
        if (this.#handle === handle) this.#handle = undefined;
        this.#failAll(err instanceof Error ? err : new Error(String(err)));
      },
    );

    const handshake = await this.call<{ protocolVersion: number; service: string }>("system.handshake", {
      protocolVersion: PROTOCOL_VERSION,
    });
    if (handshake.protocolVersion !== PROTOCOL_VERSION || handshake.service !== SERVICE_NAME) {
      await this.dispose();
      throw new Error("tianshu core protocol mismatch");
    }
  }

  async call<T = unknown>(method: string, params?: unknown, timeoutMs = 20000, signal?: AbortSignal): Promise<T> {
    if (method !== "system.handshake" && method !== "system.shutdown") {
      await this.ensureStarted();
    }
    const handle = this.#handle;
    if (!handle?.stdin) {
      throw new Error("tianshu core is not running");
    }
    if (signal?.aborted) {
      throw signal.reason instanceof Error ? signal.reason : new Error("Operation aborted");
    }

    const id = `sm-${++this.#seq}`;
    const payload = params === undefined ? { id, method } : { id, method, params };

    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const p = this.#pending.get(id);
        if (!p) return;
        this.#pending.delete(id);
        p.removeAbort?.();
        reject(new Error(`tianshu core timeout: ${method}`));
      }, timeoutMs);

      const onAbort = () => {
        const p = this.#pending.get(id);
        if (!p) return;
        clearTimeout(p.timer);
        this.#pending.delete(id);
        reject(signal?.reason instanceof Error ? signal.reason : new Error("Operation aborted"));
      };

      if (signal) signal.addEventListener("abort", onAbort, { once: true });

      this.#pending.set(id, {
        resolve: (v) => resolve(v as T),
        reject,
        timer,
        removeAbort: signal ? () => signal.removeEventListener("abort", onAbort) : undefined,
      });

      handle.stdin!.write(`${JSON.stringify(payload)}\n`, (err) => {
        if (!err) return;
        const p = this.#pending.get(id);
        if (!p) return;
        clearTimeout(p.timer);
        this.#pending.delete(id);
        p.removeAbort?.();
        p.reject(err);
      });
    });
  }

  #acceptLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;
    let parsed: {
      id?: string;
      method?: string;
      params?: unknown;
      result?: unknown;
      error?: { code?: string; message?: string };
    };
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return;
    }
    // Server-initiated notification (e.g. workspace.progress)
    if (!parsed.id && parsed.method) {
      for (const listener of this.#listeners) {
        try {
          listener(parsed.method, parsed.params);
        } catch {
          // ignore listener error
        }
      }
      return;
    }
    if (!parsed.id) return;
    const pending = this.#pending.get(parsed.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    this.#pending.delete(parsed.id);
    pending.removeAbort?.();
    if (parsed.error) {
      pending.reject(new Error(parsed.error.message || parsed.error.code || "core error"));
    } else {
      pending.resolve(parsed.result);
    }
  }

  #failAll(err: Error): void {
    for (const [, p] of this.#pending) {
      clearTimeout(p.timer);
      p.removeAbort?.();
      p.reject(err);
    }
    this.#pending.clear();
  }

  async dispose(): Promise<void> {
    if (this.#disposed) return;
    this.#disposed = true;
    const handle = this.#handle;
    this.#handle = undefined;
    if (!handle) return;
    try {
      await Promise.race([
        new Promise<void>((resolve) => {
          handle.stdin?.write(`${JSON.stringify({ id: "shutdown", method: "system.shutdown" })}\n`, () => resolve());
        }),
        new Promise<void>((resolve) => setTimeout(resolve, 600)),
      ]);
    } finally {
      handle.stdin?.end();
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 1800);
      try {
        const exited = await handle.waitForExit(ac.signal);
        if (!exited) handle.terminate();
      } finally {
        clearTimeout(timer);
      }
      this.#failAll(new Error("tianshu core disposed"));
    }
  }
}
