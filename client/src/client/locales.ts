/** `opencodeGoUsage` namespace dictionaries. */

/** Dictionary namespace owned by this plugin. */
export const NS = 'opencodeGoUsage'

/** Simplified Chinese dictionary (the key-set source of truth). */
export const zh = {
  'action.label': 'OpenCode Go 额度',
  'popover.title': 'OpenCode Go 额度',
  'loading': '查询中…',
  'error.title': '查询失败',
  'error.hint': '无法获取 OpenCode Go 额度。请确认已安装 opencode-go-usage 插件并配置密钥。',
  'status.ok': '正常',
  'status.rate-limited': '已限流',
  'status.other': '{status}',
  'window.percent': '已用 {used}%，剩余 {remaining}%',
  'window.amount': '已用 {used}{unit}，剩余 {remaining}{unit}',
  'window.status': '状态：{status}',
  'window.resets': '重置：{time}',
  'aria.percent': '已用 {percent}%',
} as const

/** English dictionary, key-identical to the Chinese source of truth. */
export const en: Record<QuotaKey, string> = {
  'action.label': 'OpenCode Go quota',
  'popover.title': 'OpenCode Go quota',
  'loading': 'Checking…',
  'error.title': 'Query failed',
  'error.hint': 'Could not fetch the OpenCode Go quota. Make sure the opencode-go-usage plugin is installed and a key is configured.',
  'status.ok': 'ok',
  'status.rate-limited': 'rate-limited',
  'status.other': '{status}',
  'window.percent': '{used}% used, {remaining}% remaining',
  'window.amount': '{used}{unit} used, {remaining}{unit} remaining',
  'window.status': 'Status: {status}',
  'window.resets': 'Resets: {time}',
  'aria.percent': '{percent}% used',
}

/** Key domain of the `opencodeGoUsage` namespace (zh is the source of truth). */
export type QuotaKey = keyof typeof zh
