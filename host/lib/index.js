import z from "@deepseek-ai/schemastery";
import { credentialRef } from "@deepseek-ai/dsh-credentials";
import { settingsNamespace } from "@deepseek-ai/dsh-settings";
import { defineTool } from "@deepseek-ai/dsh-tools";
import { deadline, timeoutOf } from "@deepseek-ai/dsh-timeout";
//#region lib/types/usage.js
/**
* OpenCode Go quota retrieval: one bounded HTTP GET against the subscription
* usage endpoint plus tolerant extraction of the quota windows. The endpoint
* contract is deployment-configurable because OpenCode's usage surface has
* shipped under several hosts and JSON shapes; the extractor accepts the
* documented variants and fails loud with a snippet of what the endpoint
* actually returned.
* @module @deepseek-ai/dsh-opencode-go-usage/usage
*/
var __addDisposableResource = function(env, value, async) {
	if (value !== null && value !== void 0) {
		if (typeof value !== "object" && typeof value !== "function") throw new TypeError("Object expected.");
		var dispose, inner;
		if (async) {
			if (!Symbol.asyncDispose) throw new TypeError("Symbol.asyncDispose is not defined.");
			dispose = value[Symbol.asyncDispose];
		}
		if (dispose === void 0) {
			if (!Symbol.dispose) throw new TypeError("Symbol.dispose is not defined.");
			dispose = value[Symbol.dispose];
			if (async) inner = dispose;
		}
		if (typeof dispose !== "function") throw new TypeError("Object not disposable.");
		if (inner) dispose = function() {
			try {
				inner.call(this);
			} catch (e) {
				return Promise.reject(e);
			}
		};
		env.stack.push({
			value,
			dispose,
			async
		});
	} else if (async) env.stack.push({ async: true });
	return value;
};
var __disposeResources = (function(SuppressedError) {
	return function(env) {
		function fail(e) {
			env.error = env.hasError ? new SuppressedError(e, env.error, "An error was suppressed during disposal.") : e;
			env.hasError = true;
		}
		var r, s = 0;
		function next() {
			while (r = env.stack.pop()) try {
				if (!r.async && s === 1) return s = 0, env.stack.push(r), Promise.resolve().then(next);
				if (r.dispose) {
					var result = r.dispose.call(r.value);
					if (r.async) return s |= 2, Promise.resolve(result).then(next, function(e) {
						fail(e);
						return next();
					});
				} else s |= 1;
			} catch (e) {
				fail(e);
			}
			if (s === 1) return env.hasError ? Promise.reject(env.error) : Promise.resolve();
			if (env.hasError) throw env.error;
		}
		return next();
	};
})(typeof SuppressedError === "function" ? SuppressedError : function(error, suppressed, message) {
	var e = new Error(message);
	return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
});
/** Default usage endpoint: OpenCode's quota API on the same gateway as the Go model routes. */
const DEFAULT_USAGE_ENDPOINT = "https://opencode.ai/zen/go/v1/usage";
/** Default cooperative timeout budget for one quota query, in milliseconds. */
const DEFAULT_TIMEOUT_MS = 15e3;
/** Default cap on one quota response body, in bytes. */
const DEFAULT_MAX_RESPONSE_BYTES = 262144;
/** A quota-query failure with a stable code and a human message. */
var UsageError = class extends Error {
	code;
	constructor(code, message, options) {
		super(message, options);
		this.code = code;
		this.name = "UsageError";
	}
};
/** Read one JSON body up to a byte cap. */
async function readJson(response, maxBytes, signal) {
	const declared = response.headers.get("content-length");
	if (declared !== null) {
		const length = Number(declared);
		if (Number.isFinite(length) && length > maxBytes) {
			await response.body?.cancel();
			throw new UsageError("INVALID_RESPONSE", `usage response exceeds the maximum of ${maxBytes} bytes`);
		}
	}
	if (response.body === null) throw new UsageError("INVALID_RESPONSE", "usage response has no body");
	const chunks = [];
	let total = 0;
	const reader = response.body.getReader();
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			const remaining = maxBytes - total;
			if (value.byteLength > remaining) {
				await reader.cancel();
				throw new UsageError("INVALID_RESPONSE", `usage response exceeds the maximum of ${maxBytes} bytes`);
			}
			chunks.push(value);
			total += value.byteLength;
		}
	} catch (error) {
		if (error instanceof UsageError) throw error;
		const timeout = timeoutOf(signal);
		if (timeout !== void 0) throw new UsageError("TIMEOUT", "opencode go usage request timed out", { cause: timeout });
		if (signal.aborted) throw new UsageError("ABORTED", "opencode go usage request aborted", { cause: error });
		throw new UsageError("NETWORK_ERROR", `opencode go usage request failed: ${String(error)}`, { cause: error });
	} finally {
		await reader.cancel().catch(() => {});
	}
	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	try {
		return JSON.parse(new TextDecoder().decode(bytes));
	} catch (error) {
		throw new UsageError("INVALID_RESPONSE", `usage response is not valid JSON: ${String(error)}`, { cause: error });
	}
}
/** A number that is finite and non-negative, or `undefined`. */
function amount(value) {
	return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : void 0;
}
/** A non-empty trimmed string, or `undefined`. */
function label(value) {
	return typeof value === "string" && value.trim().length > 0 ? value.trim() : void 0;
}
/** One item that carries a usable used/limit pair or a percent-only window, or `undefined`. */
function windowFrom(item) {
	let limit = amount(item.limit);
	let used = amount(item.used);
	if (used === void 0 && limit !== void 0) {
		const remaining = amount(item.remaining);
		if (remaining !== void 0) used = Math.max(0, limit - remaining);
	}
	let unit;
	if (used === void 0 || limit === void 0 || limit <= 0) {
		const percent = amount(item.percent);
		if (percent === void 0) return void 0;
		used = percent;
		limit = 100;
		unit = "%";
	}
	const window = label(item.window) ?? label(item.period) ?? label(item.name) ?? label(item.category) ?? label(item.duration) ?? "total";
	const resetsAt = label(item.resetsAt) ?? label(item.resetAt) ?? label(item.renewsAt) ?? label(item.renewAt) ?? label(item.expiresAt) ?? label(item.reset);
	const status = label(item.status);
	return {
		window,
		used,
		limit,
		remaining: Math.max(0, limit - used),
		percentUsed: Math.round(used / limit * 1e3) / 10,
		...resetsAt !== void 0 ? { resetsAt } : {},
		...status !== void 0 ? { status } : {},
		...unit !== void 0 ? { unit } : {}
	};
}
/** Every array of quota windows the payload exposes, best match first. */
function windowArrays(payload) {
	if (!Array.isArray(payload)) return [];
	return payload.filter((entry) => typeof entry === "object" && entry !== null && ("limit" in entry && ("used" in entry || "remaining" in entry) || "percent" in entry));
}
/**
* Every window in a dict-shaped payload: `{ monthly: {...}, weekly: {...} }`.
* Each value must itself carry a used/limit pair; the dict key supplies the
* window name when the value has none.
*/
function windowDict(payload) {
	if (typeof payload !== "object" || payload === null || Array.isArray(payload)) return [];
	const windows = [];
	for (const [name, value] of Object.entries(payload)) {
		if (typeof value !== "object" || value === null) continue;
		const entry = { ...value };
		if (label(entry.window) === void 0 && label(entry.name) === void 0) entry.window = name;
		const window = windowFrom(entry);
		if (window !== void 0) windows.push(window);
	}
	return windows;
}
/** Unwrap one `data`/`result` envelope level when the payload is an object. */
function unwrapEnvelope(payload) {
	if (typeof payload !== "object" || payload === null) return payload;
	const record = payload;
	for (const key of ["data", "result"]) {
		const nested = record[key];
		if (typeof nested === "object" && nested !== null) return nested;
	}
	return payload;
}
/**
* Extract the quota windows from a usage endpoint response. Accepts a bare
* `{used, limit}` object, an array of window entries, a dict keyed by window
* name (`{ monthly: {...}, weekly: {...} }`), or the same shapes under one
* `data`/`result` envelope or a known container key; each entry's identity
* comes from any of `window`/`period`/`name`/`category`/`duration` (or the
* dict key). The extraction is explicit about shape fields, not a recursive
* scan, so unrelated nested numbers never get mistaken for quota.
* @param payload - the parsed endpoint response.
* @returns the extracted windows in endpoint order.
*/
function extractUsageWindows(payload) {
	const envelope = unwrapEnvelope(payload);
	if (typeof envelope === "object" && envelope !== null && !Array.isArray(envelope)) {
		const record = envelope;
		const direct = windowFrom(record);
		if (direct !== void 0) return [direct];
		for (const key of [
			"usage",
			"quota",
			"windows",
			"limits",
			"allowances"
		]) {
			const arrays = windowArrays(record[key]);
			if (arrays.length > 0) return arrays.map(windowFrom).filter((w) => w !== void 0);
			const dict = windowDict(record[key]);
			if (dict.length > 0) return dict;
		}
		const dict = windowDict(record);
		if (dict.length > 0) return dict;
	}
	if (Array.isArray(envelope)) {
		const windows = windowArrays(envelope).map(windowFrom).filter((w) => w !== void 0);
		if (windows.length > 0) return windows;
	}
	return [];
}
/** The plan name a usage payload reports, or `Go` when absent. */
function planFrom(payload) {
	const envelope = unwrapEnvelope(payload);
	/* v8 ignore next 3 -- a scalar envelope never survives window extraction, so the object branch is the only reachable one. */
	if (typeof envelope === "object" && envelope !== null) {
		const record = envelope;
		const plan = label(record.plan) ?? label(record.tier) ?? label(record.planName) ?? label(record.subscription);
		if (plan !== void 0) return plan;
	}
	return "Go";
}
/** The currency or unit a usage payload reports, or an empty string. */
function currencyFrom(payload) {
	const envelope = unwrapEnvelope(payload);
	/* v8 ignore next 3 -- same reachability argument as planFrom. */
	if (typeof envelope === "object" && envelope !== null) {
		const record = envelope;
		return label(record.currency) ?? label(record.unit) ?? "";
	}
	/* v8 ignore next -- dead by construction: the object branch's `?? ''` chain always returns a string. */
	return "";
}
/**
* Query the OpenCode Go usage endpoint once.
* @param endpoint - the usage endpoint URL.
* @param apiKey - the OpenCode API key sent as the bearer token.
* @param signal - caller cancellation, fused with the deadline.
* @param timeoutMs - cooperative timeout budget in milliseconds.
* @param maxResponseBytes - cap on the response body.
* @returns the canonical quota result.
*/
async function fetchOpenCodeGoUsage(endpoint, apiKey, signal, timeoutMs = DEFAULT_TIMEOUT_MS, maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES) {
	const env_1 = {
		stack: [],
		error: void 0,
		hasError: false
	};
	try {
		const deadlineScope = __addDisposableResource(env_1, deadline(signal, timeoutMs, "OPENCODE_GO_USAGE_TIMEOUT"), false);
		let response;
		try {
			response = await fetch(endpoint, {
				method: "GET",
				headers: {
					authorization: `Bearer ${apiKey}`,
					accept: "application/json",
					"user-agent": "dsh-opencode-go-usage"
				},
				signal: deadlineScope.signal
			});
		} catch (error) {
			const timeout = timeoutOf(deadlineScope.signal);
			if (timeout !== void 0) throw new UsageError("TIMEOUT", "opencode go usage request timed out", { cause: timeout });
			if (deadlineScope.signal.aborted) throw new UsageError("ABORTED", "opencode go usage request aborted", { cause: error });
			throw new UsageError("NETWORK_ERROR", `opencode go usage request failed: ${String(error)}`, { cause: error });
		}
		if (!response.ok) {
			const detail = await response.text().catch(() => "");
			const snippet = detail.length > 0 ? `: ${detail.slice(0, 500)}` : "";
			throw new UsageError("HTTP_ERROR", `opencode go usage endpoint returned HTTP ${response.status}${snippet}`);
		}
		const payload = await readJson(response, maxResponseBytes, deadlineScope.signal);
		const windows = extractUsageWindows(payload);
		if (windows.length === 0) throw new UsageError("INVALID_RESPONSE", `opencode go usage endpoint returned no recognizable quota windows: ${JSON.stringify(payload).slice(0, 500)}`);
		return {
			plan: planFrom(payload),
			currency: currencyFrom(payload),
			windows,
			fetchedAt: (/* @__PURE__ */ new Date()).toISOString()
		};
	} catch (e_1) {
		env_1.error = e_1;
		env_1.hasError = true;
	} finally {
		__disposeResources(env_1);
	}
}
//#endregion
//#region lib/types/index.js
/**
* Model-facing `opencode_go_usage` tool: queries the OpenCode Go subscription
* quota endpoint with the OpenCode API key and reports every quota window
* (used, remaining, percent). The key resolves through the credentials seam at
* call time from the configured environment-variable reference — the same
* `OPENCODE_API_KEY` the pi-ai `opencode-go` provider route reads — so a key
* changed in env/.env reaches the next call without a restart. The endpoint,
* key reference, and timeouts are validated plugin config; the tool carries no
* parameters because the quota surface is one snapshot.
* @module @deepseek-ai/dsh-opencode-go-usage
*/
/** The HTTP route the web button queries for a quota snapshot. */
const QUOTA_ROUTE_PATH = "/opencode-go-usage";
/** Cordis plugin name used by loader diagnostics. */
const name = "opencode-go-usage";
/** Services required before the quota tool can register. */
const inject = ["tools"];
/** The pi-ai settings namespace whose opencode-go profiles record Models-page bindings. */
const LLM_PI_AI_NS = settingsNamespace("llm-pi-ai");
/** Whether a pi-ai route looks like an OpenCode route: its key or endpoint says so. */
function isOpenCodeRoute(route, profile) {
	return route.toLowerCase().includes("opencode") || (profile?.baseURL ?? "").toLowerCase().includes("opencode");
}
const Config = z.object({
	apiKeyEnv: z.string().default("OPENCODE_API_KEY"),
	usageEndpoint: z.string().default(DEFAULT_USAGE_ENDPOINT),
	autoDetectApiKey: z.boolean().default(true),
	timeoutMs: z.number().default(DEFAULT_TIMEOUT_MS),
	maxResponseBytes: z.number().default(DEFAULT_MAX_RESPONSE_BYTES)
});
function assertPositiveInteger(name, value) {
	if (!Number.isInteger(value) || value < 1) throw new Error(`opencode-go-usage: ${name} must be a positive integer`);
}
/** The canonical output schema's window entry. */
const windowSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		window: {
			type: "string",
			required: true
		},
		used: {
			type: "number",
			required: true
		},
		limit: {
			type: "number",
			required: true
		},
		remaining: {
			type: "number",
			required: true
		},
		percentUsed: {
			type: "number",
			required: true
		},
		resetsAt: { type: "string" },
		status: { type: "string" },
		unit: { type: "string" }
	}
};
/** One human line for a quota window, in the endpoint's currency. */
function windowLine(window, currency) {
	const unit = window.unit === "%" ? "%" : currency.length > 0 ? ` ${currency}` : "";
	const status = window.status !== void 0 && window.status !== "ok" ? ` (${window.status})` : "";
	const resets = window.resetsAt !== void 0 ? ` (resets ${window.resetsAt})` : "";
	return `${window.window}: ${window.used}${unit} used of ${window.limit}${unit} (${window.percentUsed}%), ${window.remaining}${unit} remaining${status}${resets}`;
}
/** The model-facing summary of one quota snapshot. */
function summarize(value) {
	const lines = value.windows.map((window) => `- ${windowLine(window, value.currency)}`);
	return `OpenCode Go quota — plan ${value.plan}:\n${lines.join("\n")}`;
}
/** The pending tool-call card: one titled row, no salient input to show. */
function presentCallView() {
	return {
		card: "generic",
		title: "Query OpenCode Go quota",
		kind: "fetch"
	};
}
/** The completed tool-call card, rebuilt from persisted result metadata. */
function presentResultView(result) {
	const meta = result.meta;
	return {
		card: "generic",
		title: "OpenCode Go quota",
		content: [{
			type: "text",
			text: meta !== void 0 ? summarize(meta) : result.content.find((block) => block.type === "text")?.text ?? "query failed"
		}]
	};
}
/**
* Registry adapter for `ToolDefinition.presentResult`: the registry hands
* `(args, result)`, the presenter needs only the result.
* @param _args - the (empty) call arguments, unused by the presenter.
* @param result - the completed outcome handed to the presenter.
* @returns the completed quota card.
*/
function presentResultAdapter(_args, result) {
	return presentResultView(result);
}
/** Resolve one credential reference: credentials seam first, process env as fallback. */
async function resolveRef(ctx, ref) {
	const credentials = ctx.get("credentials");
	if (credentials !== void 0) {
		const resolved = await credentials.resolve(ref);
		if (resolved !== void 0) return resolved.value;
	}
	const fallback = process.env[ref];
	return typeof fallback === "string" && fallback.length > 0 ? fallback : void 0;
}
/**
* The credential references the Models page bound for OpenCode routes, in
* settings order. A route matches when its key or baseURL names OpenCode; a
* malformed reference in a sibling profile is skipped, not thrown: the failing
* credential is this tool's own, and discovery must not turn another plugin's
* misconfiguration into this tool's error.
*/
function boundProviderRefs(ctx) {
	const settings = ctx.get("settings");
	if (settings === void 0) return [];
	const namespace = settings.get(LLM_PI_AI_NS);
	const refs = [];
	for (const [route, profile] of Object.entries(namespace?.providers ?? {})) {
		if (!isOpenCodeRoute(route, profile)) continue;
		const ref = profile.apiKeyEnv;
		if (ref === void 0 || ref.length === 0) continue;
		try {
			refs.push(credentialRef(ref));
		} catch {}
	}
	return refs;
}
/**
* The credential reference the Models page bound for one named OpenCode route,
* or `undefined` when the route is not bound / not OpenCode / names no usable
* reference.
*/
function boundProviderRef(ctx, route) {
	const settings = ctx.get("settings");
	if (settings === void 0) return void 0;
	const profile = settings.get(LLM_PI_AI_NS)?.providers?.[route];
	if (profile === void 0 || !isOpenCodeRoute(route, profile)) return void 0;
	const ref = profile.apiKeyEnv;
	if (ref === void 0 || ref.length === 0) return void 0;
	try {
		return credentialRef(ref);
	} catch {
		return;
	}
}
/**
* Resolve the API key for one call: the configured reference first, then each
* credential bound for an OpenCode route on the Models page, in settings order.
* A named `providerRoute` (the conversation's current OpenCode provider) pins
* discovery to that route's own credential instead of the first bound one.
*/
async function resolveApiKey(ctx, ref, autoDetect, providerRoute) {
	const direct = await resolveRef(ctx, ref);
	if (direct !== void 0) return direct;
	if (providerRoute !== void 0 && providerRoute.length > 0) {
		const bound = boundProviderRef(ctx, providerRoute);
		if (bound === void 0) throw new UsageError("NO_API_KEY", `opencode go usage: provider "${providerRoute}" is not a bound OpenCode route — set its apiKeyEnv on the Models page`);
		const value = await resolveRef(ctx, bound);
		if (value !== void 0) return value;
		throw new UsageError("NO_API_KEY", `opencode go usage: no API key for "${bound}" — set it in the environment, in $DSH_HOME/.credentials.yaml, or on the Models page`);
	}
	if (autoDetect) for (const bound of boundProviderRefs(ctx)) {
		const value = await resolveRef(ctx, bound);
		if (value !== void 0) return value;
	}
	throw new UsageError("NO_API_KEY", `opencode go usage: no API key for "${ref}" — set it in the environment, in $DSH_HOME/.credentials.yaml, or on the Models page for the opencode-go provider`);
}
/**
* Register the `opencode_go_usage` tool.
* @param ctx - registrant context carrying the tool registry.
* @param config - deployment's quota-query policy.
*/
function apply(ctx, config) {
	const resolved = config;
	assertPositiveInteger("timeoutMs", resolved.timeoutMs);
	assertPositiveInteger("maxResponseBytes", resolved.maxResponseBytes);
	const ref = credentialRef(resolved.apiKeyEnv);
	ctx.tools.register(defineTool({
		name: "opencode_go_usage",
		description: "Query the OpenCode Go (opencode.ai Go plan) subscription: every quota window with used, remaining, and percent of the allowance. Takes no arguments; call it to check how much of the plan is left.",
		parameters: {},
		output: {
			schema: {
				type: "object",
				additionalProperties: false,
				properties: {
					plan: {
						type: "string",
						required: true
					},
					currency: {
						type: "string",
						required: true
					},
					windows: {
						type: "array",
						required: true,
						items: windowSchema
					},
					fetchedAt: {
						type: "string",
						required: true
					}
				}
			},
			render: (_args, value) => [{
				type: "text",
				text: summarize(value)
			}],
			presentationMeta: (_args, value) => value
		},
		async execute(_args, exec) {
			return await fetchOpenCodeGoUsage(resolved.usageEndpoint, await resolveApiKey(ctx, ref, resolved.autoDetectApiKey), exec.signal, resolved.timeoutMs, resolved.maxResponseBytes);
		},
		presentCall: presentCallView,
		presentResult: presentResultAdapter
	}));
	ctx.inject(["webServer"], (webCtx) => {
		webCtx.effect(() => webCtx.webServer.register({
			kind: "exact",
			path: QUOTA_ROUTE_PATH,
			handler: async (req, res) => {
				if (req.method !== "GET") {
					res.writeHead(405);
					res.end();
					return;
				}
				try {
					const provider = new URL(req.url ?? "/", "http://x").searchParams.get("provider") ?? void 0;
					const apiKey = await resolveApiKey(webCtx, ref, resolved.autoDetectApiKey, provider);
					const data = await fetchOpenCodeGoUsage(resolved.usageEndpoint, apiKey, new AbortController().signal, resolved.timeoutMs, resolved.maxResponseBytes);
					res.writeHead(200, {
						"content-type": "application/json",
						"cache-control": "no-store"
					});
					res.end(JSON.stringify({
						ok: true,
						data
					}));
				} catch (error) {
					/* v8 ignore next -- non-UsageError fallback is defensive; every route failure is a UsageError. */
					const code = error instanceof UsageError ? error.code : "UNKNOWN";
					/* v8 ignore next -- non-Error message fallback is defensive; every route failure is an Error. */
					const message = error instanceof Error ? error.message : String(error);
					const status = code === "NO_API_KEY" ? 400 : code === "TIMEOUT" ? 504 : 502;
					res.writeHead(status, {
						"content-type": "application/json",
						"cache-control": "no-store"
					});
					res.end(JSON.stringify({
						ok: false,
						error: {
							code,
							message
						}
					}));
				}
			}
		}), "opencode-go-usage: quota route");
	});
}
//#endregion
export { Config, QUOTA_ROUTE_PATH, apply, inject, name, presentCallView, presentResultAdapter, presentResultView, summarize, windowLine };
