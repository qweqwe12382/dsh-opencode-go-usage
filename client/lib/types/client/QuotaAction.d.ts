import type { OpenCodeGoUsage, UsageWindow } from '@deepseek-ai/dsh-opencode-go-usage';
import type { PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots';
import { NS } from './locales.ts';
/** Business callbacks injected into the quota header action. */
export type QuotaInjected = {
    /** Query the host quota route once and return the canonical snapshot. */
    fetchQuota: () => Promise<OpenCodeGoUsage>;
};
/** Full props for the session-header OpenCode Go quota action. */
export type QuotaActionProps = PropsRuntime<'conversation.session.header.actions'> & QuotaInjected & PropsLocale<typeof NS>;
/** Consumption tiers for the bar color: green under half, amber past half, red past 80%. */
export type UsageLevel = 'ok' | 'warn' | 'danger';
/** The color tier for one window's used share of its allowance. */
export declare function usageLevel(percentUsed: number): UsageLevel;
/** One human line for a quota window in the popover. */
export declare function quotaWindowLine(window: UsageWindow, currency: string, t: TranslateNS<typeof NS>): string;
/**
 * Session-header entry point for the OpenCode Go quota. The button queries the
 * host route only when opened, and the result renders in the popover — no
 * model turn, no conversation message.
 * @param props - runtime slot currency plus the injected fetch callback and translator.
 * @returns the trigger and its popover, always visible (the button is the feature).
 */
export declare function QuotaAction({ t, fetchQuota }: QuotaActionProps): import("react").JSX.Element;
//# sourceMappingURL=QuotaAction.d.ts.map