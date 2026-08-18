// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import type { OpenCodeGoUsage } from '@deepseek-ai/dsh-opencode-go-usage'
import { QuotaAction, quotaWindowLine, usageLevel, type QuotaActionProps } from '../src/client/QuotaAction.tsx'
import { zh } from '../src/client/locales.ts'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const t: QuotaActionProps['t'] = makeTranslate(zh)

function quota(over: Partial<OpenCodeGoUsage> = {}): OpenCodeGoUsage {
  return {
    plan: 'Go',
    currency: '',
    windows: [
      { window: 'monthly', used: 61, limit: 100, remaining: 39, percentUsed: 61, unit: '%', status: 'ok', resetsAt: '2026-09-08T15:11:57.720Z' },
      { window: 'weekly', used: 100, limit: 100, remaining: 0, percentUsed: 100, unit: '%', status: 'rate-limited', resetsAt: '2026-08-17T00:00:00.720Z' },
    ],
    fetchedAt: '2026-08-16T10:00:00.000Z',
    ...over,
  }
}

function props(over: Partial<QuotaActionProps> = {}): QuotaActionProps {
  return {
    sessionId: 'session' as QuotaActionProps['sessionId'],
    t,
    fetchQuota: vi.fn().mockResolvedValue(quota()),
    ...over,
  } as unknown as QuotaActionProps
}

describe('QuotaAction', () => {
  it('renders the trigger button and opens a loading popover on click', async () => {
    const fetchQuota = vi.fn().mockResolvedValue(quota())
    render(<QuotaAction {...props({ fetchQuota })} />)
    const button = screen.getByRole('button', { name: zh['action.label'] })
    expect(button.getAttribute('aria-expanded')).toBe('false')

    fireEvent.click(button)
    expect(fetchQuota).toHaveBeenCalledTimes(1)
    expect(screen.getByText(zh['loading'])).toBeTruthy()

    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    const list = within(screen.getByRole('dialog')).getByRole('list')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getAllByText(/monthly/).length).toBeGreaterThan(0)
    expect(within(list).getAllByText(/weekly/).length).toBeGreaterThan(0)
  })

  it('renders a colored progress bar per window with the used percentage', async () => {
    render(<QuotaAction {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: zh['action.label'] }))
    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    const bars = within(screen.getByRole('dialog')).getAllByRole('progressbar')
    expect(bars).toHaveLength(2)
    // monthly (61%) carries the warn tier; weekly (100%) the danger tier.
    const monthly = bars.find(bar => bar.getAttribute('aria-valuenow') === '61')!
    expect((monthly.firstChild as HTMLElement).style.width).toBe('61%')
    expect(monthly.className).toMatch(/barTrack-warn/)
    const weekly = bars.find(bar => bar.getAttribute('aria-valuenow') === '100')!
    expect((weekly.firstChild as HTMLElement).style.width).toBe('100%')
    expect(weekly.className).toMatch(/barTrack-danger/)
  })

  it('renders the error state when the fetch rejects', async () => {
    const fetchQuota = vi.fn().mockRejectedValue(new Error('no key'))
    render(<QuotaAction {...props({ fetchQuota })} />)
    fireEvent.click(screen.getByRole('button', { name: zh['action.label'] }))
    await waitFor(() => { expect(screen.getByText(zh['error.title'])).toBeTruthy() })
    expect(screen.getByText(zh['error.hint'])).toBeTruthy()
    expect(screen.getByText('no key')).toBeTruthy()
  })

  it('renders a non-Error rejection message verbatim', async () => {
    const fetchQuota = vi.fn().mockRejectedValue('string failure')
    render(<QuotaAction {...props({ fetchQuota })} />)
    fireEvent.click(screen.getByRole('button', { name: zh['action.label'] }))
    await waitFor(() => { expect(screen.getByText('string failure')).toBeTruthy() })
  })

  it('toggles closed on a second click and refetches when reopened', async () => {
    const fetchQuota = vi.fn().mockResolvedValue(quota())
    render(<QuotaAction {...props({ fetchQuota })} />)
    const button = screen.getByRole('button', { name: zh['action.label'] })
    fireEvent.click(button)
    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    fireEvent.click(button)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(button)
    expect(fetchQuota).toHaveBeenCalledTimes(2)
  })

  it('closes on an outside pointerdown', async () => {
    render(<QuotaAction {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: zh['action.label'] }))
    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('stays open for a pointerdown inside the popover', async () => {
    render(<QuotaAction {...props()} />)
    fireEvent.click(screen.getByRole('button', { name: zh['action.label'] }))
    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    fireEvent.pointerDown(screen.getByRole('dialog'))
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('ignores non-Escape keys while open', async () => {
    render(<QuotaAction {...props()} />)
    const button = screen.getByRole('button', { name: zh['action.label'] })
    fireEvent.click(button)
    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    fireEvent.keyDown(button, { key: 'a' })
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    render(<QuotaAction {...props()} />)
    const button = screen.getByRole('button', { name: zh['action.label'] })
    fireEvent.click(button)
    await waitFor(() => { expect(screen.getByRole('dialog')).toBeTruthy() })
    fireEvent.keyDown(button, { key: 'Escape' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(button)
  })
})

describe('quotaWindowLine', () => {
  it('renders percent windows with status and reset', () => {
    const line = quotaWindowLine(
      { window: 'weekly', used: 100, limit: 100, remaining: 0, percentUsed: 100, unit: '%', status: 'rate-limited', resetsAt: '2026-08-17T00:00:00.720Z' },
      '',
      t,
    )
    expect(line).toBe('weekly: 已用 100%，剩余 0% · 已限流 · 重置：2026-08-17T00:00:00.720Z')
  })

  it('renders an ok percent window without a status suffix', () => {
    const line = quotaWindowLine(
      { window: 'monthly', used: 61, limit: 100, remaining: 39, percentUsed: 61, unit: '%', status: 'ok' },
      '',
      t,
    )
    expect(line).toBe('monthly: 已用 61%，剩余 39%')
  })

  it('renders amount windows with the endpoint currency and unknown status verbatim', () => {
    const line = quotaWindowLine(
      { window: 'total', used: 12.34, limit: 50, remaining: 37.66, percentUsed: 24.7, status: 'disabled' },
      'USD',
      t,
    )
    expect(line).toBe('total: 已用 12.34 USD，剩余 37.66 USD · disabled')
  })

  it('omits the status separator when no status is present', () => {
    const line = quotaWindowLine(
      { window: 'total', used: 1, limit: 2, remaining: 1, percentUsed: 50 },
      '',
      t,
    )
    expect(line).toBe('total: 已用 1，剩余 1')
  })
})

describe('usageLevel', () => {
  it.each([
    [0, 'ok'],
    [49.9, 'ok'],
    [50, 'warn'],
    [79.9, 'warn'],
    [80, 'danger'],
    [100, 'danger'],
  ] as const)('maps %s%% used to the %s tier', (percent, expected) => {
    expect(usageLevel(percent)).toBe(expected)
  })
})
