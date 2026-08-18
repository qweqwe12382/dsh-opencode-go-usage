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

import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import type { CredentialRef } from '@deepseek-ai/dsh-credentials'
import { settingsNamespace } from '@deepseek-ai/dsh-settings'
import { defineTool } from '@deepseek-ai/dsh-tools'
import type { GenericCallView, GenericResultView } from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-host-webserver'
import {
  DEFAULT_MAX_RESPONSE_BYTES,
  DEFAULT_TIMEOUT_MS,
  DEFAULT_USAGE_ENDPOINT,
  fetchOpenCodeGoUsage,
  UsageError,
  type OpenCodeGoUsage,
  type UsageWindow,
} from './usage.ts'

export type { OpenCodeGoUsage, UsageWindow } from './usage.ts'

/** The HTTP route the web button queries for a quota snapshot. */
export const QUOTA_ROUTE_PATH = '/opencode-go-usage'

/** Cordis plugin name used by loader diagnostics. */
export const name = 'opencode-go-usage'

/** Services required before the quota tool can register. */
export const inject = ['tools']

/** The pi-ai settings namespace whose opencode-go profiles record Models-page bindings. */
const LLM_PI_AI_NS = settingsNamespace('llm-pi-ai')

/** One pi-ai provider profile, narrowed to the fields this tool reads. */
interface PiAiProfileView {
  apiKeyEnv?: string
  baseURL?: string
}

/** Whether a pi-ai route looks like an OpenCode route: its key or endpoint says so. */
function isOpenCodeRoute(route: string, profile: PiAiProfileView | undefined): boolean {
  return route.toLowerCase().includes('opencode')
    || (profile?.baseURL ?? '').toLowerCase().includes('opencode')
}

/** Plugin config: where the key comes from and how the query is bounded. */
export interface Config {
  /** Environment-variable reference for the OpenCode API key. Defaults to `OPENCODE_API_KEY`. */
  apiKeyEnv?: string
  /** Usage endpoint URL. Defaults to OpenCode's official quota API. */
  usageEndpoint?: string
  /**
   * Reuse the credential the Models page bound for the `opencode-go` provider
   * (its `apiKeyEnv` in the `llm-pi-ai` settings namespace) when the configured
   * reference does not resolve. Defaults to true.
   */
  autoDetectApiKey?: boolean
  /** Cooperative timeout budget in milliseconds. Defaults to 15000. */
  timeoutMs?: number
  /** Cap on the response body in bytes. Defaults to 262144. */
  maxResponseBytes?: number
}

export const Config: z<Config> = z.object({
  apiKeyEnv: z.string().default('OPENCODE_API_KEY'),
  usageEndpoint: z.string().default(DEFAULT_USAGE_ENDPOINT),
  autoDetectApiKey: z.boolean().default(true),
  timeoutMs: z.number().default(DEFAULT_TIMEOUT_MS),
  maxResponseBytes: z.number().default(DEFAULT_MAX_RESPONSE_BYTES),
})

/** Complete config after schemastery applies every field default. */
type ResolvedConfig = Required<Config>

function assertPositiveInteger(name: string, value: number): void {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`opencode-go-usage: ${name} must be a positive integer`)
  }
}

/** The canonical output schema's window entry. */
const windowSchema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    window: { type: 'string', required: true },
    used: { type: 'number', required: true },
    limit: { type: 'number', required: true },
    remaining: { type: 'number', required: true },
    percentUsed: { type: 'number', required: true },
    resetsAt: { type: 'string' },
    status: { type: 'string' },
    unit: { type: 'string' },
  },
} as const

/** One human line for a quota window, in the endpoint's currency. */
export function windowLine(window: UsageWindow, currency: string): string {
  const unit = window.unit === '%' ? '%' : currency.length > 0 ? ` ${currency}` : ''
  const status = window.status !== undefined && window.status !== 'ok' ? ` (${window.status})` : ''
  const resets = window.resetsAt !== undefined ? ` (resets ${window.resetsAt})` : ''
  return `${window.window}: ${window.used}${unit} used of ${window.limit}${unit} (${window.percentUsed}%), ${window.remaining}${unit} remaining${status}${resets}`
}

/** The model-facing summary of one quota snapshot. */
export function summarize(value: OpenCodeGoUsage): string {
  const lines = value.windows.map(window => `- ${windowLine(window, value.currency)}`)
  return `OpenCode Go quota — plan ${value.plan}:\n${lines.join('\n')}`
}

/** The pending tool-call card: one titled row, no salient input to show. */
export function presentCallView(): GenericCallView {
  return { card: 'generic', title: 'Query OpenCode Go quota', kind: 'fetch' }
}

/** The completed tool-call card, rebuilt from persisted result metadata. */
export function presentResultView(result: {
  content: { type: string; text?: string }[]
  isError?: boolean
  meta?: unknown
}): GenericResultView {
  const meta = result.meta as OpenCodeGoUsage | undefined
  const text = meta !== undefined
    ? summarize(meta)
    : result.content.find(block => block.type === 'text')?.text ?? 'query failed'
  return { card: 'generic', title: 'OpenCode Go quota', content: [{ type: 'text', text }] }
}

/**
 * Registry adapter for `ToolDefinition.presentResult`: the registry hands
 * `(args, result)`, the presenter needs only the result.
 * @param _args - the (empty) call arguments, unused by the presenter.
 * @param result - the completed outcome handed to the presenter.
 * @returns the completed quota card.
 */
export function presentResultAdapter(
  _args: unknown,
  result: Parameters<typeof presentResultView>[0],
): GenericResultView {
  return presentResultView(result)
}

/** Resolve one credential reference: credentials seam first, process env as fallback. */
async function resolveRef(ctx: Context, ref: CredentialRef): Promise<string | undefined> {
  const credentials = ctx.get('credentials')
  if (credentials !== undefined) {
    const resolved = await credentials.resolve(ref)
    if (resolved !== undefined) return resolved.value
  }
  const fallback = process.env[ref]
  return typeof fallback === 'string' && fallback.length > 0 ? fallback : undefined
}

/**
 * The credential references the Models page bound for OpenCode routes, in
 * settings order. A route matches when its key or baseURL names OpenCode; a
 * malformed reference in a sibling profile is skipped, not thrown: the failing
 * credential is this tool's own, and discovery must not turn another plugin's
 * misconfiguration into this tool's error.
 */
function boundProviderRefs(ctx: Context): CredentialRef[] {
  const settings = ctx.get('settings')
  if (settings === undefined) return []
  const namespace = settings.get(LLM_PI_AI_NS) as { providers?: Record<string, PiAiProfileView> } | undefined
  const refs: CredentialRef[] = []
  for (const [route, profile] of Object.entries(namespace?.providers ?? {})) {
    if (!isOpenCodeRoute(route, profile)) continue
    const ref = profile.apiKeyEnv
    if (ref === undefined || ref.length === 0) continue
    try {
      refs.push(credentialRef(ref))
    } catch {
      // Not a shell identifier: a profile value the pi-ai schema admitted but this
      // tool cannot resolve; the NO_API_KEY diagnostic still names the configured ref.
    }
  }
  return refs
}

/**
 * The credential reference the Models page bound for one named OpenCode route,
 * or `undefined` when the route is not bound / not OpenCode / names no usable
 * reference.
 */
function boundProviderRef(ctx: Context, route: string): CredentialRef | undefined {
  const settings = ctx.get('settings')
  if (settings === undefined) return undefined
  const namespace = settings.get(LLM_PI_AI_NS) as { providers?: Record<string, PiAiProfileView> } | undefined
  const profile = namespace?.providers?.[route]
  if (profile === undefined || !isOpenCodeRoute(route, profile)) return undefined
  const ref = profile.apiKeyEnv
  if (ref === undefined || ref.length === 0) return undefined
  try {
    return credentialRef(ref)
  } catch {
    // Not a shell identifier: skip, the NO_API_KEY diagnostic names the route.
    return undefined
  }
}

/**
 * Resolve the API key for one call: the configured reference first, then each
 * credential bound for an OpenCode route on the Models page, in settings order.
 * A named `providerRoute` (the conversation's current OpenCode provider) pins
 * discovery to that route's own credential instead of the first bound one.
 */
async function resolveApiKey(
  ctx: Context,
  ref: CredentialRef,
  autoDetect: boolean,
  providerRoute?: string,
): Promise<string> {
  const direct = await resolveRef(ctx, ref)
  if (direct !== undefined) return direct
  if (providerRoute !== undefined && providerRoute.length > 0) {
    const bound = boundProviderRef(ctx, providerRoute)
    if (bound === undefined) {
      throw new UsageError(
        'NO_API_KEY',
        `opencode go usage: provider "${providerRoute}" is not a bound OpenCode route — set its apiKeyEnv `
        + 'on the Models page',
      )
    }
    const value = await resolveRef(ctx, bound)
    if (value !== undefined) return value
    throw new UsageError(
      'NO_API_KEY',
      `opencode go usage: no API key for "${bound}" — set it in the environment, in $DSH_HOME/.credentials.yaml, `
      + 'or on the Models page',
    )
  }
  if (autoDetect) {
    for (const bound of boundProviderRefs(ctx)) {
      const value = await resolveRef(ctx, bound)
      if (value !== undefined) return value
    }
  }
  throw new UsageError(
    'NO_API_KEY',
    `opencode go usage: no API key for "${ref}" — set it in the environment, in $DSH_HOME/.credentials.yaml, `
    + 'or on the Models page for the opencode-go provider',
  )
}

/**
 * Register the `opencode_go_usage` tool.
 * @param ctx - registrant context carrying the tool registry.
 * @param config - deployment's quota-query policy.
 */
export function apply(ctx: Context, config: Config): void {
  const resolved = config as ResolvedConfig
  assertPositiveInteger('timeoutMs', resolved.timeoutMs)
  assertPositiveInteger('maxResponseBytes', resolved.maxResponseBytes)
  const ref = credentialRef(resolved.apiKeyEnv)
  ctx.tools.register(defineTool({
    name: 'opencode_go_usage',
    description: 'Query the OpenCode Go (opencode.ai Go plan) subscription: every quota window with used, remaining, '
      + 'and percent of the allowance. Takes no arguments; call it to check how much of the plan is left.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          plan: { type: 'string', required: true },
          currency: { type: 'string', required: true },
          windows: {
            type: 'array',
            required: true,
            items: windowSchema,
          },
          fetchedAt: { type: 'string', required: true },
        },
      },
      render: (_args, value) => [{ type: 'text', text: summarize(value) }],
      // The canonical value is itself the replayable card payload: the UI
      // result card reads it back from persisted meta without re-querying.
      presentationMeta: (_args, value) => value,
    },
    async execute(_args, exec) {
      return await fetchOpenCodeGoUsage(
        resolved.usageEndpoint,
        await resolveApiKey(ctx, ref, resolved.autoDetectApiKey),
        exec.signal,
        resolved.timeoutMs,
        resolved.maxResponseBytes,
      )
    },
    presentCall: presentCallView,
    presentResult: presentResultAdapter,
  }))

  // The web button's data source: a same-origin JSON route that reuses the
  // same key discovery and bounded fetch as the tool, without a model turn.
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: QUOTA_ROUTE_PATH,
      handler: async (req, res) => {
        if (req.method !== 'GET') {
          res.writeHead(405)
          res.end()
          return
        }
        try {
          const provider = new URL(req.url ?? '/', 'http://x').searchParams.get('provider') ?? undefined
          const apiKey = await resolveApiKey(webCtx, ref, resolved.autoDetectApiKey, provider)
          const data = await fetchOpenCodeGoUsage(
            resolved.usageEndpoint,
            apiKey,
            new AbortController().signal,
            resolved.timeoutMs,
            resolved.maxResponseBytes,
          )
          res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          res.end(JSON.stringify({ ok: true, data }))
        } catch (error) {
          /* v8 ignore next -- non-UsageError fallback is defensive; every route failure is a UsageError. */
          const code = error instanceof UsageError ? error.code : 'UNKNOWN'
          /* v8 ignore next -- non-Error message fallback is defensive; every route failure is an Error. */
          const message = error instanceof Error ? error.message : String(error)
          const status = code === 'NO_API_KEY' ? 400 : code === 'TIMEOUT' ? 504 : 502
          res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' })
          res.end(JSON.stringify({ ok: false, error: { code, message } }))
        }
      },
    }), 'opencode-go-usage: quota route')
  })
}
