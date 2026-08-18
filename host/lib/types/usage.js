/**
 * OpenCode Go quota retrieval: one bounded HTTP GET against the subscription
 * usage endpoint plus tolerant extraction of the quota windows. The endpoint
 * contract is deployment-configurable because OpenCode's usage surface has
 * shipped under several hosts and JSON shapes; the extractor accepts the
 * documented variants and fails loud with a snippet of what the endpoint
 * actually returned.
 * @module @deepseek-ai/dsh-opencode-go-usage/usage
 */
var __addDisposableResource = (this && this.__addDisposableResource) || function (env, value, async) {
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
        if (inner) dispose = function() { try { inner.call(this); } catch (e) { return Promise.reject(e); } };
        env.stack.push({ value: value, dispose: dispose, async: async });
    }
    else if (async) {
        env.stack.push({ async: true });
    }
    return value;
};
var __disposeResources = (this && this.__disposeResources) || (function (SuppressedError) {
    return function (env) {
        function fail(e) {
            env.error = env.hasError ? new SuppressedError(e, env.error, "An error was suppressed during disposal.") : e;
            env.hasError = true;
        }
        var r, s = 0;
        function next() {
            while (r = env.stack.pop()) {
                try {
                    if (!r.async && s === 1) return s = 0, env.stack.push(r), Promise.resolve().then(next);
                    if (r.dispose) {
                        var result = r.dispose.call(r.value);
                        if (r.async) return s |= 2, Promise.resolve(result).then(next, function(e) { fail(e); return next(); });
                    }
                    else s |= 1;
                }
                catch (e) {
                    fail(e);
                }
            }
            if (s === 1) return env.hasError ? Promise.reject(env.error) : Promise.resolve();
            if (env.hasError) throw env.error;
        }
        return next();
    };
})(typeof SuppressedError === "function" ? SuppressedError : function (error, suppressed, message) {
    var e = new Error(message);
    return e.name = "SuppressedError", e.error = error, e.suppressed = suppressed, e;
});
import { deadline, timeoutOf } from '@deepseek-ai/dsh-timeout';
/** Default usage endpoint: OpenCode's quota API on the same gateway as the Go model routes. */
export const DEFAULT_USAGE_ENDPOINT = 'https://opencode.ai/zen/go/v1/usage';
/** Default cooperative timeout budget for one quota query, in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 15_000;
/** Default cap on one quota response body, in bytes. */
export const DEFAULT_MAX_RESPONSE_BYTES = 262_144;
/** A quota-query failure with a stable code and a human message. */
export class UsageError extends Error {
    code;
    constructor(code, message, options) {
        super(message, options);
        this.code = code;
        this.name = 'UsageError';
    }
}
/** Read one JSON body up to a byte cap. */
async function readJson(response, maxBytes, signal) {
    const declared = response.headers.get('content-length');
    if (declared !== null) {
        const length = Number(declared);
        if (Number.isFinite(length) && length > maxBytes) {
            await response.body?.cancel();
            throw new UsageError('INVALID_RESPONSE', `usage response exceeds the maximum of ${maxBytes} bytes`);
        }
    }
    if (response.body === null)
        throw new UsageError('INVALID_RESPONSE', 'usage response has no body');
    const chunks = [];
    let total = 0;
    const reader = response.body.getReader();
    try {
        for (;;) {
            const { done, value } = await reader.read();
            if (done)
                break;
            const remaining = maxBytes - total;
            if (value.byteLength > remaining) {
                await reader.cancel();
                throw new UsageError('INVALID_RESPONSE', `usage response exceeds the maximum of ${maxBytes} bytes`);
            }
            chunks.push(value);
            total += value.byteLength;
        }
    }
    catch (error) {
        // The mid-read cap throw is already classified; only transport faults land here.
        if (error instanceof UsageError)
            throw error;
        const timeout = timeoutOf(signal);
        if (timeout !== undefined)
            throw new UsageError('TIMEOUT', 'opencode go usage request timed out', { cause: timeout });
        if (signal.aborted)
            throw new UsageError('ABORTED', 'opencode go usage request aborted', { cause: error });
        throw new UsageError('NETWORK_ERROR', `opencode go usage request failed: ${String(error)}`, { cause: error });
    }
    finally {
        await reader.cancel().catch(() => {
            // Best-effort cleanup after a completed or failed read; the collected bytes stand.
        });
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
    }
    try {
        return JSON.parse(new TextDecoder().decode(bytes));
    }
    catch (error) {
        throw new UsageError('INVALID_RESPONSE', `usage response is not valid JSON: ${String(error)}`, { cause: error });
    }
}
/** A number that is finite and non-negative, or `undefined`. */
function amount(value) {
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}
/** A non-empty trimmed string, or `undefined`. */
function label(value) {
    return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}
/** One item that carries a usable used/limit pair or a percent-only window, or `undefined`. */
function windowFrom(item) {
    let limit = amount(item.limit);
    let used = amount(item.used);
    if (used === undefined && limit !== undefined) {
        const remaining = amount(item.remaining);
        if (remaining !== undefined)
            used = Math.max(0, limit - remaining);
    }
    let unit;
    if (used === undefined || limit === undefined || limit <= 0) {
        // Percent-only window: the endpoint reports consumption as a percentage.
        const percent = amount(item.percent);
        if (percent === undefined)
            return undefined;
        used = percent;
        limit = 100;
        unit = '%';
    }
    const window = label(item.window) ?? label(item.period) ?? label(item.name) ?? label(item.category) ?? label(item.duration) ?? 'total';
    const resetsAt = label(item.resetsAt) ?? label(item.resetAt) ?? label(item.renewsAt) ?? label(item.renewAt)
        ?? label(item.expiresAt) ?? label(item.reset);
    const status = label(item.status);
    return {
        window,
        used,
        limit,
        remaining: Math.max(0, limit - used),
        percentUsed: Math.round((used / limit) * 1000) / 10,
        ...(resetsAt !== undefined ? { resetsAt } : {}),
        ...(status !== undefined ? { status } : {}),
        ...(unit !== undefined ? { unit } : {}),
    };
}
/** Every array of quota windows the payload exposes, best match first. */
function windowArrays(payload) {
    if (!Array.isArray(payload))
        return [];
    return payload.filter((entry) => typeof entry === 'object' && entry !== null
        && ('limit' in entry && ('used' in entry || 'remaining' in entry) || 'percent' in entry));
}
/**
 * Every window in a dict-shaped payload: `{ monthly: {...}, weekly: {...} }`.
 * Each value must itself carry a used/limit pair; the dict key supplies the
 * window name when the value has none.
 */
function windowDict(payload) {
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload))
        return [];
    const windows = [];
    for (const [name, value] of Object.entries(payload)) {
        if (typeof value !== 'object' || value === null)
            continue;
        const entry = { ...value };
        if (label(entry.window) === undefined && label(entry.name) === undefined)
            entry.window = name;
        const window = windowFrom(entry);
        if (window !== undefined)
            windows.push(window);
    }
    return windows;
}
/** Unwrap one `data`/`result` envelope level when the payload is an object. */
function unwrapEnvelope(payload) {
    if (typeof payload !== 'object' || payload === null)
        return payload;
    const record = payload;
    for (const key of ['data', 'result']) {
        const nested = record[key];
        if (typeof nested === 'object' && nested !== null)
            return nested;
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
export function extractUsageWindows(payload) {
    const envelope = unwrapEnvelope(payload);
    if (typeof envelope === 'object' && envelope !== null && !Array.isArray(envelope)) {
        const record = envelope;
        const direct = windowFrom(record);
        if (direct !== undefined)
            return [direct];
        for (const key of ['usage', 'quota', 'windows', 'limits', 'allowances']) {
            const arrays = windowArrays(record[key]);
            if (arrays.length > 0)
                return arrays.map(windowFrom).filter((w) => w !== undefined);
            const dict = windowDict(record[key]);
            if (dict.length > 0)
                return dict;
        }
        const dict = windowDict(record);
        if (dict.length > 0)
            return dict;
    }
    if (Array.isArray(envelope)) {
        const windows = windowArrays(envelope).map(windowFrom).filter((w) => w !== undefined);
        if (windows.length > 0)
            return windows;
    }
    return [];
}
/** The plan name a usage payload reports, or `Go` when absent. */
function planFrom(payload) {
    const envelope = unwrapEnvelope(payload);
    /* v8 ignore next 3 -- a scalar envelope never survives window extraction, so the object branch is the only reachable one. */
    if (typeof envelope === 'object' && envelope !== null) {
        const record = envelope;
        const plan = label(record.plan) ?? label(record.tier) ?? label(record.planName) ?? label(record.subscription);
        if (plan !== undefined)
            return plan;
    }
    return 'Go';
}
/** The currency or unit a usage payload reports, or an empty string. */
function currencyFrom(payload) {
    const envelope = unwrapEnvelope(payload);
    /* v8 ignore next 3 -- same reachability argument as planFrom. */
    if (typeof envelope === 'object' && envelope !== null) {
        const record = envelope;
        return label(record.currency) ?? label(record.unit) ?? '';
    }
    /* v8 ignore next -- dead by construction: the object branch's `?? ''` chain always returns a string. */
    return '';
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
export async function fetchOpenCodeGoUsage(endpoint, apiKey, signal, timeoutMs = DEFAULT_TIMEOUT_MS, maxResponseBytes = DEFAULT_MAX_RESPONSE_BYTES) {
    const env_1 = { stack: [], error: void 0, hasError: false };
    try {
        const deadlineScope = __addDisposableResource(env_1, deadline(signal, timeoutMs, 'OPENCODE_GO_USAGE_TIMEOUT'), false);
        let response;
        try {
            response = await fetch(endpoint, {
                method: 'GET',
                headers: {
                    authorization: `Bearer ${apiKey}`,
                    accept: 'application/json',
                    'user-agent': 'dsh-opencode-go-usage',
                },
                signal: deadlineScope.signal,
            });
        }
        catch (error) {
            const timeout = timeoutOf(deadlineScope.signal);
            if (timeout !== undefined)
                throw new UsageError('TIMEOUT', 'opencode go usage request timed out', { cause: timeout });
            if (deadlineScope.signal.aborted)
                throw new UsageError('ABORTED', 'opencode go usage request aborted', { cause: error });
            throw new UsageError('NETWORK_ERROR', `opencode go usage request failed: ${String(error)}`, { cause: error });
        }
        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            const snippet = detail.length > 0 ? `: ${detail.slice(0, 500)}` : '';
            throw new UsageError('HTTP_ERROR', `opencode go usage endpoint returned HTTP ${response.status}${snippet}`);
        }
        const payload = await readJson(response, maxResponseBytes, deadlineScope.signal);
        const windows = extractUsageWindows(payload);
        if (windows.length === 0) {
            const snippet = JSON.stringify(payload).slice(0, 500);
            throw new UsageError('INVALID_RESPONSE', `opencode go usage endpoint returned no recognizable quota windows: ${snippet}`);
        }
        return {
            plan: planFrom(payload),
            currency: currencyFrom(payload),
            windows,
            fetchedAt: new Date().toISOString(),
        };
    }
    catch (e_1) {
        env_1.error = e_1;
        env_1.hasError = true;
    }
    finally {
        __disposeResources(env_1);
    }
}
//# sourceMappingURL=usage.js.map