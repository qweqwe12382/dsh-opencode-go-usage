/**
 * ui-opencode-go-usage plugin halves: the browser entry's dictionary and
 * header-slot registrations against the real SlotRegistry (with fiber teardown
 * proving removal — HMR safety), the injected fetchQuota callback against the
 * host route wire contract, the inert node entry, and the invariant
 * companion's ownership reservation.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Context } from '@deepseek-ai/cordis'
import InvariantRegistry from '@deepseek-ai/dsh-invariants'
import { SlotRegistry } from '@deepseek-ai/dsh-client-runtime/client'
import { stubSettingsScope } from '@deepseek-ai/dsh-client-test-runtime'
import { apply as applyLocale, inject as localeInject } from '@deepseek-ai/dsh-client-locale/client'
import { apply, inject } from '../src/client/index.ts'
import { apply as applyNode } from '../src/index.ts'
import * as QuotaInvariant from '../src/invariant.ts'
import { en, NS, zh } from '../src/client/locales.ts'
import type { QuotaInjected } from '../src/client/QuotaAction.tsx'

/** Slot ledger reader: entry ids currently registered in the header list. */
function headerEntryIds(ctx: Context): (string | undefined)[] {
  return ctx.slots
    .entries('conversation.session.header.actions')
    .map(entry => entry.options.id)
}

/** Boot the browser half over a real slot tree that declares the header list. */
/** A fake model-directory service for provider-pinning tests. */
function stubModelDirectories(provider: string | undefined, fail = false): { directoryFor: () => { load: () => Promise<unknown> } } {
  return {
    directoryFor: () => ({
      load: () => fail
        ? Promise.reject(new Error('directory load failed'))
        : Promise.resolve({ current: provider === undefined ? undefined : { provider } }),
    }),
  }
}

/** Boot with an optional fake modelDirectories service. */
async function bench(modelDirectories?: unknown): Promise<{ ctx: Context; fiber: ReturnType<Context['plugin']> }> {
  const ctx = new Context()
  await ctx.plugin(SlotRegistry).await()
  ctx.slots.register({
    name: 'root',
    children: {
      'conversation.session.header.actions': { kind: 'list', scope: 'session' },
    },
  } as never, () => null)
  ctx.provide('sessions', {})
  if (modelDirectories !== undefined) ctx.provide('modelDirectories', modelDirectories)
  // The locale plugin binds a settings scope, which reads the connection handle
  // and the forwarded-event port.
  ctx.provide('connection', { api: { settings: {} }, isLoopback: false } as never)
  ctx.provide('remote', { $on: () => () => {} } as never)
  ctx.provide('settingsScope', { bind: () => stubSettingsScope().scope } as never)
  await ctx.plugin({ inject: localeInject, apply: applyLocale }).await()
  const fiber = ctx.plugin({ inject: [...inject], apply })
  await fiber.await()
  return { ctx, fiber }
}

const SAMPLE_DATA = {
  plan: 'Go',
  currency: '',
  windows: [{ window: 'monthly', used: 61, limit: 100, remaining: 39, percentUsed: 61, unit: '%', status: 'ok' }],
  fetchedAt: '2026-08-16T10:00:00.000Z',
}

const originalFetch = globalThis.fetch

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('ui-opencode-go-usage browser half', () => {
  it('declares the services it binds', () => {
    expect(inject).toEqual(['sessions', 'slots', 'locale'])
  })

  it('registers the header action, and fiber teardown removes it (HMR safety)', async () => {
    const { ctx, fiber } = await bench()
    expect(headerEntryIds(ctx)).toContain('opencode-go-usage')
    await fiber.dispose()
    expect(headerEntryIds(ctx)).not.toContain('opencode-go-usage')
  })

  it('registers both dictionaries under its own namespace and releases them with the fiber', async () => {
    const { ctx, fiber } = await bench()
    const translate = ctx.locale.bind(NS)
    expect(translate('action.label')).toBe(zh['action.label'])
    ctx.locale.setLocale('en')
    expect(translate('action.label')).toBe(en['action.label'])

    // Withdrawn dictionaries leave the key unresolved rather than translated.
    await fiber.dispose()
    expect(translate('action.label')).not.toBe(en['action.label'])
  })

  it('keeps the English dictionary key-identical to the Chinese source of truth', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort())
  })

  it('injects a fetchQuota that resolves the host route success body', async () => {
    const { ctx, fiber } = await bench()
    const entry = ctx.slots.entries('conversation.session.header.actions').find(e => e.options.id === 'opencode-go-usage')!
    const injected = (entry.inject as unknown as (sessionId: string) => QuotaInjected)('session')
    globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({ ok: true, data: SAMPLE_DATA }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }))
    await expect(injected.fetchQuota()).resolves.toEqual(SAMPLE_DATA)
    await fiber.dispose()
  })

  it('throws the server message for a classified route error', async () => {
    const { ctx, fiber } = await bench()
    const entry = ctx.slots.entries('conversation.session.header.actions').find(e => e.options.id === 'opencode-go-usage')!
    const injected = (entry.inject as unknown as (sessionId: string) => QuotaInjected)('session')
    globalThis.fetch = () => Promise.resolve(new Response(JSON.stringify({
      ok: false,
      error: { code: 'NO_API_KEY', message: 'no key' },
    }), { status: 400, headers: { 'content-type': 'application/json' } }))
    await expect(injected.fetchQuota()).rejects.toThrow('no key')
    await fiber.dispose()
  })

  it('throws HTTP status when the route body is not JSON', async () => {
    const { ctx, fiber } = await bench()
    const entry = ctx.slots.entries('conversation.session.header.actions').find(e => e.options.id === 'opencode-go-usage')!
    const injected = (entry.inject as unknown as (sessionId: string) => QuotaInjected)('session')
    globalThis.fetch = () => Promise.resolve(new Response('oops', { status: 502 }))
    await expect(injected.fetchQuota()).rejects.toThrow('HTTP 502')
    await fiber.dispose()
  })

  it('pins the route to the conversation current OpenCode provider', async () => {
    const { ctx, fiber } = await bench(stubModelDirectories('opencode2'))
    const entry = ctx.slots.entries('conversation.session.header.actions').find(e => e.options.id === 'opencode-go-usage')!
    const injected = (entry.inject as unknown as (sessionId: string) => QuotaInjected)('session')
    let requestedUrl = ''
    globalThis.fetch = (input: string | URL | Request) => {
      requestedUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      return Promise.resolve(new Response(JSON.stringify({ ok: true, data: SAMPLE_DATA }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
    }
    await injected.fetchQuota()
    expect(requestedUrl).toBe('/opencode-go-usage?provider=opencode2')
    await fiber.dispose()
  })

  it('omits the provider when the conversation uses a non-OpenCode provider', async () => {
    const { ctx, fiber } = await bench(stubModelDirectories('deepseek'))
    const entry = ctx.slots.entries('conversation.session.header.actions').find(e => e.options.id === 'opencode-go-usage')!
    const injected = (entry.inject as unknown as (sessionId: string) => QuotaInjected)('session')
    let requestedUrl = ''
    globalThis.fetch = (input: string | URL | Request) => {
      requestedUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      return Promise.resolve(new Response(JSON.stringify({ ok: true, data: SAMPLE_DATA }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
    }
    await injected.fetchQuota()
    expect(requestedUrl).toBe('/opencode-go-usage')
    await fiber.dispose()
  })

  it('falls back to auto-detection when the directory load fails', async () => {
    const { ctx, fiber } = await bench(stubModelDirectories(undefined, true))
    const entry = ctx.slots.entries('conversation.session.header.actions').find(e => e.options.id === 'opencode-go-usage')!
    const injected = (entry.inject as unknown as (sessionId: string) => QuotaInjected)('session')
    let requestedUrl = ''
    globalThis.fetch = (input: string | URL | Request) => {
      requestedUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
      return Promise.resolve(new Response(JSON.stringify({ ok: true, data: SAMPLE_DATA }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }))
    }
    await injected.fetchQuota()
    expect(requestedUrl).toBe('/opencode-go-usage')
    await fiber.dispose()
  })
})

describe('ui-opencode-go-usage node half', () => {
  it('contributes no host behavior', () => {
    // The node half exists only so the plugin appears in the Loader tree.
    expect(applyNode).not.toThrow()
  })
})

describe('ui-opencode-go-usage invariant companion', () => {
  it('reserves package ownership under its declared companion name', async () => {
    const ctx = new Context()
    await ctx.plugin(InvariantRegistry, { enabled: true })
    const fiber = ctx.plugin(QuotaInvariant)
    await fiber.await()
    expect(QuotaInvariant.name).toBe('client-ui-opencode-go-usage-invariant')
    expect(QuotaInvariant.inject).toEqual(['invariants'])
    expect(() => { (ctx.emit as (event: string) => void)('slots/changed') }).not.toThrow()
    await fiber.dispose()
  })
})
