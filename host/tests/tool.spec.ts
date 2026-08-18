// Drives the REAL plugin body: mounts dsh-opencode-go-usage on a real
// ToolRuntime, invokes the registered opencode_go_usage tool through
// ctx.tools.execute with a stubbed fetch, and pins the presentation helpers.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import { CallId } from '@deepseek-ai/dsh-llm'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import { CredentialProvider, credentialRef } from '@deepseek-ai/dsh-credentials'
import type { CredentialInfo, CredentialRef, ResolvedCredential } from '@deepseek-ai/dsh-credentials'
import { SettingsProvider, settingsNamespace } from '@deepseek-ai/dsh-settings'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import z from '@deepseek-ai/schemastery'
import * as tool from '../src/index.ts'
import type { OpenCodeGoUsage } from '../src/usage.ts'

const DEFAULT_CONFIG = {
  apiKeyEnv: 'OPENCODE_API_KEY',
  usageEndpoint: 'https://opencode.ai/zen/go/v1/usage',
  autoDetectApiKey: true,
  timeoutMs: 1000,
  maxResponseBytes: 262144,
}

/** The llm-pi-ai namespace schema, narrowed to the fields this tool reads. */
const LLM_PI_AI_SCHEMA = z.object({
  providers: z.dict(z.object({ apiKeyEnv: z.string(), baseURL: z.string() })).default({}),
})

const SAMPLE_USAGE: OpenCodeGoUsage = {
  plan: 'Go',
  currency: 'USD',
  windows: [
    { window: 'monthly', used: 12.34, limit: 50, remaining: 37.66, percentUsed: 24.7, resetsAt: '2026-09-01T00:00:00Z' },
    { window: 'weekly', used: 1.5, limit: 10, remaining: 8.5, percentUsed: 15 },
  ],
  fetchedAt: '2026-08-24T10:00:00.000Z',
}

/** In-memory credential provider for the seam path. */
class MemoryCredentials extends CredentialProvider {
  private readonly values = new Map<string, string>()

  resolve(ref: CredentialRef): Promise<ResolvedCredential | undefined> {
    const value = this.values.get(ref)
    return Promise.resolve(value === undefined ? undefined : { value, source: 'file' })
  }

  describe(ref: CredentialRef): Promise<CredentialInfo> {
    const configured = this.values.has(ref)
    return Promise.resolve({ configured, ...configured ? { source: 'file' } : {}, writable: true })
  }

  set(ref: CredentialRef, value: string): Promise<void> {
    this.values.set(ref, value)
    this.ctx.emit('credentials/updated', ref)
    return Promise.resolve()
  }

  unset(ref: CredentialRef): Promise<void> {
    this.values.delete(ref)
    this.ctx.emit('credentials/updated', ref)
    return Promise.resolve()
  }
}

/** In-memory settings provider: publishes the given raw document on mount. */
class MemorySettings extends SettingsProvider {
  constructor(ctx: Context, private readonly doc: Record<string, unknown>) {
    super(ctx)
  }

  get writable(): boolean {
    return true
  }

  protected load(): Promise<Record<string, unknown>> {
    return Promise.resolve(structuredClone(this.doc))
  }

  protected persist(_ns: SettingsNamespace, _section: Record<string, unknown>): Promise<void> {
    return Promise.resolve()
  }
}

/** Mount the settings seam and register the llm-pi-ai namespace with the given provider dict. */
async function mountModelsBinding(ctx: Context, providers: Record<string, Record<string, unknown>>): Promise<void> {
  await ctx.plugin(MemorySettings, {
    'llm-pi-ai': { providers },
  })
  ctx.get('settings')!.register(settingsNamespace('llm-pi-ai'), LLM_PI_AI_SCHEMA)
}

let savedEnv: string | undefined
let calls: { url: string; init: RequestInit }[] = []

beforeEach(() => {
  savedEnv = process.env.OPENCODE_API_KEY
})

function stubFetch(status: number, payload: unknown): void {
  calls = []
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    calls.push({ url, init: init ?? {} })
    return Promise.resolve(new Response(JSON.stringify(payload), {
      status,
      headers: { 'content-type': 'application/json' },
    }))
  }
}

async function setup(over: Partial<typeof DEFAULT_CONFIG> = {}): Promise<Context> {
  const ctx = new Context()
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(tool, { ...DEFAULT_CONFIG, ...over })
  return ctx
}

function callTool(ctx: Context): Promise<{ isError: boolean; content: { type: string; text?: string }[] }> {
  return ctx.tools.execute({
    signal: new AbortController().signal,
    callId: CallId('quota-call'),
    name: 'opencode_go_usage',
    arguments: {},
  })
}

function text(result: { content: { type: string; text?: string }[] }): string {
  return result.content.filter(block => block.type === 'text').map(block => block.text).join('')
}

afterEach(() => {
  globalThis.fetch = undefined as unknown as typeof fetch
  if (savedEnv === undefined) delete process.env.OPENCODE_API_KEY
  else process.env.OPENCODE_API_KEY = savedEnv
  savedEnv = undefined
})

describe('dsh-opencode-go-usage tool', () => {
  it('registers an opencode_go_usage tool with an empty parameter schema', async () => {
    const ctx = await setup()
    const schema = ctx.tools.schemas().find(s => s.name === 'opencode_go_usage')
    expect(schema).toBeDefined()
    expect(schema!.description).toContain('how much of the plan is left')
    expect(schema!.parameters).toEqual({ type: 'object', properties: {} })
    await ctx.fiber.dispose()
  })

  it('executes end to end with the key from the credentials seam', async () => {
    const ctx = await setup()
    await ctx.plugin(MemoryCredentials)
    await ctx.get('credentials')!.set(credentialRef('OPENCODE_API_KEY'), 'sk-seam')
    stubFetch(200, { plan: 'Go', currency: 'USD', usage: [{ window: 'monthly', used: 12.34, limit: 50 }] })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect(calls).toHaveLength(1)
    expect(calls[0]!.url).toBe(DEFAULT_CONFIG.usageEndpoint)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-seam')
    expect(text(result)).toContain('plan Go')
    expect(text(result)).toContain('12.34 USD used of 50 USD (24.7%), 37.66 USD remaining')
    await ctx.fiber.dispose()
  })

  it('falls back to process.env when the credentials seam is absent', async () => {
    process.env.OPENCODE_API_KEY = 'sk-env'
    const ctx = await setup()
    stubFetch(200, { usage: [{ window: 'monthly', used: 5, limit: 20 }] })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect(calls).toHaveLength(1)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-env')
    await ctx.fiber.dispose()
  })

  it('falls back to process.env when the seam has no value for the reference', async () => {
    const ctx = await setup()
    await ctx.plugin(MemoryCredentials)
    process.env.OPENCODE_API_KEY = 'sk-fallback'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect(calls).toHaveLength(1)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-fallback')
    await ctx.fiber.dispose()
  })

  it('fails loud with NO_API_KEY when no source supplies the reference', async () => {
    const ctx = await setup()
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    expect(calls).toEqual([])
    await ctx.fiber.dispose()
  })

  it('auto-discovers the credential bound for the opencode-go provider on the Models page', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, { 'opencode-go': { apiKeyEnv: 'BOUND_GO_KEY' } })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect(calls).toHaveLength(1)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-bound')
    await ctx.fiber.dispose()
  })

  it('auto-discovers a hand-named route whose endpoint says OpenCode Go', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, {
      'opencode1': { apiKeyEnv: 'BOUND_GO_KEY', baseURL: 'https://opencode.ai/zen/go/v1' },
    })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-bound')
    await ctx.fiber.dispose()
  })

  it('tries bound routes in settings order and uses the first resolvable one', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, {
      'opencode1': { apiKeyEnv: 'UNSET_GO_KEY' },
      'opencode2': { apiKeyEnv: 'BOUND_GO_KEY' },
    })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-bound')
    await ctx.fiber.dispose()
  })

  it('auto-discovers a route whose name is opaque but whose endpoint says OpenCode', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, {
      'my-gateway': { apiKeyEnv: 'BOUND_GO_KEY', baseURL: 'https://opencode.ai/zen/go/v1' },
    })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-bound')
    await ctx.fiber.dispose()
  })

  it('ignores a route whose name and absent endpoint say nothing about OpenCode', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, { 'my-gateway': { apiKeyEnv: 'BOUND_GO_KEY' } })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    await ctx.fiber.dispose()
  })

  it('ignores provider routes that are not OpenCode', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, {
      'deepseek': { apiKeyEnv: 'BOUND_GO_KEY', baseURL: 'https://api.deepseek.example/v1' },
    })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    await ctx.fiber.dispose()
  })

  it('resolves the bound reference through the credentials seam when env is absent', async () => {
    const ctx = await setup()
    await ctx.plugin(MemoryCredentials)
    await ctx.get('credentials')!.set(credentialRef('BOUND_GO_KEY'), 'sk-seam-bound')
    await mountModelsBinding(ctx, { 'opencode-go': { apiKeyEnv: 'BOUND_GO_KEY' } })
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-seam-bound')
    await ctx.fiber.dispose()
  })

  it('prefers the configured apiKeyEnv over the Models-page binding', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, { 'opencode-go': { apiKeyEnv: 'BOUND_GO_KEY' } })
    process.env.BOUND_GO_KEY = 'sk-bound'
    process.env.OPENCODE_API_KEY = 'sk-direct'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(false)
    expect((calls[0]!.init.headers as Record<string, string>).authorization).toBe('Bearer sk-direct')
    await ctx.fiber.dispose()
  })

  it('skips auto-discovery when disabled', async () => {
    const ctx = await setup({ autoDetectApiKey: false })
    await mountModelsBinding(ctx, { 'opencode-go': { apiKeyEnv: 'BOUND_GO_KEY' } })
    process.env.BOUND_GO_KEY = 'sk-bound'
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    await ctx.fiber.dispose()
  })

  it('tolerates a settings seam without the llm-pi-ai namespace', async () => {
    const ctx = await setup()
    await ctx.plugin(MemorySettings, {})
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    await ctx.fiber.dispose()
  })

  it('falls through when the bound profiles name no key', async () => {
    for (const profile of [{}, { apiKeyEnv: '' }]) {
      const ctx = await setup()
      await mountModelsBinding(ctx, { 'opencode-go': profile })
      stubFetch(200, { used: 1, limit: 2 })
      const result = await callTool(ctx)
      expect(result.isError).toBe(true)
      expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
      await ctx.fiber.dispose()
    }
  })

  it('skips a malformed bound reference instead of failing the call', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, { 'opencode-go': { apiKeyEnv: 'not a valid ref' } })
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    await ctx.fiber.dispose()
  })

  it('fails loud when the bound reference resolves to nothing', async () => {
    const ctx = await setup()
    await mountModelsBinding(ctx, { 'opencode-go': { apiKeyEnv: 'UNSET_GO_KEY' } })
    stubFetch(200, { used: 1, limit: 2 })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('no API key for "OPENCODE_API_KEY"')
    await ctx.fiber.dispose()
  })

  it('surfaces a classified HTTP failure as a tool error', async () => {
    const ctx = await setup()
    await ctx.plugin(MemoryCredentials)
    await ctx.get('credentials')!.set(credentialRef('OPENCODE_API_KEY'), 'sk-seam')
    stubFetch(401, { error: 'invalid key' })
    const result = await callTool(ctx)
    expect(result.isError).toBe(true)
    expect(text(result)).toContain('HTTP 401')
    await ctx.fiber.dispose()
  })

  it('unregisters the tool when the plugin fiber disposes', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    const fiber = ctx.plugin(tool, DEFAULT_CONFIG)
    await fiber
    expect(ctx.tools.schemas().some(s => s.name === 'opencode_go_usage')).toBe(true)
    await fiber.dispose()
    expect(ctx.tools.schemas().some(s => s.name === 'opencode_go_usage')).toBe(false)
    await ctx.fiber.dispose()
  })

  it('rejects a non-positive timeoutMs or maxResponseBytes at mount', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await expect(ctx.plugin(tool, { ...DEFAULT_CONFIG, timeoutMs: 0 })).rejects.toThrow('timeoutMs must be a positive integer')
    await expect(ctx.plugin(tool, { ...DEFAULT_CONFIG, maxResponseBytes: -1 })).rejects.toThrow('maxResponseBytes must be a positive integer')
    await ctx.fiber.dispose()
  })

  it('rejects a non-identifier apiKeyEnv at mount', async () => {
    const ctx = new Context()
    await ctx.plugin(SystemPrompt)
    await ctx.plugin(ToolRuntime)
    await expect(ctx.plugin(tool, { ...DEFAULT_CONFIG, apiKeyEnv: 'not valid' })).rejects.toThrow('credential ref')
    await ctx.fiber.dispose()
  })
})

describe('presentation helpers', () => {
  it('renders the pending call as a fetch-kind generic card', () => {
    expect(tool.presentCallView()).toEqual({ card: 'generic', title: 'Query OpenCode Go quota', kind: 'fetch' })
  })

  it('adapts the registry result to the completed card', () => {
    const view = tool.presentResultAdapter({}, { content: [], meta: SAMPLE_USAGE })
    expect(view.card).toBe('generic')
    expect((view.content?.[0] as { text: string }).text).toContain('plan Go')
  })

  it('renders the completed card from persisted result metadata', () => {
    const view = tool.presentResultView({ content: [], meta: SAMPLE_USAGE })
    expect(view.card).toBe('generic')
    expect(view.title).toBe('OpenCode Go quota')
    expect(view.content?.[0]).toMatchObject({ type: 'text' })
    expect((view.content?.[0] as { text: string }).text).toContain('plan Go')
    expect((view.content?.[0] as { text: string }).text).toContain('(resets 2026-09-01T00:00:00Z)')
  })

  it('falls back to the result text without metadata', () => {
    const view = tool.presentResultView({ content: [{ type: 'text', text: 'boom' }], isError: true })
    expect((view.content?.[0] as { text: string }).text).toBe('boom')
  })

  it('renders a failure placeholder when neither metadata nor text exists', () => {
    const view = tool.presentResultView({ content: [] })
    expect((view.content?.[0] as { text: string }).text).toBe('query failed')
  })

  it('summarizes windows without a currency or reset time', () => {
    const summary = tool.summarize({
      plan: 'Go',
      currency: '',
      windows: [{ window: 'weekly', used: 1.5, limit: 10, remaining: 8.5, percentUsed: 15 }],
      fetchedAt: '2026-08-24T10:00:00.000Z',
    })
    expect(summary).toBe('OpenCode Go quota — plan Go:\n- weekly: 1.5 used of 10 (15%), 8.5 remaining')
  })

  it('renders percent-only windows with status and percent units', () => {
    const line = tool.windowLine(
      { window: 'weekly', used: 100, limit: 100, remaining: 0, percentUsed: 100, status: 'rate-limited', unit: '%' },
      '',
    )
    expect(line).toBe('weekly: 100% used of 100% (100%), 0% remaining (rate-limited)')
  })

  it('omits the status suffix for an ok percent window', () => {
    const line = tool.windowLine(
      { window: 'monthly', used: 61, limit: 100, remaining: 39, percentUsed: 61, status: 'ok', unit: '%' },
      '',
    )
    expect(line).toBe('monthly: 61% used of 100% (61%), 39% remaining')
  })
})
