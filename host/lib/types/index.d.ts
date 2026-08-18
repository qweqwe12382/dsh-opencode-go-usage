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
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import type { GenericCallView, GenericResultView } from '@deepseek-ai/dsh-tools';
import { type OpenCodeGoUsage, type UsageWindow } from './usage.ts';
export type { OpenCodeGoUsage, UsageWindow } from './usage.ts';
/** The HTTP route the web button queries for a quota snapshot. */
export declare const QUOTA_ROUTE_PATH = "/opencode-go-usage";
/** Cordis plugin name used by loader diagnostics. */
export declare const name = "opencode-go-usage";
/** Services required before the quota tool can register. */
export declare const inject: string[];
/** Plugin config: where the key comes from and how the query is bounded. */
export interface Config {
    /** Environment-variable reference for the OpenCode API key. Defaults to `OPENCODE_API_KEY`. */
    apiKeyEnv?: string;
    /** Usage endpoint URL. Defaults to OpenCode's official quota API. */
    usageEndpoint?: string;
    /**
     * Reuse the credential the Models page bound for the `opencode-go` provider
     * (its `apiKeyEnv` in the `llm-pi-ai` settings namespace) when the configured
     * reference does not resolve. Defaults to true.
     */
    autoDetectApiKey?: boolean;
    /** Cooperative timeout budget in milliseconds. Defaults to 15000. */
    timeoutMs?: number;
    /** Cap on the response body in bytes. Defaults to 262144. */
    maxResponseBytes?: number;
}
export declare const Config: z<Config>;
/** One human line for a quota window, in the endpoint's currency. */
export declare function windowLine(window: UsageWindow, currency: string): string;
/** The model-facing summary of one quota snapshot. */
export declare function summarize(value: OpenCodeGoUsage): string;
/** The pending tool-call card: one titled row, no salient input to show. */
export declare function presentCallView(): GenericCallView;
/** The completed tool-call card, rebuilt from persisted result metadata. */
export declare function presentResultView(result: {
    content: {
        type: string;
        text?: string;
    }[];
    isError?: boolean;
    meta?: unknown;
}): GenericResultView;
/**
 * Registry adapter for `ToolDefinition.presentResult`: the registry hands
 * `(args, result)`, the presenter needs only the result.
 * @param _args - the (empty) call arguments, unused by the presenter.
 * @param result - the completed outcome handed to the presenter.
 * @returns the completed quota card.
 */
export declare function presentResultAdapter(_args: unknown, result: Parameters<typeof presentResultView>[0]): GenericResultView;
/**
 * Register the `opencode_go_usage` tool.
 * @param ctx - registrant context carrying the tool registry.
 * @param config - deployment's quota-query policy.
 */
export declare function apply(ctx: Context, config: Config): void;
//# sourceMappingURL=index.d.ts.map