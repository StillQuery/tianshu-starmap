import { chmod, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { dshHomePath } from "@deepseek-ai/dsh-home-paths";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

//#region src/core-client.ts
const PROTOCOL_VERSION = 1;
const SERVICE_NAME = "tianshu_core";
function wrapNodeChild(child) {
	const done = new Promise((resolve, reject) => {
		child.once("exit", (code, signal) => resolve({
			exitCode: code,
			signal
		}));
		child.once("error", reject);
	});
	return {
		stdin: child.stdin ?? void 0,
		stdout: child.stdout ?? void 0,
		done,
		terminate() {
			if (!child.killed) child.kill();
		},
		async waitForExit(signal) {
			if (child.exitCode !== null) return true;
			return new Promise((resolve) => {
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
		}
	};
}
var CoreClient = class {
	#subprocess;
	#executable;
	#cwd;
	#dataDir;
	#handle;
	#pending = /* @__PURE__ */ new Map();
	#listeners = /* @__PURE__ */ new Set();
	#seq = 0;
	#disposed = false;
	#starting;
	constructor(options) {
		this.#subprocess = options.subprocess;
		this.#executable = options.executable;
		this.#cwd = options.cwd;
		this.#dataDir = options.dataDir;
	}
	get isRunning() {
		return this.#handle !== void 0 && !this.#disposed;
	}
	onNotification(listener) {
		this.#listeners.add(listener);
		return () => this.#listeners.delete(listener);
	}
	async ensureStarted() {
		if (this.#disposed) throw new Error("tianshu core client is disposed");
		if (this.#handle !== void 0) return;
		if (this.#starting) return this.#starting;
		this.#starting = this.#startInternal().finally(() => {
			this.#starting = void 0;
		});
		return this.#starting;
	}
	async #startInternal() {
		const argv = [
			this.#executable,
			"--data-dir",
			this.#dataDir
		];
		const handle = this.#subprocess ? this.#subprocess.spawn({
			argv,
			cwd: this.#cwd,
			stdio: {
				stdin: "pipe",
				stdout: "pipe",
				stderr: "inherit"
			},
			graceMs: 5e3
		}) : wrapNodeChild(spawn(argv[0], argv.slice(1), {
			cwd: this.#cwd,
			stdio: [
				"pipe",
				"pipe",
				"inherit"
			]
		}));
		if (!handle.stdin || !handle.stdout) {
			handle.terminate();
			throw new Error("tianshu core failed to open stdio pipes");
		}
		this.#handle = handle;
		createInterface({
			input: handle.stdout,
			crlfDelay: Infinity
		}).on("line", (line) => this.#acceptLine(line));
		handle.done.then((outcome) => {
			if (this.#handle === handle) this.#handle = void 0;
			this.#failAll(/* @__PURE__ */ new Error(`tianshu core exited (${outcome.exitCode ?? outcome.signal ?? "unknown"})`));
		}, (err) => {
			if (this.#handle === handle) this.#handle = void 0;
			this.#failAll(err instanceof Error ? err : new Error(String(err)));
		});
		const handshake = await this.call("system.handshake", { protocolVersion: PROTOCOL_VERSION });
		if (handshake.protocolVersion !== PROTOCOL_VERSION || handshake.service !== SERVICE_NAME) {
			await this.dispose();
			throw new Error("tianshu core protocol mismatch");
		}
	}
	async call(method, params, timeoutMs = 2e4, signal) {
		if (method !== "system.handshake" && method !== "system.shutdown") await this.ensureStarted();
		const handle = this.#handle;
		if (!handle?.stdin) throw new Error("tianshu core is not running");
		if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("Operation aborted");
		const id = `sm-${++this.#seq}`;
		const payload = params === void 0 ? {
			id,
			method
		} : {
			id,
			method,
			params
		};
		return new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				const p = this.#pending.get(id);
				if (!p) return;
				this.#pending.delete(id);
				p.removeAbort?.();
				reject(/* @__PURE__ */ new Error(`tianshu core timeout: ${method}`));
			}, timeoutMs);
			const onAbort = () => {
				const p = this.#pending.get(id);
				if (!p) return;
				clearTimeout(p.timer);
				this.#pending.delete(id);
				reject(signal?.reason instanceof Error ? signal.reason : /* @__PURE__ */ new Error("Operation aborted"));
			};
			if (signal) signal.addEventListener("abort", onAbort, { once: true });
			this.#pending.set(id, {
				resolve: (v) => resolve(v),
				reject,
				timer,
				removeAbort: signal ? () => signal.removeEventListener("abort", onAbort) : void 0
			});
			handle.stdin.write(`${JSON.stringify(payload)}\n`, (err) => {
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
	#acceptLine(line) {
		const trimmed = line.trim();
		if (!trimmed) return;
		let parsed;
		try {
			parsed = JSON.parse(trimmed);
		} catch {
			return;
		}
		if (!parsed.id && parsed.method) {
			for (const listener of this.#listeners) try {
				listener(parsed.method, parsed.params);
			} catch {}
			return;
		}
		if (!parsed.id) return;
		const pending = this.#pending.get(parsed.id);
		if (!pending) return;
		clearTimeout(pending.timer);
		this.#pending.delete(parsed.id);
		pending.removeAbort?.();
		if (parsed.error) pending.reject(new Error(parsed.error.message || parsed.error.code || "core error"));
		else pending.resolve(parsed.result);
	}
	#failAll(err) {
		for (const [, p] of this.#pending) {
			clearTimeout(p.timer);
			p.removeAbort?.();
			p.reject(err);
		}
		this.#pending.clear();
	}
	async dispose() {
		if (this.#disposed) return;
		this.#disposed = true;
		const handle = this.#handle;
		this.#handle = void 0;
		if (!handle) return;
		try {
			await Promise.race([new Promise((resolve) => {
				handle.stdin?.write(`${JSON.stringify({
					id: "shutdown",
					method: "system.shutdown"
				})}\n`, () => resolve());
			}), new Promise((resolve) => setTimeout(resolve, 600))]);
		} finally {
			handle.stdin?.end();
			const ac = new AbortController();
			const timer = setTimeout(() => ac.abort(), 1800);
			try {
				if (!await handle.waitForExit(ac.signal)) handle.terminate();
			} finally {
				clearTimeout(timer);
			}
			this.#failAll(/* @__PURE__ */ new Error("tianshu core disposed"));
		}
	}
};

//#endregion
//#region src/llm-reveal.ts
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
async function collectAllHostModels(llm) {
	const candidates = [];
	const configuredProviders = /* @__PURE__ */ new Set();
	if (!llm) return {
		candidates,
		configuredProviders
	};
	const pushModel = (provider, rawModel) => {
		const pStr = typeof provider === "string" ? provider.trim() : "";
		if (!pStr) return;
		if (typeof rawModel === "string" && rawModel.trim()) candidates.push({
			provider: pStr,
			model: rawModel.trim()
		});
		else if (rawModel && typeof rawModel === "object") {
			const m = rawModel;
			const mId = typeof m.id === "string" && m.id || typeof m.model === "string" && m.model || typeof m.name === "string" && m.name || "";
			const mProv = typeof m.provider === "string" && m.provider || pStr;
			if (mId && mProv) candidates.push({
				provider: mProv,
				model: mId
			});
		}
	};
	try {
		const anyLlm = llm;
		const providerNames = [];
		if (typeof llm.listProviders === "function") {
			const rawProviders = await Promise.resolve(llm.listProviders());
			if (Array.isArray(rawProviders)) {
				for (const p of rawProviders) if (typeof p === "string" && p.trim()) providerNames.push(p.trim());
				else if (p && typeof p === "object") {
					const po = p;
					const pId = typeof po.id === "string" && po.id || typeof po.provider === "string" && po.provider || typeof po.name === "string" && po.name || "";
					if (pId) {
						providerNames.push(pId);
						if (po.configured === true || po.authenticated === true || po.available === true || po.hasCredential === true) configuredProviders.add(pId);
						if (Array.isArray(po.models)) for (const m of po.models) pushModel(pId, m);
					}
				}
			}
		}
		if (providerNames.length === 0) {
			if (llm.providers instanceof Map) for (const k of llm.providers.keys()) providerNames.push(String(k));
			else if (llm.providers && typeof llm.providers === "object") providerNames.push(...Object.keys(llm.providers));
		}
		const extractModelsList = (res) => {
			if (Array.isArray(res)) return res;
			if (res && typeof res === "object") {
				const obj = res;
				if (Array.isArray(obj.models)) return obj.models;
				if (Array.isArray(obj.items)) return obj.items;
				if (Array.isArray(obj.data)) return obj.data;
			}
			return [];
		};
		if (typeof llm.listModels === "function") if (providerNames.length === 0) {
			const raw = await Promise.resolve(llm.listModels());
			for (const m of extractModelsList(raw)) if (m && typeof m === "object") {
				const mo = m;
				pushModel(mo.provider, mo);
			}
		} else for (const provider of providerNames) try {
			const raw = await Promise.resolve(llm.listModels(provider));
			for (const m of extractModelsList(raw)) pushModel(provider, m);
		} catch {}
		if (candidates.length === 0 && typeof anyLlm.discoverModels === "function") for (const provider of providerNames) try {
			const raw = await Promise.resolve(anyLlm.discoverModels(provider));
			for (const m of extractModelsList(raw)) pushModel(provider, m);
		} catch {}
		if (candidates.length === 0 && providerNames.length > 0) {
			const ds = providerNames.find((p) => /deepseek/i.test(p));
			if (ds) candidates.push({
				provider: ds,
				model: "deepseek-chat"
			});
		}
	} catch {}
	return {
		candidates,
		configuredProviders
	};
}
async function listHostModels(llm, preferred) {
	const { candidates, configuredProviders } = await collectAllHostModels(llm);
	const defaultRoute = preferred?.provider && preferred?.model ? {
		provider: preferred.provider,
		model: preferred.model
	} : void 0;
	const ordered = [];
	const seen = /* @__PURE__ */ new Set();
	const add = (r) => {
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
	return {
		models: ordered,
		defaultRoute: defaultRoute ?? ordered[0]
	};
}
async function resolveHostModelRoutes(llm, preferred) {
	if (!llm) return [];
	const { candidates, configuredProviders } = await collectAllHostModels(llm);
	const prioritized = [];
	if (preferred?.provider && preferred?.model) prioritized.push({
		provider: preferred.provider,
		model: preferred.model
	});
	const byProvider = /* @__PURE__ */ new Map();
	for (const c of candidates) {
		const arr = byProvider.get(c.provider) ?? [];
		arr.push(c);
		byProvider.set(c.provider, arr);
	}
	const pickBest = (list) => {
		const nonReasoningChat = list.find((c) => /chat/i.test(c.model) && !/reasoner|r1/i.test(c.model));
		const fast = list.find((c) => /flash|mini|fast|lite/i.test(c.model));
		return nonReasoningChat ?? fast ?? list[0];
	};
	const providerOrder = [...byProvider.keys()].sort((a, b) => {
		const ac = configuredProviders.has(a) ? 0 : 1;
		const bc = configuredProviders.has(b) ? 0 : 1;
		if (ac !== bc) return ac - bc;
		return (a === "deepseek-official" ? 1 : 0) - (b === "deepseek-official" ? 1 : 0);
	});
	const seen = new Set(prioritized.map((r) => `${r.provider}/${r.model}`));
	for (const p of providerOrder) {
		const best = pickBest(byProvider.get(p));
		const key = `${best.provider}/${best.model}`;
		if (!seen.has(key)) {
			seen.add(key);
			prioritized.push(best);
		}
	}
	return prioritized;
}
async function invokeSingleRoute(llm, route, systemPrompt, userPrompt, useReasoningOff, signal) {
	let rawText = "";
	let blockEndText = "";
	let reasoningChars = 0;
	let chunkCount = 0;
	let finishReason = "";
	const seenTypes = /* @__PURE__ */ new Set();
	let firstChunkKeys = "";
	let streamErr = "";
	const strField = (v) => typeof v === "string" ? v : "";
	const formatFailure = (f) => {
		if (!f) return "";
		if (typeof f === "string") return f;
		if (typeof f === "object") {
			const fo = f;
			return [strField(fo.code) || strField(fo.kind), strField(fo.message) || strField(fo.detail)].filter(Boolean).join(": ") || JSON.stringify(f);
		}
		return String(f);
	};
	try {
		const reqOptions = {
			provider: route.provider,
			model: route.model,
			system: systemPrompt,
			messages: [{
				role: "user",
				content: [{
					type: "text",
					text: userPrompt
				}]
			}],
			temperature: .2,
			maxTokens: 16384,
			signal,
			purpose: "starmap_reveal"
		};
		if (useReasoningOff) reqOptions.reasoningEffort = "off";
		const stream = await Promise.resolve(llm.stream(reqOptions));
		for await (const rawChunk of stream) {
			chunkCount++;
			if (!rawChunk || typeof rawChunk !== "object") continue;
			const chunk = rawChunk;
			const cType = strField(chunk.type);
			if (cType) seenTypes.add(cType);
			if (!firstChunkKeys) firstChunkKeys = Object.keys(chunk).slice(0, 8).join(",");
			if (cType === "text-delta" || cType === "text_delta" || cType === "text" || !cType && typeof chunk.text === "string") rawText += strField(chunk.text) || strField(chunk.delta) || strField(chunk.content);
			else if (cType === "reasoning-delta" || cType === "reasoning_delta" || cType === "reasoning") {
				const rt = strField(chunk.text) || strField(chunk.delta) || strField(chunk.reasoning);
				reasoningChars += rt.length;
			} else if (cType === "block-end" || cType === "block_end") {
				const block = chunk.block;
				if (block && block.type === "text" && typeof block.text === "string") blockEndText += block.text;
			} else if (cType === "finish" || cType === "done") {
				const reasonObj = chunk.reason && typeof chunk.reason === "object" ? chunk.reason : void 0;
				finishReason = strField(chunk.reason) || strField(reasonObj?.kind) || strField(chunk.finishReason) || finishReason;
				const failure = reasonObj?.failure ?? reasonObj?.error ?? chunk.failure ?? chunk.error;
				if (failure) streamErr = formatFailure(failure);
				else if (reasonObj?.kind === "error") streamErr = JSON.stringify(reasonObj);
			} else if (cType === "error" || chunk.failure || chunk.error) streamErr = formatFailure(chunk.failure ?? chunk.error ?? chunk.message);
			else if (typeof chunk.delta === "object" && chunk.delta) {
				const d = chunk.delta;
				if (typeof d.text === "string") rawText += d.text;
				else if (typeof d.content === "string") rawText += d.content;
			} else if (typeof chunk.content === "string") rawText += chunk.content;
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
		firstChunkKeys
	};
}
async function callHostLlmJson(options) {
	const routes = options.strictRoute && options.preferredRoute?.provider && options.preferredRoute?.model ? [{
		provider: options.preferredRoute.provider,
		model: options.preferredRoute.model
	}] : await resolveHostModelRoutes(options.llm, options.preferredRoute);
	if (!options.llm || routes.length === 0) return {
		modelUsed: "",
		error: !options.llm ? "未获取到宿主 ctx.llm 服务" : "未发现可用的宿主模型，请先在右上角选择模型"
	};
	const failures = [];
	for (const route of routes.slice(0, 6)) {
		if (options.signal?.aborted) return {
			modelUsed: "",
			error: "已取消"
		};
		let res = await invokeSingleRoute(options.llm, route, options.systemPrompt, options.userPrompt, true, options.signal);
		if (!res.text && /reasoning|invalid|bad.?request|unsupported/i.test(res.streamErr)) res = await invokeSingleRoute(options.llm, route, options.systemPrompt, options.userPrompt, false, options.signal);
		const parsed = extractJsonObject(res.text);
		if (parsed) return {
			parsed,
			modelUsed: `${route.provider}/${route.model}`
		};
		const diagParts = [
			`chunks=${res.chunkCount}`,
			res.seenTypes.length > 0 ? `types=${res.seenTypes.slice(0, 5).join("/")}` : "",
			res.reasoningChars > 0 ? `reasoning=${res.reasoningChars}字` : "",
			res.finishReason ? `finish=${res.finishReason}` : "",
			!res.seenTypes.length && res.firstChunkKeys ? `keys=${res.firstChunkKeys}` : ""
		].filter(Boolean).join(", ");
		const errDesc = res.streamErr ? `${route.provider}/${route.model} => ${res.streamErr.slice(0, 120)}` : `${route.provider}/${route.model} => 非JSON(${res.text.length}字; ${diagParts})`;
		failures.push(errDesc);
		if (res.text.length > 20 && !res.streamErr) break;
	}
	return {
		modelUsed: "",
		error: failures.slice(0, 3).join(" | ")
	};
}
async function runHostLlmReveal(options) {
	const userPrompt = JSON.stringify({
		branchName: options.brief.branchName,
		branchRelPath: options.brief.branchRelPath,
		existingPinned: options.brief.existingPinned ?? [],
		items: options.brief.items
	});
	const call = await callHostLlmJson({
		llm: options.llm,
		systemPrompt: SYSTEM_PROMPT,
		userPrompt,
		preferredRoute: options.preferredRoute,
		strictRoute: options.strictRoute,
		signal: options.signal
	});
	if (!call.parsed) return {
		proposal: buildDeterministicFallbackProposal(options.brief),
		modelUsed: call.error || "未知模型错误",
		mode: "local_fallback"
	};
	const validIds = new Set(options.brief.items.map((i) => i.id));
	return {
		proposal: sanitizeProposal(call.parsed, options.brief, validIds, call.modelUsed),
		modelUsed: call.modelUsed,
		mode: "dsh_llm"
	};
}
function extractJsonObject(text) {
	const trimmed = text.trim();
	if (!trimmed) return void 0;
	const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
	const candidate = fenced ? fenced[1].trim() : trimmed.replace(/^```(?:json)?\s*/i, "");
	const start = candidate.indexOf("{");
	if (start < 0) return void 0;
	const end = candidate.lastIndexOf("}");
	if (end > start) try {
		return JSON.parse(candidate.slice(start, end + 1));
	} catch {}
	return repairTruncatedJson(candidate.slice(start));
}
function repairTruncatedJson(slice) {
	let inStr = false;
	let escape = false;
	const stack = [];
	const safeCuts = [];
	for (let i = 0; i < slice.length; i++) {
		const ch = slice[i];
		if (inStr) {
			if (escape) escape = false;
			else if (ch === "\\") escape = true;
			else if (ch === "\"") inStr = false;
			continue;
		}
		if (ch === "\"") inStr = true;
		else if (ch === "{" || ch === "[") stack.push(ch);
		else if (ch === "}" || ch === "]") {
			const expected = ch === "}" ? "{" : "[";
			if (stack.length > 0 && stack[stack.length - 1] === expected) {
				stack.pop();
				safeCuts.push({
					idx: i,
					openStack: [...stack]
				});
			}
		}
	}
	for (let c = safeCuts.length - 1; c >= 0; c--) {
		const { idx, openStack } = safeCuts[c];
		let prefix = slice.slice(0, idx + 1).replace(/,\s*$/, "");
		let closing = "";
		for (let s = openStack.length - 1; s >= 0; s--) closing += openStack[s] === "{" ? "}" : "]";
		try {
			const parsed = JSON.parse(prefix + closing);
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
		} catch {}
	}
}
function sanitizeProposal(raw, brief, validIds, modelUsed) {
	const str$1 = (v, max = 80) => typeof v === "string" ? v.trim().slice(0, max) : void 0;
	const roleSet = new Set([
		"core",
		"normal",
		"waste"
	]);
	const edgeSet = new Set([
		"evolution",
		"reference",
		"input_for",
		"companion",
		"similar"
	]);
	const virtualGroups = [];
	if (Array.isArray(raw.virtualGroups)) for (let i = 0; i < raw.virtualGroups.length && virtualGroups.length < 6; i++) {
		const g = raw.virtualGroups[i];
		const title = str$1(g?.title, 32);
		const members = Array.isArray(g?.memberIds) ? g.memberIds.filter((id) => typeof id === "string" && validIds.has(id)) : [];
		if (title && members.length > 0) virtualGroups.push({
			id: `vg_${brief.branchId}_${i + 1}`,
			title,
			roleLabel: str$1(g?.roleLabel, 16),
			summary: str$1(g?.summary, 60),
			memberIds: members
		});
	}
	const nodeUpdates = [];
	if (Array.isArray(raw.nodeUpdates)) for (const item of raw.nodeUpdates) {
		const u = item;
		if (typeof u?.id !== "string" || !validIds.has(u.id)) continue;
		const sr = typeof u.starRole === "string" && roleSet.has(u.starRole) ? u.starRole : void 0;
		nodeUpdates.push({
			id: u.id,
			displayTitle: str$1(u.displayTitle, 40),
			roleLabel: str$1(u.roleLabel, 16),
			summary: str$1(u.summary, 80),
			evidence: str$1(u.evidence, 140),
			starRole: sr,
			roleReason: str$1(u.roleReason, 80)
		});
	}
	const edges = [];
	if (Array.isArray(raw.edges)) for (const item of raw.edges) {
		const e = item;
		if (typeof e?.sourceId !== "string" || typeof e?.targetId !== "string") continue;
		if (!validIds.has(e.sourceId) || !validIds.has(e.targetId) || e.sourceId === e.targetId) continue;
		const kind = typeof e.kind === "string" && edgeSet.has(e.kind) ? e.kind : "input_for";
		edges.push({
			sourceId: e.sourceId,
			targetId: e.targetId,
			kind,
			label: str$1(e.label, 12) || "支撑",
			reason: str$1(e.reason, 80) || "AI 语义梳理上下游关系",
			confidence: typeof e.confidence === "number" ? Math.min(1, Math.max(.4, e.confidence)) : .78
		});
	}
	return {
		workspaceId: brief.workspaceId,
		branchId: brief.branchId,
		branchRole: str$1(raw.branchRole, 18),
		branchSummary: str$1(raw.branchSummary, 80),
		virtualGroups,
		nodeUpdates,
		edges,
		modelUsed
	};
}
function buildDeterministicFallbackProposal(brief) {
	const groups = /* @__PURE__ */ new Map();
	const updates = [];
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
		} else if ([
			".go",
			".ts",
			".tsx",
			".js",
			".py",
			".rs"
		].includes(item.ext ?? "")) {
			roleLabel = "源码模块";
			groupKey = "code";
			groupTitle = "源码与工程模块";
		} else if ([
			".pdf",
			".pptx",
			".docx"
		].includes(item.ext ?? "")) {
			roleLabel = "参考资料";
			groupKey = "ref";
			groupTitle = "文档与参考资料";
		} else if ([
			".json",
			".yaml",
			".yml",
			".toml"
		].includes(item.ext ?? "")) {
			roleLabel = "配置清单";
			groupKey = "cfg";
			groupTitle = "配置与元数据";
		}
		if (item.clusterHint && groupKey !== "core" && groupKey !== "") {
			groupKey = `cluster_${item.clusterHint}`;
			groupTitle = `主题星团 ${item.clusterHint}`;
		}
		if (groupKey) {
			const existing = groups.get(groupKey) ?? {
				title: groupTitle,
				role: roleLabel,
				ids: []
			};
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
			roleReason: item.hintReason
		});
	}
	const virtualGroups = [];
	let seq = 0;
	for (const [, g] of groups) if (g.ids.length >= 2) {
		seq++;
		virtualGroups.push({
			id: `vg_${brief.branchId}_${seq}`,
			title: g.title,
			roleLabel: g.role,
			summary: `本地硬特征聚拢 ${g.ids.length} 个相关文件`,
			memberIds: g.ids
		});
	}
	return {
		workspaceId: brief.workspaceId,
		branchId: brief.branchId,
		branchRole: "本地初洗星域",
		branchSummary: `已基于本地硬分析整理 ${brief.includedCount} 个节点（零 Token 离线模式）`,
		virtualGroups,
		nodeUpdates: updates,
		modelUsed: "local-deterministic-0token"
	};
}

//#endregion
//#region src/ai-galaxy.ts
const MAP_BATCH_SIZE = 6;
const ASSIGN_BATCH_SIZE = 18;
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
async function runAiGalaxyPipeline(options) {
	const { llm, plan, preferredRoute, strictRoute, signal, onProgress, onSaveCardsBatch } = options;
	if (plan.tier === "red") throw new Error(plan.tierMessage || "当前目录文件过多，请进入子目录后再生成 AI 星系");
	const allStubs = plan.allFileStubs ?? [];
	const validIds = new Set(allStubs.map((s) => s.id));
	const stubById = new Map(allStubs.map((s) => [s.id, s]));
	const cardByNodeId = { ...plan.cachedCards ?? {} };
	const itemsToAnalyze = plan.itemsToAnalyze ?? [];
	const totalMapBatches = itemsToAnalyze.length > 0 ? Math.ceil(itemsToAnalyze.length / MAP_BATCH_SIZE) : 0;
	let completedFiles = plan.cachedFiles;
	const totalReadable = plan.readableFiles;
	let activeModelUsed = "";
	let lockedRoute = preferredRoute;
	let isStrict = Boolean(strictRoute);
	const checkAbort = () => {
		if (signal?.aborted) throw new Error("已取消生成（已读完的文件语义卡片已保留在本地缓存）");
	};
	const lockWorkingRoute = (modelUsed) => {
		if (!modelUsed) return;
		activeModelUsed = modelUsed;
		if (!isStrict && modelUsed.includes("/")) {
			const slash = modelUsed.indexOf("/");
			lockedRoute = {
				provider: modelUsed.slice(0, slash),
				model: modelUsed.slice(slash + 1)
			};
			isStrict = true;
		}
	};
	for (let b = 0; b < totalMapBatches; b++) {
		checkAbort();
		const batch = itemsToAnalyze.slice(b * MAP_BATCH_SIZE, (b + 1) * MAP_BATCH_SIZE);
		const pct = totalReadable > 0 ? 6 + Math.round(completedFiles / Math.max(1, totalReadable) * 42) : 10;
		onProgress?.({
			stage: "map",
			percent: Math.min(48, pct),
			completedFiles,
			totalFiles: totalReadable,
			currentBatch: b + 1,
			totalBatches: totalMapBatches,
			modelUsed: activeModelUsed || void 0,
			message: `阶段 1/4 · 正在精读并提取多维语义卡片（批次 ${b + 1}/${totalMapBatches}，已完成 ${completedFiles}/${totalReadable}）…`
		});
		const res = await callHostLlmJson({
			llm,
			systemPrompt: STAGE1_MAP_PROMPT,
			userPrompt: JSON.stringify({
				scopeName: plan.branchName,
				files: batch.map((f) => ({
					id: f.id,
					name: f.name,
					relPath: f.relPath,
					ext: f.ext,
					sizeKb: f.sizeKb,
					daysAgo: f.daysAgo,
					largeDoc: f.largeDoc || void 0,
					outlines: f.outlines?.slice(0, 8),
					hardLinks: f.hardLinks?.slice(0, 3),
					contentSkeleton: f.digest
				}))
			}),
			preferredRoute: lockedRoute,
			strictRoute: isStrict,
			signal
		});
		if (!res.parsed) throw new Error(`阶段 1 精读第 ${b + 1}/${totalMapBatches} 批失败：${res.error || "模型未返回有效 JSON"}`);
		lockWorkingRoute(res.modelUsed);
		const batchById = new Map(batch.map((f) => [f.id, f]));
		const rawCards = Array.isArray(res.parsed.cards) ? res.parsed.cards : [];
		const cardsToPersist = [];
		const nowUnix = Math.floor(Date.now() / 1e3);
		for (const raw of rawCards) {
			if (!raw || typeof raw !== "object") continue;
			const obj = raw;
			const id = typeof obj.id === "string" ? obj.id : "";
			const src = batchById.get(id);
			if (!src) continue;
			const summary = str(obj.summary, 68);
			if (!summary) continue;
			const mat = typeof obj.maturity === "string" && [
				"final",
				"wip",
				"reference",
				"draft_or_old"
			].includes(obj.maturity) ? obj.maturity : "wip";
			const entities = strList(obj.entities ?? obj.keywords, 6, 20);
			const artifactType = str(obj.artifactType, 12) || str(obj.roleLabel, 12) || "文档";
			const subjectDomain = str(obj.subjectDomain, 24) || inferFallbackDomain(src.relPath);
			const card = {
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
				updatedAtUnix: nowUnix
			};
			cardByNodeId[id] = card;
			if (src.contentHash) cardsToPersist.push(card);
		}
		if (cardsToPersist.length > 0 && onSaveCardsBatch) await onSaveCardsBatch(cardsToPersist);
		completedFiles += batch.length;
	}
	checkAbort();
	onProgress?.({
		stage: "induct",
		percent: 52,
		completedFiles,
		totalFiles: totalReadable,
		modelUsed: activeModelUsed || void 0,
		message: `阶段 2/4 · 正在归纳主题星系体系与明确边界定义（共 ${allStubs.length} 个文件）…`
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
			entities: c?.entities?.slice(0, 4)
		};
	});
	const inductRes = await callHostLlmJson({
		llm,
		systemPrompt: STAGE2A_INDUCTION_PROMPT,
		userPrompt: JSON.stringify({
			scopeName: plan.branchName,
			totalFiles: allStubs.length,
			domainDistribution: domainHistogram,
			fileOverview: compactSummaries
		}),
		preferredRoute: lockedRoute,
		strictRoute: isStrict,
		signal
	});
	if (!inductRes.parsed) throw new Error(`阶段 2A 体系归纳失败：${inductRes.error || "模型未返回有效 JSON"}`);
	lockWorkingRoute(inductRes.modelUsed);
	const overviewSummary = str(inductRes.parsed.overviewSummary, 90) || `已按内容脉络构建「${plan.branchName}」的知识星系图`;
	const taxonomy = [];
	const rawInduced = Array.isArray(inductRes.parsed.galaxies) ? inductRes.parsed.galaxies : [];
	for (let i = 0; i < rawInduced.length && taxonomy.length < 20; i++) {
		const g = rawInduced[i];
		const title = str(g?.title, 26);
		if (!title) continue;
		taxonomy.push({
			id: `gal_${taxonomy.length + 1}`,
			title,
			roleLabel: str(g?.roleLabel, 14) || "主题星系",
			summary: str(g?.summary, 64) || "",
			inclusionCriteria: str(g?.inclusionCriteria, 80) || `属于「${title}」核心主题的内容`,
			exclusionCriteria: str(g?.exclusionCriteria, 80) || "明显属于其他独立主题域的文件不得归入",
			memberIds: []
		});
	}
	if (taxonomy.length === 0) taxonomy.push({
		id: "gal_1",
		title: plan.branchName || "核心主题",
		roleLabel: "核心主线",
		summary: overviewSummary,
		inclusionCriteria: "本目录核心文件",
		exclusionCriteria: "",
		memberIds: []
	});
	const totalAssignBatches = Math.max(1, Math.ceil(allStubs.length / ASSIGN_BATCH_SIZE));
	const assignedFileToGalaxy = /* @__PURE__ */ new Map();
	const proposedByTitle = /* @__PURE__ */ new Map();
	const taxonomyRefList = () => taxonomy.map((g) => ({
		id: g.id,
		title: g.title,
		inclusionCriteria: g.inclusionCriteria,
		exclusionCriteria: g.exclusionCriteria
	}));
	for (let ab = 0; ab < totalAssignBatches; ab++) {
		checkAbort();
		const batch = allStubs.slice(ab * ASSIGN_BATCH_SIZE, (ab + 1) * ASSIGN_BATCH_SIZE);
		const pct = 56 + Math.round(ab / totalAssignBatches * 14);
		onProgress?.({
			stage: "assign",
			percent: pct,
			completedFiles,
			totalFiles: totalReadable,
			currentBatch: ab + 1,
			totalBatches: totalAssignBatches,
			modelUsed: activeModelUsed || void 0,
			message: `阶段 2/4 · 正在按边界定义逐批归类（批次 ${ab + 1}/${totalAssignBatches}）…`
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
				entities: c?.entities?.slice(0, 4)
			};
		});
		const assignRes = await callHostLlmJson({
			llm,
			systemPrompt: STAGE2B_ASSIGN_PROMPT,
			userPrompt: JSON.stringify({
				galaxies: taxonomyRefList(),
				files: batchItems
			}),
			preferredRoute: lockedRoute,
			strictRoute: isStrict,
			signal
		});
		if (!assignRes.parsed) throw new Error(`阶段 2B 第 ${ab + 1}/${totalAssignBatches} 批归类失败：${assignRes.error || "非 JSON"}`);
		const galIdSet = new Set(taxonomy.map((g) => g.id));
		const rawAssigns = Array.isArray(assignRes.parsed.assignments) ? assignRes.parsed.assignments : [];
		for (const item of rawAssigns) {
			if (!item || typeof item !== "object") continue;
			const a = item;
			const fid = typeof a.id === "string" ? a.id : "";
			if (!validIds.has(fid) || assignedFileToGalaxy.has(fid)) continue;
			const gid = typeof a.galaxyId === "string" ? a.galaxyId.trim() : "";
			if (gid && galIdSet.has(gid)) {
				assignedFileToGalaxy.set(fid, gid);
				continue;
			}
			if (gid.toUpperCase() === "NEW" && a.proposedNewGalaxy && typeof a.proposedNewGalaxy === "object") {
				const pg = a.proposedNewGalaxy;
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
							memberIds: []
						};
						taxonomy.push(existingNew);
						galIdSet.add(existingNew.id);
						proposedByTitle.set(normTitle, existingNew);
					}
					if (existingNew) assignedFileToGalaxy.set(fid, existingNew.id);
				}
			}
		}
	}
	const galaxyMap = new Map(taxonomy.map((g) => [g.id, g]));
	for (const [fid, gid] of assignedFileToGalaxy.entries()) galaxyMap.get(gid)?.memberIds.push(fid);
	const unassignedBeforeVerify = allStubs.filter((s) => !assignedFileToGalaxy.has(s.id)).map((s) => s.id);
	if (unassignedBeforeVerify.length > 0) {
		const miscGal = {
			id: `gal_${taxonomy.length + 1}`,
			title: "待归类与辅助资料",
			roleLabel: "辅助资料",
			summary: "尚未明确归类的辅助或零散文件",
			inclusionCriteria: "其他未归类文件",
			exclusionCriteria: "",
			memberIds: unassignedBeforeVerify
		};
		taxonomy.push(miscGal);
		galaxyMap.set(miscGal.id, miscGal);
	}
	checkAbort();
	onProgress?.({
		stage: "verify",
		percent: 72,
		completedFiles,
		totalFiles: totalReadable,
		modelUsed: activeModelUsed || void 0,
		message: `阶段 3/4 · 正在执行全局聚类纯度审计，检出并纠正跑题与过度合并…`
	});
	const verifyInput = taxonomy.filter((g) => g.memberIds.length > 0).map((g) => ({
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
				entities: c?.entities?.slice(0, 3)
			};
		})
	}));
	const verifyRes = await callHostLlmJson({
		llm,
		systemPrompt: STAGE2C_VERIFY_PROMPT,
		userPrompt: JSON.stringify({ galaxies: verifyInput }),
		preferredRoute: lockedRoute,
		strictRoute: isStrict,
		signal
	});
	if (verifyRes.parsed) applyVerifyCorrections(taxonomy, verifyRes.parsed, validIds);
	const finalGalaxies = normalizeGalaxies(taxonomy, allStubs);
	const allNodeUpdates = [];
	const allEdges = [];
	const edgeSeen = /* @__PURE__ */ new Set();
	const roleSet = new Set([
		"core",
		"normal",
		"waste"
	]);
	const edgeSet = new Set([
		"evolution",
		"reference",
		"input_for",
		"companion",
		"similar"
	]);
	for (let gi = 0; gi < finalGalaxies.length; gi++) {
		checkAbort();
		const gal = finalGalaxies[gi];
		const pct = 76 + Math.round(gi / Math.max(1, finalGalaxies.length) * 19);
		onProgress?.({
			stage: "relations",
			percent: pct,
			completedFiles,
			totalFiles: totalReadable,
			currentBatch: gi + 1,
			totalBatches: finalGalaxies.length,
			currentGalaxy: gal.title,
			modelUsed: activeModelUsed || void 0,
			message: `阶段 4/4 · 正在绘制「${gal.title}」星系联系网 (${gi + 1}/${finalGalaxies.length})…`
		});
		if (gal.memberIds.length === 1 && finalGalaxies.length <= 1) continue;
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
				hardLinks: s?.hardLinks
			};
		});
		const crossCandidates = recallCrossGalaxyCandidates(gal, finalGalaxies, stubById, cardByNodeId, 12);
		const relRes = await callHostLlmJson({
			llm,
			systemPrompt: STAGE3_RELATIONS_PROMPT,
			userPrompt: JSON.stringify({
				galaxyTitle: gal.title,
				galaxySummary: gal.summary,
				members: memberPayload,
				crossGalaxyCandidates: crossCandidates
			}),
			preferredRoute: lockedRoute,
			strictRoute: isStrict,
			signal
		});
		if (!relRes.parsed) continue;
		const galMemberSet = new Set(gal.memberIds);
		const rawUpdates = Array.isArray(relRes.parsed.nodeUpdates) ? relRes.parsed.nodeUpdates : [];
		for (const item of rawUpdates) {
			if (!item || typeof item !== "object") continue;
			const u = item;
			const id = typeof u.id === "string" ? u.id : "";
			if (!galMemberSet.has(id)) continue;
			const sr = typeof u.starRole === "string" && roleSet.has(u.starRole) ? u.starRole : void 0;
			allNodeUpdates.push({
				id,
				displayTitle: str(u.displayTitle, 34),
				roleLabel: str(u.roleLabel, 14),
				summary: str(u.summary, 70),
				starRole: sr,
				roleReason: str(u.roleReason, 60)
			});
		}
		const rawEdges = Array.isArray(relRes.parsed.edges) ? relRes.parsed.edges : [];
		for (const item of rawEdges) {
			if (!item || typeof item !== "object") continue;
			const e = item;
			const sourceId = typeof e.sourceId === "string" ? e.sourceId : "";
			const targetId = typeof e.targetId === "string" ? e.targetId : "";
			if (!sourceId || !targetId || sourceId === targetId) continue;
			if (!validIds.has(sourceId) || !validIds.has(targetId)) continue;
			const key = `${sourceId}->${targetId}`;
			if (edgeSeen.has(key)) continue;
			edgeSeen.add(key);
			const kind = typeof e.kind === "string" && edgeSet.has(e.kind) ? e.kind : "input_for";
			allEdges.push({
				sourceId,
				targetId,
				kind,
				label: str(e.label, 12) || "关联",
				reason: str(e.reason, 72) || "AI 语义关联",
				confidence: typeof e.confidence === "number" ? Math.min(1, Math.max(.45, e.confidence)) : .84
			});
		}
	}
	onProgress?.({
		stage: "commit",
		percent: 97,
		completedFiles,
		totalFiles: totalReadable,
		modelUsed: activeModelUsed || void 0,
		message: "正在落盘独立 AI 星系图存档…"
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
			memberIds: g.memberIds
		})),
		cards: cardByNodeId,
		nodeUpdates: allNodeUpdates,
		edges: allEdges
	};
}
function parentFolderOf(relPath) {
	const idx = relPath.lastIndexOf("/");
	return idx > 0 ? relPath.slice(0, idx) : ".";
}
function inferFallbackDomain(relPath) {
	const folder = parentFolderOf(relPath);
	if (folder === ".") return "根目录资料";
	const parts = folder.split("/").filter(Boolean);
	return parts[parts.length - 1].slice(0, 18);
}
function buildDomainHistogram(stubs, cards) {
	const map = /* @__PURE__ */ new Map();
	for (const s of stubs) {
		const c = cards[s.id];
		const domain = (c?.subjectDomain || inferFallbackDomain(s.relPath)).trim();
		let entry = map.get(domain);
		if (!entry) {
			entry = {
				count: 0,
				folders: /* @__PURE__ */ new Set(),
				entities: /* @__PURE__ */ new Set()
			};
			map.set(domain, entry);
		}
		entry.count++;
		entry.folders.add(parentFolderOf(s.relPath));
		for (const ent of c?.entities ?? []) if (entry.entities.size < 6) entry.entities.add(ent);
	}
	return [...map.entries()].sort((a, b) => b[1].count - a[1].count).map(([domain, info]) => ({
		domain,
		count: info.count,
		origFolders: [...info.folders].slice(0, 4),
		sampleEntities: [...info.entities].slice(0, 6)
	}));
}
function applyVerifyCorrections(taxonomy, judge, validIds) {
	const byId = new Map(taxonomy.map((g) => [g.id, g]));
	const removeFromAll = (fid) => {
		for (const g of taxonomy) {
			const idx = g.memberIds.indexOf(fid);
			if (idx >= 0) g.memberIds.splice(idx, 1);
		}
	};
	if (Array.isArray(judge.merges)) for (const raw of judge.merges) {
		if (!raw || typeof raw !== "object") continue;
		const m = raw;
		const fromId = typeof m.fromGalaxyId === "string" ? m.fromGalaxyId : "";
		const intoId = typeof m.intoGalaxyId === "string" ? m.intoGalaxyId : "";
		if (!fromId || !intoId || fromId === intoId) continue;
		const src = byId.get(fromId);
		const dst = byId.get(intoId);
		if (!src || !dst) continue;
		for (const mid of src.memberIds) if (!dst.memberIds.includes(mid)) dst.memberIds.push(mid);
		src.memberIds = [];
		const nt = str(m.newTitle, 26);
		const ns = str(m.newSummary, 64);
		if (nt) dst.title = nt;
		if (ns) dst.summary = ns;
	}
	if (Array.isArray(judge.newGalaxies)) for (const raw of judge.newGalaxies) {
		if (!raw || typeof raw !== "object") continue;
		const ng = raw;
		const title = str(ng.title, 26);
		const members = (Array.isArray(ng.memberIds) ? ng.memberIds : []).filter((id) => typeof id === "string" && validIds.has(id));
		if (!title || members.length === 0) continue;
		const gid = str(ng.id, 24) || `gal_split_${taxonomy.length + 1}`;
		for (const mid of members) removeFromAll(mid);
		const created = {
			id: gid,
			title,
			roleLabel: str(ng.roleLabel, 14) || "主题星系",
			summary: str(ng.summary, 64) || "",
			inclusionCriteria: `属于「${title}」主题`,
			exclusionCriteria: "",
			memberIds: [...new Set(members)]
		};
		taxonomy.push(created);
		byId.set(created.id, created);
	}
	if (Array.isArray(judge.moves)) for (const raw of judge.moves) {
		if (!raw || typeof raw !== "object") continue;
		const mv = raw;
		const fid = typeof mv.fileId === "string" ? mv.fileId : "";
		const toId = typeof mv.toGalaxyId === "string" ? mv.toGalaxyId : "";
		const dst = byId.get(toId);
		if (!fid || !validIds.has(fid) || !dst) continue;
		removeFromAll(fid);
		if (!dst.memberIds.includes(fid)) dst.memberIds.push(fid);
	}
	if (Array.isArray(judge.renames)) for (const raw of judge.renames) {
		if (!raw || typeof raw !== "object") continue;
		const rn = raw;
		const gid = typeof rn.galaxyId === "string" ? rn.galaxyId : "";
		const target = byId.get(gid);
		if (!target) continue;
		const nt = str(rn.title, 26);
		const ns = str(rn.summary, 64);
		if (nt) target.title = nt;
		if (ns) target.summary = ns;
	}
}
function normalizeGalaxies(taxonomy, allStubs) {
	const seenFiles = /* @__PURE__ */ new Set();
	const clean = [];
	for (const g of taxonomy) {
		const members = [];
		for (const mid of g.memberIds) if (!seenFiles.has(mid)) {
			seenFiles.add(mid);
			members.push(mid);
		}
		if (members.length === 0) continue;
		clean.push({
			...g,
			id: `gal_${clean.length + 1}`,
			memberIds: members
		});
	}
	const missing = allStubs.filter((s) => !seenFiles.has(s.id)).map((s) => s.id);
	if (missing.length > 0) clean.push({
		id: `gal_${clean.length + 1}`,
		title: "其他与辅助资料",
		roleLabel: "辅助资料",
		summary: "其余未归入主线主题的文件",
		inclusionCriteria: "",
		exclusionCriteria: "",
		memberIds: missing
	});
	return clean;
}
function recallCrossGalaxyCandidates(gal, allGalaxies, stubById, cardByNodeId, limit = 12) {
	const normToken = (t) => t.trim().toLowerCase();
	const galEntities = /* @__PURE__ */ new Set();
	const galHardTargets = /* @__PURE__ */ new Set();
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
	const scored = [];
	for (const otherGal of allGalaxies) {
		if (otherGal.id === gal.id) continue;
		for (const oid of otherGal.memberIds) {
			const c = cardByNodeId[oid];
			const s = stubById.get(oid);
			if (!s) continue;
			let score = 0;
			const shared = [];
			if (galHardTargets.has(s.name.toLowerCase())) {
				score += 5;
				shared.push("本地硬引用");
			}
			for (const ent of c?.entities ?? []) {
				const nt = normToken(ent);
				if (nt.length >= 2 && galEntities.has(nt)) {
					score += 2;
					if (!shared.includes(ent)) shared.push(ent);
				}
			}
			if (c?.subjectDomain && galEntities.has(normToken(c.subjectDomain))) {
				score += 1.5;
				if (!shared.includes(c.subjectDomain)) shared.push(c.subjectDomain);
			}
			if (score > 0) scored.push({
				score,
				id: oid,
				galaxy: otherGal.title,
				title: c?.displayTitle || s.name,
				summary: c?.summary || "",
				sharedEntities: shared.slice(0, 4)
			});
		}
	}
	scored.sort((a, b) => b.score - a.score);
	if (scored.length >= limit) return scored.slice(0, limit).map(({ score: _s,...rest }) => rest);
	const picked = new Set(scored.map((x) => x.id));
	const result = scored.map(({ score: _s,...rest }) => rest);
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
			sharedEntities: []
		});
	}
	return result;
}
function str(v, max = 80) {
	if (typeof v !== "string") return void 0;
	const t = v.trim();
	return t ? t.slice(0, max) : void 0;
}
function strList(v, maxItems = 5, maxLen = 20) {
	if (!Array.isArray(v)) return [];
	const out = [];
	const seen = /* @__PURE__ */ new Set();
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

//#endregion
//#region src/index.ts
const API_PREFIX = "/tianshu-dsh/api/";
const name = "tianshu-dsh";
const inject = [
	"subprocess",
	"tools",
	"webServer",
	"llm"
];
function resolveCoreExecutable() {
	const file = process.platform === "win32" ? "tianshu-core-windows-amd64.exe" : process.platform === "darwin" ? `tianshu-core-darwin-${process.arch}` : "tianshu-core-linux-amd64";
	return fileURLToPath(new URL(`../core/bin/${file}`, import.meta.url));
}
function getLlmService(ctx) {
	try {
		if (ctx.llm) return ctx.llm;
	} catch {}
	if (typeof ctx.get === "function") try {
		return ctx.get("llm");
	} catch {
		return;
	}
}
async function readJsonBody(req, maxBytes = 256 * 1024) {
	const chunks = [];
	let total = 0;
	for await (const chunk of req) {
		const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
		total += buf.length;
		if (total > maxBytes) throw new Error("request body too large");
		chunks.push(buf);
	}
	const text = Buffer.concat(chunks).toString("utf8").trim();
	if (!text) return {};
	return JSON.parse(text);
}
function sendJson(res, status, body) {
	const payload = JSON.stringify(body);
	res.writeHead(status, {
		"content-type": "application/json; charset=utf-8",
		"cache-control": "no-store"
	});
	res.end(payload);
}
function isAllowedOrigin(req) {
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
function getDefaultModelService(ctx, captured) {
	if (captured) return captured;
	if (typeof ctx.get === "function") try {
		return ctx.get("agentDefaultModel");
	} catch {
		return;
	}
}
async function readPreferredRoute(ctx, captured) {
	const svc = getDefaultModelService(ctx, captured);
	if (!svc || typeof svc.currentSelection !== "function") return void 0;
	try {
		const sel = await Promise.resolve(svc.currentSelection());
		const provider = typeof sel?.provider === "string" ? sel.provider.trim() : "";
		const model = typeof sel?.model === "string" ? sel.model.trim() : "";
		if (provider && model) return {
			provider,
			model
		};
	} catch {}
}
function registerApiRoutes(ctx, client, getCapturedDefaultModel) {
	if (ctx.webServer.host !== "127.0.0.1" && ctx.webServer.host !== "localhost") throw new Error("tianshu-dsh requires loopback DSH webServer");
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
			const subPath = url.pathname.slice(17);
			const method = req.method ?? "GET";
			try {
				if (method === "GET" && subPath === "status") {
					const { models, defaultRoute } = await listHostModels(getLlmService(ctx), await readPreferredRoute(ctx, getCapturedDefaultModel()));
					sendJson(res, 200, {
						coreReady: client.isRunning,
						llmAvailable: models.length > 0,
						modelRoute: defaultRoute ? `${defaultRoute.provider}/${defaultRoute.model}` : "local-deterministic-0token",
						defaultRoute,
						models,
						defaultPath: process.cwd()
					});
					return;
				}
				if (method === "GET" && subPath === "fs/places") {
					sendJson(res, 200, await client.call("fs.places", void 0, 1e4, ac.signal));
					return;
				}
				if (method === "POST" && subPath === "fs/browse") {
					const body = await readJsonBody(req);
					const targetPath = typeof body.path === "string" ? body.path : "";
					sendJson(res, 200, await client.call("fs.browse", { path: targetPath }, 1e4, ac.signal));
					return;
				}
				if (method === "POST" && subPath === "workspace/open") {
					const body = await readJsonBody(req);
					const rootPath = typeof body.rootPath === "string" ? body.rootPath.trim() : "";
					if (!rootPath) {
						sendJson(res, 400, { error: "rootPath is required" });
						return;
					}
					sendJson(res, 200, await client.call("workspace.open", { rootPath }, 6e4, ac.signal));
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
						connection: "keep-alive"
					});
					const writeEvent = (event, data) => {
						if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
					};
					const off = client.onNotification((notifMethod, params) => {
						if (notifMethod === "workspace.progress") writeEvent("progress", params);
					});
					const onAbort = () => {
						if (!res.writableEnded) {
							ac.abort();
							client.call("system.cancel", {}, 3e3).catch(() => {});
						}
					};
					res.once("close", onAbort);
					try {
						writeEvent("done", await client.call("workspace.open", { rootPath }, 9e4, ac.signal));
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
					sendJson(res, 200, await client.call("workspace.openCached", { archiveId }, 15e3, ac.signal));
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
						connection: "keep-alive"
					});
					const writeEvent = (event, data) => {
						if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
					};
					const off = client.onNotification((notifMethod, params) => {
						if (notifMethod === "workspace.progress") writeEvent("progress", params);
					});
					const onAbort = () => {
						if (!res.writableEnded) {
							ac.abort();
							client.call("system.cancel", {}, 3e3).catch(() => {});
						}
					};
					res.once("close", onAbort);
					try {
						writeEvent("done", await client.call("workspace.rebuild", { workspaceId }, 9e4, ac.signal));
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
					sendJson(res, 200, await client.call("aiGalaxy.get", {
						workspaceId,
						branchId
					}, 15e3, ac.signal));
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
					sendJson(res, 200, await client.call("aiGalaxy.prepare", {
						workspaceId,
						branchId,
						includeDigests: false
					}, 2e4, ac.signal));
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
						connection: "keep-alive"
					});
					const writeEvent = (event, data) => {
						if (!res.writableEnded) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
					};
					const onAbort = () => {
						if (!res.writableEnded) ac.abort();
					};
					res.once("close", onAbort);
					try {
						writeEvent("progress", {
							stage: "prepare",
							percent: 4,
							completedFiles: 0,
							totalFiles: 0,
							message: "正在本地提取文档正文骨架与检查语义缓存…"
						});
						const plan = await client.call("aiGalaxy.prepare", {
							workspaceId,
							branchId,
							includeDigests: true
						}, 9e4, ac.signal);
						if (plan.tier === "red") throw new Error(plan.tierMessage);
						const llm = getLlmService(ctx);
						const reqProvider = typeof body.provider === "string" ? body.provider.trim() : "";
						const reqModel = typeof body.model === "string" ? body.model.trim() : "";
						const hasExplicitModel = Boolean(reqProvider && reqModel);
						const commitPayload = await runAiGalaxyPipeline({
							llm,
							plan,
							preferredRoute: hasExplicitModel ? {
								provider: reqProvider,
								model: reqModel
							} : await readPreferredRoute(ctx, getCapturedDefaultModel()),
							strictRoute: hasExplicitModel,
							signal: ac.signal,
							onProgress: (prog) => writeEvent("progress", prog),
							onSaveCardsBatch: async (cards) => {
								await client.call("aiGalaxy.saveCards", { cards }, 15e3);
							}
						});
						writeEvent("done", await client.call("aiGalaxy.commit", commitPayload, 3e4, ac.signal));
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
					const tokenBudget = typeof body.tokenBudget === "number" ? body.tokenBudget : 3e3;
					if (!workspaceId) {
						sendJson(res, 400, { error: "workspaceId is required" });
						return;
					}
					const brief = await client.call("branch.brief", {
						workspaceId,
						branchId,
						tokenBudget
					}, 15e3, ac.signal);
					const llm = getLlmService(ctx);
					const reqProvider = typeof body.provider === "string" ? body.provider.trim() : "";
					const reqModel = typeof body.model === "string" ? body.model.trim() : "";
					const hasExplicitModel = Boolean(reqProvider && reqModel);
					const { proposal, modelUsed, mode } = await runHostLlmReveal({
						llm,
						brief,
						preferredRoute: hasExplicitModel ? {
							provider: reqProvider,
							model: reqModel
						} : await readPreferredRoute(ctx, getCapturedDefaultModel()),
						strictRoute: hasExplicitModel,
						signal: ac.signal
					});
					sendJson(res, 200, {
						snapshot: await client.call("overlay.applyReveal", proposal, 45e3, ac.signal),
						briefTokens: brief.estimatedTokens,
						modelUsed,
						mode
					});
					return;
				}
				if (method === "POST" && subPath === "overlay/patch") {
					const body = await readJsonBody(req);
					sendJson(res, 200, await client.call("overlay.patch", body, 1e4, ac.signal));
					return;
				}
				if (method === "POST" && subPath === "overlay/pin-branch") {
					const body = await readJsonBody(req);
					sendJson(res, 200, await client.call("overlay.pinBranch", {
						workspaceId: body.workspaceId,
						branchId: body.branchId ?? "root"
					}, 1e4, ac.signal));
					return;
				}
				if (method === "POST" && subPath === "context/export") {
					const body = await readJsonBody(req);
					sendJson(res, 200, await client.call("context.export", {
						workspaceId: body.workspaceId,
						nodeIds: Array.isArray(body.nodeIds) ? body.nodeIds : [],
						mode: body.mode === "summary" ? "summary" : "files"
					}, 1e4, ac.signal));
					return;
				}
				sendJson(res, 404, { error: `unknown endpoint: ${method} ${subPath}` });
			} catch (err) {
				if (ac.signal.aborted) return;
				sendJson(res, 500, { error: err instanceof Error ? err.message : String(err) });
			}
		}
	});
}
function registerAgentTools(ctx, client) {
	const disposers = [ctx.tools.register(defineTool({
		name: "tianshu_inspect_directory",
		description: "Use to quickly understand a local directory without burning tokens: returns core files, waste/duplicate files, hard reference/evolution edges, and a token-budgeted skeleton.",
		parameters: {
			root_path: {
				type: "string",
				required: true,
				description: "Absolute path to the local directory to inspect."
			},
			token_budget: {
				type: "number",
				description: "Strict token budget for the summary brief (default 2500)."
			}
		},
		output: { formatResult: (data) => JSON.stringify(data, null, 2) },
		timeoutMs: 25e3,
		isConcurrencySafe: () => true,
		execute: async (args, exec) => {
			const snap = await client.call("workspace.open", { rootPath: args.root_path }, 2e4, exec.signal);
			const brief = await client.call("branch.brief", {
				workspaceId: snap.workspaceId,
				branchId: "root",
				tokenBudget: args.token_budget ?? 2500
			}, 1e4, exec.signal);
			return {
				rootName: snap.rootName,
				stats: snap.stats,
				coreFiles: snap.nodes.filter((n) => snap.coreNodeIds.includes(n.id)).map((n) => ({
					path: n.relPath,
					title: n.displayTitle || n.name,
					reason: n.roleReason
				})),
				wasteFiles: snap.nodes.filter((n) => snap.wasteNodeIds.includes(n.id)).slice(0, 15).map((n) => ({
					path: n.relPath,
					reason: n.roleReason
				})),
				brief
			};
		}
	}))];
	return () => {
		for (const d of disposers.reverse()) d();
	};
}
function apply(ctx) {
	let capturedDefaultModel;
	try {
		ctx.inject?.(["agentDefaultModel"], (subCtx) => {
			capturedDefaultModel = subCtx.agentDefaultModel;
			return () => {
				capturedDefaultModel = void 0;
			};
		});
	} catch {}
	ctx.effect(() => {
		const dataDir = dshHomePath("data", "tianshu_dsh");
		const executable = resolveCoreExecutable();
		const client = new CoreClient({
			subprocess: ctx.subprocess,
			executable,
			cwd: dirname(executable),
			dataDir
		});
		let disposed = false;
		let disposeTools;
		const disposeApi = registerApiRoutes(ctx, client, () => capturedDefaultModel);
		const startup = Promise.all([mkdir(dataDir, { recursive: true }), ...process.platform !== "win32" ? [chmod(executable, 493)] : []]).then(() => client.ensureStarted()).then(() => {
			if (!disposed) {
				disposeTools = registerAgentTools(ctx, client);
				ctx.logger?.info(`tianshu-dsh: core ready; overlay dir ${join("$DSH_HOME", "data", "tianshu_dsh")}`);
			}
		}).catch((err) => {
			if (!disposed) ctx.logger?.error(`tianshu-dsh: core startup failed: ${String(err)}`);
		});
		return () => {
			disposed = true;
			disposeTools?.();
			disposeApi();
			return startup.then(() => client.dispose(), () => client.dispose());
		};
	}, "tianshu-dsh: lifecycle");
}

//#endregion
export { apply, inject, name, runAiGalaxyPipeline };