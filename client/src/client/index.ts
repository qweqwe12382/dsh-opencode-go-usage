/**
 * OpenCode Go quota button plugin, browser half: contributes one session-header
 * action whose button queries the host quota route on click and renders the
 * result in a popover — no model turn, no conversation message. When the
 * conversation's current model provider is an OpenCode route, that route's
 * account is queried; otherwise the host falls back to its own key discovery.
 */
import type { ClientContext, SessionId } from '@deepseek-ai/dsh-client-runtime/client'
import type { OpenCodeGoUsage } from '@qweqwe12382/dsh-opencode-go-usage'
import { QuotaAction, type QuotaInjected } from './QuotaAction.tsx'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import { en, NS, zh, type QuotaKey } from './locales.ts'

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface LocaleNamespaceMap {
    /** OpenCode Go quota button copy. */
    'opencodeGoUsage': QuotaKey
  }
}

export type { QuotaActionProps } from './QuotaAction.tsx'

/** Required services for locale registration and header-slot contribution. */
export const inject = ['sessions', 'slots', 'locale']

/** Wire contract of the host quota route. */
type QuotaRouteResponse =
  | { ok: true; data: OpenCodeGoUsage }
  | { ok: false; error: { code: string; message: string } }

/** Structural view of the model-selection service this plugin reads optionally. */
interface ModelDirectoryLike {
  directoryFor(sessionId: SessionId): {
    load(): Promise<{ current?: { provider?: string } }>
  }
}

/**
 * The conversation's current provider when it is an OpenCode route, or
 * `undefined` when the model-selection service is absent, the load fails, or
 * the provider is not OpenCode.
 */
async function currentOpenCodeProvider(ctx: ClientContext, sessionId: SessionId): Promise<string | undefined> {
  const modelDirectories = ctx.get('modelDirectories') as ModelDirectoryLike | undefined
  if (modelDirectories === undefined) return undefined
  try {
    const state = await modelDirectories.directoryFor(sessionId).load()
    const provider = state.current?.provider
    return provider !== undefined && provider.toLowerCase().includes('opencode') ? provider : undefined
  } catch {
    // The directory is advisory and load failures are transient; fall back to host auto-detection.
    return undefined
  }
}

/**
 * Client plugin body: register the dictionaries and the header action.
 * @param ctx - client root context.
 */
export function apply(ctx: ClientContext): void {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-opencode-go-usage: dictionaries')
  const quotaActions = (sessionId: SessionId): QuotaInjected => ({
    fetchQuota: async () => {
      const provider = await currentOpenCodeProvider(ctx, sessionId)
      const url = provider === undefined
        ? '/opencode-go-usage'
        : `/opencode-go-usage?provider=${encodeURIComponent(provider)}`
      const response = await globalThis.fetch(url, { headers: { accept: 'application/json' } })
      const body = await response.json().catch(() => null) as QuotaRouteResponse | null
      if (body === null || !body.ok || !response.ok) {
        const message = body !== null && !body.ok ? body.error.message : `HTTP ${response.status}`
        throw new Error(message)
      }
      return body.data
    },
  })
  ctx.slots.inject(
    'conversation.session.header.actions',
    () => ctx.slots.register({
      name: 'conversation.session.header.actions',
      id: 'opencode-go-usage',
      // After the subagent catalog and job list: quota is a session utility.
      order: 30,
      locale: NS,
      inject: quotaActions,
    }, QuotaAction),
  )
}
