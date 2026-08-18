// Host quota route contract: the same key discovery + bounded fetch as the
// tool, exposed over the webserver exact route for the web button. The route
// handler is exercised directly with a captured registration and fake
// req/res, so no HTTP server is needed.
import { afterEach, describe, expect, it } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import { SettingsProvider, settingsNamespace } from '@deepseek-ai/dsh-settings'
import type { SettingsNamespace } from '@deepseek-ai/dsh-settings'
import z from '@deepseek-ai/schemastery'
import * as tool from '../src/index.ts'

const CONFIG = {
  apiKeyEnv: 'OPENCODE_API_KEY',
  usageEndpoint: 'https://opencode.ai/zen/go/v1/usage',
  autoDetectApiKey: true,
  timeoutMs: 1000,
  maxResponseBytes: 262144,
}

/** The llm-pi-ai namespace schema, narrowed to the fields the route reads. */
const LLM_PI_AI_SCHEMA = z.object({
  providers: z.dict(z.object({ apiKeyEnv: z.string(), baseURL: z.string() })).default({}),
})

/** In-memory settings provider for the route's provider-pinning tests. */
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

/** Structural route handler shape, mirroring WebRoute without the http types. */
type RouteHandler = (
  req: { method?: string; url?: string },
  res: { writeHead: (status: number, headers?: Record<string, string>) => void; end: (body?: string) => void },
) => void | Promise<void>

interface CapturedRoute {
  kind: string
  path: string
  handler: RouteHandler
}

interface FakeResponse {
  status: number
  headers: Record<string, string>
  body: string
}

/** Fake ServerResponse structural type. */
interface FakeRes {
  writeHead: (status: number, headers?: Record<string, string>) => void
  end: (body?: string) => void
}

function fakeResponse(): { captured: FakeResponse; res: FakeRes } {
  const captured: FakeResponse = { status: 0, headers: {}, body: '' }
  const res: FakeRes = {
    writeHead(status: number, headers?: Record<string, string>) {
      captured.status = status
      captured.headers = { ...(headers ?? {}) }
    },
    end(body?: string) {
      captured.body = body ?? ''
    },
  }
  return { captured, res }
}

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } })
}

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  delete process.env.OPENCODE_API_KEY
  delete process.env.OPENCODE_GO_API_KEY
  delete process.env.OPENCODE2_API_KEY
})

/** The two-account settings document used by provider-pinning tests. */
const TWO_ACCOUNT_SETTINGS = {
  'llm-pi-ai': {
    providers: {
      opencode1: { apiKeyEnv: 'OPENCODE_GO_API_KEY', baseURL: 'https://opencode.ai/zen/go/v1' },
      opencode2: { apiKeyEnv: 'OPENCODE2_API_KEY', baseURL: 'https://opencode.ai/zen/go/v1' },
    },
  },
}

/** Boot the plugin with a captured webserver route registration. */
async function boot(
  over: Partial<typeof CONFIG> = {},
  settings?: Record<string, unknown>,
): Promise<{ ctx: Context; route: CapturedRoute; disposed: { value: boolean } }> {
  const ctx = new Context()
  const disposed = { value: false }
  let route: CapturedRoute | undefined
  ctx.provide('webServer', {
    register: (candidate: CapturedRoute) => {
      route = candidate
      return () => { disposed.value = true }
    },
  } as never)
  if (settings !== undefined) {
    await ctx.plugin(MemorySettings, settings)
    ctx.get('settings')!.register(settingsNamespace('llm-pi-ai'), LLM_PI_AI_SCHEMA)
  }
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(tool, { ...CONFIG, ...over })
  if (route === undefined) throw new Error('route was not registered')
  return { ctx, route, disposed }
}

describe('opencode-go-usage quota route', () => {
  it('returns the canonical snapshot for a GET request', async () => {
    const { ctx, route } = await boot()
    process.env.OPENCODE_API_KEY = 'sk-route'
    globalThis.fetch = (_url: string | URL | Request, init?: RequestInit) => {
      expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe('Bearer sk-route')
      return Promise.resolve(jsonResponse({
        usage: {
          rolling: { status: 'ok', percent: 0, resetsAt: '2026-08-16T10:50:02.720Z' },
          monthly: { status: 'ok', percent: 61, resetsAt: '2026-09-08T15:11:57.720Z' },
        },
      }))
    }
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage' }, res)
    expect(captured.status).toBe(200)
    expect(captured.headers['content-type']).toBe('application/json')
    const body = JSON.parse(captured.body) as { ok: true; data: tool.OpenCodeGoUsage }
    expect(body.ok).toBe(true)
    expect(body.data.windows).toHaveLength(2)
    expect(body.data.windows[1]).toMatchObject({ window: 'monthly', percentUsed: 61, unit: '%' })
    await ctx.fiber.dispose()
  })

  it('answers a missing key with 400 and a classified error body', async () => {
    const { ctx, route } = await boot()
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage' }, res)
    expect(captured.status).toBe(400)
    const body = JSON.parse(captured.body) as { ok: false; error: { code: string } }
    expect(body.ok).toBe(false)
    expect(body.error.code).toBe('NO_API_KEY')
    await ctx.fiber.dispose()
  })

  it('answers an upstream failure with 502 and the classified code', async () => {
    const { ctx, route } = await boot()
    process.env.OPENCODE_API_KEY = 'sk-route'
    globalThis.fetch = () => Promise.resolve(jsonResponse({ error: 'up' }, 401))
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage' }, res)
    expect(captured.status).toBe(502)
    const body = JSON.parse(captured.body) as { ok: false; error: { code: string } }
    expect(body.error.code).toBe('HTTP_ERROR')
    await ctx.fiber.dispose()
  })

  it('answers a timeout with 504 and the classified code', async () => {
    const { ctx, route } = await boot({ timeoutMs: 20 })
    process.env.OPENCODE_API_KEY = 'sk-route'
    globalThis.fetch = (_url: string | URL | Request, init?: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(new Error('fetch aborted by the deadline'))
      })
    })
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage' }, res)
    expect(captured.status).toBe(504)
    const body = JSON.parse(captured.body) as { ok: false; error: { code: string } }
    expect(body.error.code).toBe('TIMEOUT')
    await ctx.fiber.dispose()
  })

  it('rejects a non-GET method with 405', async () => {
    const { ctx, route } = await boot()
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'POST', url: '/opencode-go-usage' }, res)
    expect(captured.status).toBe(405)
    await ctx.fiber.dispose()
  })

  it('handles a request without a url through the path fallback', async () => {
    const { ctx, route } = await boot()
    process.env.OPENCODE_API_KEY = 'sk-route'
    globalThis.fetch = () => Promise.resolve(jsonResponse({ usage: { monthly: { status: 'ok', percent: 10, resetsAt: 'x' } } }))
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET' }, res)
    expect(captured.status).toBe(200)
    await ctx.fiber.dispose()
  })

  it('disposes the route with the plugin fiber', async () => {
    const { ctx, disposed } = await boot()
    expect(disposed.value).toBe(false)
    await ctx.fiber.dispose()
    expect(disposed.value).toBe(true)
  })

  it('pins the queried account to the requested OpenCode provider', async () => {
    const { ctx, route } = await boot({}, TWO_ACCOUNT_SETTINGS)
    process.env.OPENCODE_GO_API_KEY = 'sk-account-1'
    process.env.OPENCODE2_API_KEY = 'sk-account-2'
    globalThis.fetch = (_url: string | URL | Request, init?: RequestInit) => {
      expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe('Bearer sk-account-2')
      return Promise.resolve(jsonResponse({ usage: { monthly: { status: 'ok', percent: 10, resetsAt: 'x' } } }))
    }
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage?provider=opencode2' }, res)
    expect(captured.status).toBe(200)
    await ctx.fiber.dispose()
  })

  it('uses the first OpenCode account when no provider is pinned', async () => {
    const { ctx, route } = await boot({}, TWO_ACCOUNT_SETTINGS)
    process.env.OPENCODE_GO_API_KEY = 'sk-account-1'
    process.env.OPENCODE2_API_KEY = 'sk-account-2'
    globalThis.fetch = (_url: string | URL | Request, init?: RequestInit) => {
      expect((init?.headers as Record<string, string> | undefined)?.authorization).toBe('Bearer sk-account-1')
      return Promise.resolve(jsonResponse({ usage: { monthly: { status: 'ok', percent: 10, resetsAt: 'x' } } }))
    }
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage' }, res)
    expect(captured.status).toBe(200)
    await ctx.fiber.dispose()
  })

  it('answers an unknown provider pin with 400 naming the route', async () => {
    const { ctx, route } = await boot({}, TWO_ACCOUNT_SETTINGS)
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage?provider=deepseek' }, res)
    expect(captured.status).toBe(400)
    const body = JSON.parse(captured.body) as { ok: false; error: { message: string } }
    expect(body.error.message).toContain('"deepseek"')
    await ctx.fiber.dispose()
  })

  it('answers a pinned route whose key is unset with 400 naming the bound reference', async () => {
    const { ctx, route } = await boot({}, TWO_ACCOUNT_SETTINGS)
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage?provider=opencode2' }, res)
    expect(captured.status).toBe(400)
    const body = JSON.parse(captured.body) as { ok: false; error: { message: string } }
    expect(body.error.message).toContain('OPENCODE2_API_KEY')
    await ctx.fiber.dispose()
  })

  it('answers a provider pin without a settings seam with 400 naming the route', async () => {
    const { ctx, route } = await boot()
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage?provider=opencode1' }, res)
    expect(captured.status).toBe(400)
    const body = JSON.parse(captured.body) as { ok: false; error: { message: string } }
    expect(body.error.message).toContain('"opencode1"')
    await ctx.fiber.dispose()
  })

  it('answers a pinned route with an empty reference with 400 naming the route', async () => {
    const { ctx, route } = await boot({}, {
      'llm-pi-ai': { providers: { opencode1: { apiKeyEnv: '', baseURL: 'https://opencode.ai/zen/go/v1' } } },
    })
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage?provider=opencode1' }, res)
    expect(captured.status).toBe(400)
    const body = JSON.parse(captured.body) as { ok: false; error: { message: string } }
    expect(body.error.message).toContain('"opencode1"')
    await ctx.fiber.dispose()
  })

  it('answers a pinned route with a malformed reference with 400 naming the route', async () => {
    const { ctx, route } = await boot({}, {
      'llm-pi-ai': { providers: { opencode1: { apiKeyEnv: 'not a ref', baseURL: 'https://opencode.ai/zen/go/v1' } } },
    })
    const { captured, res } = fakeResponse()
    await route.handler({ method: 'GET', url: '/opencode-go-usage?provider=opencode1' }, res)
    expect(captured.status).toBe(400)
    const body = JSON.parse(captured.body) as { ok: false; error: { message: string } }
    expect(body.error.message).toContain('"opencode1"')
    await ctx.fiber.dispose()
  })
})
