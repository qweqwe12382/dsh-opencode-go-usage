/**
 * OpenCode Go quota retrieval: one bounded HTTP GET against the subscription
 * usage endpoint plus tolerant extraction of the quota windows. The endpoint
 * contract is deployment-configurable because OpenCode's usage surface has
 * shipped under several hosts and JSON shapes; the extractor accepts the
 * documented variants and fails loud with a snippet of what the endpoint
 * actually returned.
 * @module @deepseek-ai/dsh-opencode-go-usage/usage
 */

import { deadline, timeoutOf } from '@deepseek-ai/dsh-timeout'

/** Default usage endpoint: OpenCode's quota API on the same gateway as the Go model routes. */
export const DEFAULT_USAGE_ENDPOINT = 'https://opencode.ai/zen/go/v1/usage'

/** Default cooperative timeout budget for one quota query, in milliseconds. */
export const DEFAULT_TIMEOUT_MS = 15_000

/** Default cap on one quota response body, in bytes. */
export const DEFAULT_MAX_RESPONSE_BYTES = 262_144

/** One quota window's used/limit pair. */
export type UsageWindow = {
  /** Window identity reported by the endpoint (e.g. `monthly`, `weekly`, `rolling`). */
  window: string
  /** Amount consumed inside the window. */
  used: number
  /** Total allowance for the window. */
  limit: number
  /** `limit - used`, clamped at zero. */
  remaining: number
  /** Used share of the allowance as a percentage, rounded to one decimal. */
  percentUsed: number
  /** Window reset time as an ISO timestamp, when the endpoint reports one. */
  resetsAt?: string
  /** Provider-reported window status (e.g. `ok`, `rate-limited`), when present. */
  status?: string
  /** Unit the amounts are expressed in; `%` for percent-only responses. */
  unit?: string
}

/** Canonical result of one quota query. */
export type OpenCodeGoUsage = {
  /** Plan name reported by the endpoint (e.g. `Go`), or `Go` when absent. */
  plan: string
  /** Currency or unit the amounts are expressed in, or an empty string. */
  currency: string
  /** The quota windows, in endpoint order; empty when the endpoint reports none. */
  windows: UsageWindow[]
  /** ISO timestamp of the query. */
  fetchedAt: string
}

/** Failure mode of a quota query, carried so callers can render diagnostics. */
export type UsageErrorCode =
  | 'NO_API_KEY'
  | 'HTTP_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'INVALID_RESPONSE'

/** A quota-query failure with a stable code and a human message. */
export class UsageError extends Error {
  constructor(
    readonly code: UsageErrorCode,
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options)
    this.name = 'UsageError'
  }
}

/** Read one JSON body up to a byte cap. */
async function readJson(response: Response, maxBytes: number, signal: AbortSignal): Promise<unknown> {
  const declared = response.headers.get('content-length')
  if (declared !== null) {
    const length = Number(declared)
    if (Number.isFinite(length) && length > maxBytes) {
      await response.body?.cancel()
      throw new UsageError('INVALID_RESPONSE', `usage response exceeds the maximum of ${maxBytes} bytes`)
    }
  }

  if (response.body === null) throw new UsageError('INVALID_RESPONSE', 'usage response has no body')

  const chunks: Uint8Array[] = []
  let total = 0
  const reader = response.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      const remaining = maxBytes - total
      if (value.byteLength > remaining) {
        await reader.cancel()
        throw new UsageError('INVALID_RESPONSE', `usage response exceeds the maximum of ${maxBytes} bytes`)
      }
      chunks.push(value)
      total += value.byteLength
    }
  } catch (error: unknown) {
    // The mid-read cap throw is already classified; only transport faults land here.
    if (error instanceof UsageError) throw error
    const timeout = timeoutOf(signal)
    if (timeout !== undefined) throw new UsageError('TIMEOUT', 'opencode go usage request timed out', { cause: timeout })
    if (signal.aborted) throw new UsageError('ABORTED', 'opencode go usage request aborted', { cause: error })
    throw new UsageError('NETWORK_ERROR', `opencode go usage request failed: ${String(error)}`, { cause: error })
  } finally {
    await reader.cancel().catch(() => {
      // Best-effort cleanup after a completed or failed read; the collected bytes stand.
    })
  }

  const bytes = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    bytes.set(chunk, offset)
    offset += chunk.byteLength
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown
  } catch (error: unknown) {
    throw new UsageError('INVALID_RESPONSE', `usage response is not valid JSON: ${String(error)}`, { cause: error })
  }
}

/** A number that is finite and non-negative, or `undefined`. */
function amount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}

/** A non-empty trimmed string, or `undefined`. */
function label(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined
}

/** One item that carries a usable used/limit pair or a percent-only window, or `undefined`. */
function windowFrom(item: Record<string, unknown>): UsageWindow | undefined {
  let limit = amount(item.limit)
  let used = amount(item.used)
  if (used === undefined && limit !== undefined) {
    const remaining = amount(item.remaining)
    if (remaining !== undefined) used = Math.max(0, limit - remaining)
  }
  let unit: string | undefined
  if (used === undefined || limit === undefined || limit <= 0) {
    // Percent-only window: the endpoint reports consumption as a percentage.
    const percent = amount(item.percent)
    if (percent === undefined) return undefined
    used = percent
    limit = 100
    unit = '%'
  }
  const window = label(item.window) ?? label(item.period) ?? label(item.name) ?? label(item.category) ?? label(item.duration) ?? 'total'
  const resetsAt = label(item.resetsAt) ?? label(item.resetAt) ?? label(item.renewsAt) ?? label(item.renewAt)
    ?? label(item.expiresAt) ?? label(item.reset)
  const status = label(item.status)
  return {
    window,
    used,
    limit,
    remaining: Math.max(0, limit - used),
    percentUsed: Math.round((used / limit) * 1000) / 10,
    ...(resetsAt !== undefined ? { resetsAt } : {}),
    ...(status !== undefined ? { status } : {}),
    ...(unit !== undefined ? { unit } : {}),
  }
}

/** Every array of quota windows the payload exposes, best match first. */
function windowArrays(payload: unknown): Record<string, unknown>[] {
  if (!Array.isArray(payload)) return []
  return payload.filter((entry): entry is Record<string, unknown> =>
    typeof entry === 'object' && entry !== null
    && ('limit' in entry && ('used' in entry || 'remaining' in entry) || 'percent' in entry))
}

/**
 * Every window in a dict-shaped payload: `{ monthly: {...}, weekly: {...} }`.
 * Each value must itself carry a used/limit pair; the dict key supplies the
 * window name when the value has none.
 */
function windowDict(payload: unknown): UsageWindow[] {
  if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) return []
  const windows: UsageWindow[] = []
  for (const [name, value] of Object.entries(payload as Record<string, unknown>)) {
    if (typeof value !== 'object' || value === null) continue
    const entry = { ...(value as Record<string, unknown>) }
    if (label(entry.window) === undefined && label(entry.name) === undefined) entry.window = name
    const window = windowFrom(entry)
    if (window !== undefined) windows.push(window)
  }
  return windows
}

/** Unwrap one `data`/`result` envelope level when the payload is an object. */
function unwrapEnvelope(payload: unknown): unknown {
  if (typeof payload !== 'object' || payload === null) return payload
  const record = payload as Record<string, unknown>
  for (const key of ['data', 'result']) {
    const nested = record[key]
    if (typeof nested === 'object' && nested !== null) return nested
  }
  return payload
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
export function extractUsageWindows(payload: unknown): UsageWindow[] {
  const envelope = unwrapEnvelope(payload)
  if (typeof envelope === 'object' && envelope !== null && !Array.isArray(envelope)) {
    const record = envelope as Record<string, unknown>
    const direct = windowFrom(record)
    if (direct !== undefined) return [direct]
    for (const key of ['usage', 'quota', 'windows', 'limits', 'allowances']) {
      const arrays = windowArrays(record[key])
      if (arrays.length > 0) return arrays.map(windowFrom).filter((w): w is UsageWindow => w !== undefined)
      const dict = windowDict(record[key])
      if (dict.length > 0) return dict
    }
    const dict = windowDict(record)
    if (dict.length > 0) return dict
  }
  if (Array.isArray(envelope)) {
    const windows = windowArrays(envelope).map(windowFrom).filter((w): w is UsageWindow => w !== undefined)
    if (windows.length > 0) return windows
  }
  return []
}

/** The plan name a usage payload reports, or `Go` when absent. */
function planFrom(payload: unknown): string {
  const envelope = unwrapEnvelope(payload)
  /* v8 ignore next 3 -- a scalar envelope never survives window extraction, so the object branch is the only reachable one. */
  if (typeof envelope === 'object' && envelope !== null) {
    const record = envelope as Record<string, unknown>
    const plan = label(record.plan) ?? label(record.tier) ?? label(record.planName) ?? label(record.subscription)
    if (plan !== undefined) return plan
  }
  return 'Go'
}

/** The currency or unit a usage payload reports, or an empty string. */
function currencyFrom(payload: unknown): string {
  const envelope = unwrapEnvelope(payload)
  /* v8 ignore next 3 -- same reachability argument as planFrom. */
  if (typeof envelope === 'object' && envelope !== null) {
    const record = envelope as Record<string, unknown>
    return label(record.currency) ?? label(record.unit) ?? ''
  }
  /* v8 ignore next -- dead by construction: the object branch's `?? ''` chain always returns a string. */
  return ''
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
export async function fetchOpenCodeGoUsage(
  endpoint: string,
  apiKey: string,
  signal: AbortSignal,
  timeoutMs: number = DEFAULT_TIMEOUT_MS,
  maxResponseBytes: number = DEFAULT_MAX_RESPONSE_BYTES,
): Promise<OpenCodeGoUsage> {
  using deadlineScope = deadline(signal, timeoutMs, 'OPENCODE_GO_USAGE_TIMEOUT')
  let response: Response
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${apiKey}`,
        accept: 'application/json',
        'user-agent': 'dsh-opencode-go-usage',
      },
      signal: deadlineScope.signal,
    })
  } catch (error: unknown) {
    const timeout = timeoutOf(deadlineScope.signal)
    if (timeout !== undefined) throw new UsageError('TIMEOUT', 'opencode go usage request timed out', { cause: timeout })
    if (deadlineScope.signal.aborted) throw new UsageError('ABORTED', 'opencode go usage request aborted', { cause: error })
    throw new UsageError('NETWORK_ERROR', `opencode go usage request failed: ${String(error)}`, { cause: error })
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => '')
    const snippet = detail.length > 0 ? `: ${detail.slice(0, 500)}` : ''
    throw new UsageError('HTTP_ERROR', `opencode go usage endpoint returned HTTP ${response.status}${snippet}`)
  }

  const payload = await readJson(response, maxResponseBytes, deadlineScope.signal)
  const windows = extractUsageWindows(payload)
  if (windows.length === 0) {
    const snippet = JSON.stringify(payload).slice(0, 500)
    throw new UsageError('INVALID_RESPONSE', `opencode go usage endpoint returned no recognizable quota windows: ${snippet}`)
  }
  return {
    plan: planFrom(payload),
    currency: currencyFrom(payload),
    windows,
    fetchedAt: new Date().toISOString(),
  }
}
