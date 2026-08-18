/**
 * OpenCode Go quota retrieval: one bounded HTTP GET against the subscription
 * usage endpoint plus tolerant extraction of the quota windows. The endpoint
 * contract is deployment-configurable because OpenCode's usage surface has
 * shipped under several hosts and JSON shapes; the extractor accepts the
 * documented variants and fails loud with a snippet of what the endpoint
 * actually returned.
 * @module @deepseek-ai/dsh-opencode-go-usage/usage
 */
/** Default usage endpoint: OpenCode's quota API on the same gateway as the Go model routes. */
export declare const DEFAULT_USAGE_ENDPOINT = "https://opencode.ai/zen/go/v1/usage";
/** Default cooperative timeout budget for one quota query, in milliseconds. */
export declare const DEFAULT_TIMEOUT_MS = 15000;
/** Default cap on one quota response body, in bytes. */
export declare const DEFAULT_MAX_RESPONSE_BYTES = 262144;
/** One quota window's used/limit pair. */
export type UsageWindow = {
    /** Window identity reported by the endpoint (e.g. `monthly`, `weekly`, `rolling`). */
    window: string;
    /** Amount consumed inside the window. */
    used: number;
    /** Total allowance for the window. */
    limit: number;
    /** `limit - used`, clamped at zero. */
    remaining: number;
    /** Used share of the allowance as a percentage, rounded to one decimal. */
    percentUsed: number;
    /** Window reset time as an ISO timestamp, when the endpoint reports one. */
    resetsAt?: string;
    /** Provider-reported window status (e.g. `ok`, `rate-limited`), when present. */
    status?: string;
    /** Unit the amounts are expressed in; `%` for percent-only responses. */
    unit?: string;
};
/** Canonical result of one quota query. */
export type OpenCodeGoUsage = {
    /** Plan name reported by the endpoint (e.g. `Go`), or `Go` when absent. */
    plan: string;
    /** Currency or unit the amounts are expressed in, or an empty string. */
    currency: string;
    /** The quota windows, in endpoint order; empty when the endpoint reports none. */
    windows: UsageWindow[];
    /** ISO timestamp of the query. */
    fetchedAt: string;
};
/** Failure mode of a quota query, carried so callers can render diagnostics. */
export type UsageErrorCode = 'NO_API_KEY' | 'HTTP_ERROR' | 'NETWORK_ERROR' | 'TIMEOUT' | 'ABORTED' | 'INVALID_RESPONSE';
/** A quota-query failure with a stable code and a human message. */
export declare class UsageError extends Error {
    readonly code: UsageErrorCode;
    constructor(code: UsageErrorCode, message: string, options?: ErrorOptions);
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
export declare function extractUsageWindows(payload: unknown): UsageWindow[];
/**
 * Query the OpenCode Go usage endpoint once.
 * @param endpoint - the usage endpoint URL.
 * @param apiKey - the OpenCode API key sent as the bearer token.
 * @param signal - caller cancellation, fused with the deadline.
 * @param timeoutMs - cooperative timeout budget in milliseconds.
 * @param maxResponseBytes - cap on the response body.
 * @returns the canonical quota result.
 */
export declare function fetchOpenCodeGoUsage(endpoint: string, apiKey: string, signal: AbortSignal, timeoutMs?: number, maxResponseBytes?: number): Promise<OpenCodeGoUsage>;
//# sourceMappingURL=usage.d.ts.map