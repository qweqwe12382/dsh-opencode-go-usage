import { QuotaAction } from "./QuotaAction.js";
import { en, NS, zh } from "./locales.js";
/** Required services for locale registration and header-slot contribution. */
export const inject = ['sessions', 'slots', 'locale'];
/**
 * The conversation's current provider when it is an OpenCode route, or
 * `undefined` when the model-selection service is absent, the load fails, or
 * the provider is not OpenCode.
 */
async function currentOpenCodeProvider(ctx, sessionId) {
    const modelDirectories = ctx.get('modelDirectories');
    if (modelDirectories === undefined)
        return undefined;
    try {
        const state = await modelDirectories.directoryFor(sessionId).load();
        const provider = state.current?.provider;
        return provider !== undefined && provider.toLowerCase().includes('opencode') ? provider : undefined;
    }
    catch {
        // The directory is advisory and load failures are transient; fall back to host auto-detection.
        return undefined;
    }
}
/**
 * Client plugin body: register the dictionaries and the header action.
 * @param ctx - client root context.
 */
export function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-opencode-go-usage: dictionaries');
    const quotaActions = (sessionId) => ({
        fetchQuota: async () => {
            const provider = await currentOpenCodeProvider(ctx, sessionId);
            const url = provider === undefined
                ? '/opencode-go-usage'
                : `/opencode-go-usage?provider=${encodeURIComponent(provider)}`;
            const response = await globalThis.fetch(url, { headers: { accept: 'application/json' } });
            const body = await response.json().catch(() => null);
            if (body === null || !body.ok || !response.ok) {
                const message = body !== null && !body.ok ? body.error.message : `HTTP ${response.status}`;
                throw new Error(message);
            }
            return body.data;
        },
    });
    ctx.slots.inject('conversation.session.header.actions', () => ctx.slots.register({
        name: 'conversation.session.header.actions',
        id: 'opencode-go-usage',
        // After the subagent catalog and job list: quota is a session utility.
        order: 30,
        locale: NS,
        inject: quotaActions,
    }, QuotaAction));
}
//# sourceMappingURL=index.js.map