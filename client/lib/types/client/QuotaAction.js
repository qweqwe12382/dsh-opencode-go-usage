import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import css from './QuotaAction.module.css';
/** Known provider status words map to copy; anything else renders verbatim. */
const STATUS_KEYS = {
    ok: 'status.ok',
    'rate-limited': 'status.rate-limited',
};
/** Human status word for one quota window. */
function statusWord(status, t) {
    if (status === 'ok' || status === 'rate-limited')
        return t(STATUS_KEYS[status]);
    /* v8 ignore next 2 -- callers guard `status !== undefined` before invoking statusWord. */
    return status === undefined ? '' : t('status.other', { status });
}
/** The color tier for one window's used share of its allowance. */
export function usageLevel(percentUsed) {
    if (percentUsed >= 80)
        return 'danger';
    if (percentUsed >= 50)
        return 'warn';
    return 'ok';
}
/** One human line for a quota window in the popover. */
export function quotaWindowLine(window, currency, t) {
    const base = window.unit === '%'
        ? t('window.percent', { used: window.percentUsed, remaining: window.remaining })
        : t('window.amount', {
            used: window.used,
            remaining: window.remaining,
            unit: currency.length > 0 ? ` ${currency}` : '',
        });
    const status = window.status !== undefined && window.status !== 'ok' ? ` · ${statusWord(window.status, t)}` : '';
    const resets = window.resetsAt !== undefined ? ` · ${t('window.resets', { time: window.resetsAt })}` : '';
    return `${window.window}: ${base}${status}${resets}`;
}
/**
 * Session-header entry point for the OpenCode Go quota. The button queries the
 * host route only when opened, and the result renders in the popover — no
 * model turn, no conversation message.
 * @param props - runtime slot currency plus the injected fetch callback and translator.
 * @returns the trigger and its popover, always visible (the button is the feature).
 */
export function QuotaAction({ t, fetchQuota }) {
    const [open, setOpen] = useState(false);
    const [state, setState] = useState({ status: 'idle' });
    const rootRef = useRef(null);
    const triggerRef = useRef(null);
    const refresh = async () => {
        setState({ status: 'loading' });
        try {
            const data = await fetchQuota();
            setState({ status: 'success', data });
        }
        catch (error) {
            setState({ status: 'error', message: error instanceof Error ? error.message : String(error) });
        }
    };
    /* jscpd:ignore-start -- standard popover outside-click close, shared with ui-jobs */
    useEffect(() => {
        if (!open)
            return;
        const closeOutside = (event) => {
            if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
                setOpen(false);
            }
        };
        document.addEventListener('pointerdown', closeOutside);
        return () => { document.removeEventListener('pointerdown', closeOutside); };
    }, [open]);
    /* jscpd:ignore-end */
    const onKeyDown = (event) => {
        if (event.key !== 'Escape' || !open)
            return;
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
    };
    const onToggle = () => {
        const next = !open;
        setOpen(next);
        if (next)
            void refresh();
    };
    return (_jsxs("div", { ref: rootRef, className: css.root, onKeyDown: onKeyDown, children: [_jsx("button", { ref: triggerRef, type: "button", className: css.trigger, "aria-expanded": open, "aria-label": t('action.label'), onClick: onToggle, children: _jsx("span", { children: t('action.label') }) }), open
                ? (_jsxs("div", { className: css.popover, role: "dialog", "aria-label": t('popover.title'), children: [_jsx("div", { className: css.header, children: t('popover.title') }), state.status === 'loading'
                            ? _jsx("div", { className: css.body, children: t('loading') })
                            : null, state.status === 'error'
                            ? (_jsxs("div", { className: css.body, children: [_jsx("div", { className: css.errorTitle, children: t('error.title') }), _jsx("div", { children: t('error.hint') }), _jsx("div", { className: css.errorDetail, children: state.message })] }))
                            : null, state.status === 'success'
                            ? (_jsx("ul", { className: css.list, "aria-label": t('popover.title'), children: state.data.windows.map(window => (_jsxs("li", { className: css.row, children: [_jsxs("div", { className: css.rowHead, children: [_jsx("span", { className: css.name, children: window.window }), _jsxs("span", { className: css.rowPct, children: [window.percentUsed, "%"] })] }), _jsx("div", { className: `${css.bar} ${css[`barTrack-${usageLevel(window.percentUsed)}`]}`, role: "progressbar", "aria-valuenow": window.percentUsed, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": `${window.window} ${t('aria.percent', { percent: window.percentUsed })}`, children: _jsx("div", { className: `${css.barFill} ${css[`barFill-${usageLevel(window.percentUsed)}`]}`, style: { width: `${Math.min(100, Math.max(0, window.percentUsed))}%` } }) }), _jsx("span", { className: css.rowText, children: quotaWindowLine(window, state.data.currency, t) })] }, window.window))) }))
                            : null] }))
                : null] }));
}
//# sourceMappingURL=QuotaAction.js.map