/** `opencodeGoUsage` namespace dictionaries. */
/** Dictionary namespace owned by this plugin. */
export declare const NS = "opencodeGoUsage";
/** Simplified Chinese dictionary (the key-set source of truth). */
export declare const zh: {
    readonly 'action.label': "OpenCode Go 额度";
    readonly 'popover.title': "OpenCode Go 额度";
    readonly loading: "查询中…";
    readonly 'error.title': "查询失败";
    readonly 'error.hint': "无法获取 OpenCode Go 额度。请确认已安装 opencode-go-usage 插件并配置密钥。";
    readonly 'status.ok': "正常";
    readonly 'status.rate-limited': "已限流";
    readonly 'status.other': "{status}";
    readonly 'window.percent': "已用 {used}%，剩余 {remaining}%";
    readonly 'window.amount': "已用 {used}{unit}，剩余 {remaining}{unit}";
    readonly 'window.status': "状态：{status}";
    readonly 'window.resets': "重置：{time}";
    readonly 'aria.percent': "已用 {percent}%";
};
/** English dictionary, key-identical to the Chinese source of truth. */
export declare const en: Record<QuotaKey, string>;
/** Key domain of the `opencodeGoUsage` namespace (zh is the source of truth). */
export type QuotaKey = keyof typeof zh;
//# sourceMappingURL=locales.d.ts.map