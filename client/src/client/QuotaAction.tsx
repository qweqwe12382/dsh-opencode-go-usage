import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { OpenCodeGoUsage, UsageWindow } from '@qweqwe12382/dsh-opencode-go-usage'
import type { PropsLocale, PropsRuntime, TranslateNS } from '@deepseek-ai/dsh-client-ui-slots'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import { NS } from './locales.ts'
import css from './QuotaAction.module.css'

/** Business callbacks injected into the quota header action. */
export type QuotaInjected = {
  /** Query the host quota route once and return the canonical snapshot. */
  fetchQuota: () => Promise<OpenCodeGoUsage>
}

/** Full props for the session-header OpenCode Go quota action. */
export type QuotaActionProps =
  PropsRuntime<'conversation.session.header.actions'> & QuotaInjected & PropsLocale<typeof NS>

/** One fetch attempt's local UI state. */
type FetchState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: OpenCodeGoUsage }
  | { status: 'error'; message: string }

/** Known provider status words map to copy; anything else renders verbatim. */
const STATUS_KEYS = {
  ok: 'status.ok',
  'rate-limited': 'status.rate-limited',
} as const

/** Human status word for one quota window. */
function statusWord(status: string | undefined, t: TranslateNS<typeof NS>): string {
  if (status === 'ok' || status === 'rate-limited') return t(STATUS_KEYS[status])
  /* v8 ignore next 2 -- callers guard `status !== undefined` before invoking statusWord. */
  return status === undefined ? '' : t('status.other', { status })
}

/** Consumption tiers for the bar color: green under half, amber past half, red past 80%. */
export type UsageLevel = 'ok' | 'warn' | 'danger'

/** The color tier for one window's used share of its allowance. */
export function usageLevel(percentUsed: number): UsageLevel {
  if (percentUsed >= 80) return 'danger'
  if (percentUsed >= 50) return 'warn'
  return 'ok'
}

/** One human line for a quota window in the popover. */
export function quotaWindowLine(window: UsageWindow, currency: string, t: TranslateNS<typeof NS>): string {
  const base = window.unit === '%'
    ? t('window.percent', { used: window.percentUsed, remaining: window.remaining })
    : t('window.amount', {
      used: window.used,
      remaining: window.remaining,
      unit: currency.length > 0 ? ` ${currency}` : '',
    })
  const status = window.status !== undefined && window.status !== 'ok' ? ` · ${statusWord(window.status, t)}` : ''
  const resets = window.resetsAt !== undefined ? ` · ${t('window.resets', { time: window.resetsAt })}` : ''
  return `${window.window}: ${base}${status}${resets}`
}

/**
 * Session-header entry point for the OpenCode Go quota. The button queries the
 * host route only when opened, and the result renders in the popover — no
 * model turn, no conversation message.
 * @param props - runtime slot currency plus the injected fetch callback and translator.
 * @returns the trigger and its popover, always visible (the button is the feature).
 */
export function QuotaAction({ t, fetchQuota }: QuotaActionProps) {
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<FetchState>({ status: 'idle' })
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)

  const refresh = async (): Promise<void> => {
    setState({ status: 'loading' })
    try {
      const data = await fetchQuota()
      setState({ status: 'success', data })
    } catch (error) {
      setState({ status: 'error', message: error instanceof Error ? error.message : String(error) })
    }
  }

  /* jscpd:ignore-start -- standard popover outside-click close, shared with ui-jobs */
  useEffect(() => {
    if (!open) return
    const closeOutside = (event: PointerEvent): void => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    return () => { document.removeEventListener('pointerdown', closeOutside) }
  }, [open])
  /* jscpd:ignore-end */

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'Escape' || !open) return
    event.preventDefault()
    setOpen(false)
    triggerRef.current?.focus()
  }

  const onToggle = (): void => {
    const next = !open
    setOpen(next)
    if (next) void refresh()
  }

  return (
    <div ref={rootRef} className={css.root} onKeyDown={onKeyDown}>
      <button
        ref={triggerRef}
        type="button"
        className={css.trigger}
        aria-expanded={open}
        aria-label={t('action.label')}
        onClick={onToggle}
      >
        <span>{t('action.label')}</span>
      </button>
      {open
        ? (
          <div className={css.popover} role="dialog" aria-label={t('popover.title')}>
            <div className={css.header}>{t('popover.title')}</div>
            {state.status === 'loading'
              ? <div className={css.body}>{t('loading')}</div>
              : null}
            {state.status === 'error'
              ? (
                <div className={css.body}>
                  <div className={css.errorTitle}>{t('error.title')}</div>
                  <div>{t('error.hint')}</div>
                  <div className={css.errorDetail}>{state.message}</div>
                </div>
              )
              : null}
            {state.status === 'success'
              ? (
                <ul className={css.list} aria-label={t('popover.title')}>
                  {state.data.windows.map(window => (
                    <li key={window.window} className={css.row}>
                      <div className={css.rowHead}>
                        <span className={css.name}>{window.window}</span>
                        <span className={css.rowPct}>{window.percentUsed}%</span>
                      </div>
                      <div
                        className={`${css.bar} ${css[`barTrack-${usageLevel(window.percentUsed)}`]}`}
                        role="progressbar"
                        aria-valuenow={window.percentUsed}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${window.window} ${t('aria.percent', { percent: window.percentUsed })}`}
                      >
                        <div
                          className={`${css.barFill} ${css[`barFill-${usageLevel(window.percentUsed)}`]}`}
                          style={{ width: `${Math.min(100, Math.max(0, window.percentUsed))}%` }}
                        />
                      </div>
                      <span className={css.rowText}>{quotaWindowLine(window, state.data.currency, t)}</span>
                    </li>
                  ))}
                </ul>
              )
              : null}
          </div>
        )
        : null}
    </div>
  )
}
