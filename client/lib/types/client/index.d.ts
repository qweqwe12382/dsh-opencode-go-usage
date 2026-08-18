/**
 * OpenCode Go quota button plugin, browser half: contributes one session-header
 * action whose button queries the host quota route on click and renders the
 * result in a popover — no model turn, no conversation message. When the
 * conversation's current model provider is an OpenCode route, that route's
 * account is queried; otherwise the host falls back to its own key discovery.
 */
import type { ClientContext } from '@deepseek-ai/dsh-client-runtime/client';
import { type QuotaKey } from './locales.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface LocaleNamespaceMap {
        /** OpenCode Go quota button copy. */
        'opencodeGoUsage': QuotaKey;
    }
}
export type { QuotaActionProps } from './QuotaAction.tsx';
/** Required services for locale registration and header-slot contribution. */
export declare const inject: string[];
/**
 * Client plugin body: register the dictionaries and the header action.
 * @param ctx - client root context.
 */
export declare function apply(ctx: ClientContext): void;
//# sourceMappingURL=index.d.ts.map