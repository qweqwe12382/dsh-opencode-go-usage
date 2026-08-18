window.__ModuleLoader__.load({
	id: "@deepseek-ai/dsh-client-ui-opencode-go-usage",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#region \0dsh-css:./src/client/QuotaAction.module.css.mjs
		const css = ".qxKMIq_root{position:relative}.qxKMIq_trigger{min-height:28px;color:var(--dsw-alias-label-tertiary);cursor:pointer;background:0 0;border:0;border-radius:6px;align-items:center;padding:3px 8px;font-size:12px;line-height:18px;display:inline-flex}.qxKMIq_trigger:hover,.qxKMIq_trigger:focus-visible{color:var(--dsw-alias-label-secondary)}.qxKMIq_popover{z-index:100;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-specific-menu);--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2);width:336px;max-width:min(400px,100vw - 32px);max-height:min(420px,100vh - 140px);box-shadow:var(--dsw-shadow-lv3);border-radius:12px;padding:4px;position:absolute;top:calc(100% + 5px);left:0;overflow:auto}.qxKMIq_header{color:var(--dsw-alias-label-secondary);padding:8px 8px 4px;font-size:12px;line-height:18px}.qxKMIq_body{color:var(--dsw-alias-label-secondary);padding:8px;font-size:13px;line-height:18px}.qxKMIq_errorTitle{color:var(--dsw-alias-label-danger);font-weight:600}.qxKMIq_errorDetail{overflow-wrap:anywhere;color:var(--dsw-alias-label-tertiary);font-family:var(--dsw-font-mono);margin-top:4px;font-size:11px}.qxKMIq_list{flex-direction:column;gap:1px;margin:0;padding:0;list-style:none;display:flex}.qxKMIq_row{box-sizing:border-box;width:100%;color:var(--dsw-alias-label-primary);border-radius:8px;padding:6px 8px}.qxKMIq_row:hover{background:var(--dsw-alias-fill-l2)}.qxKMIq_rowHead{justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;display:flex}.qxKMIq_name{background:var(--dsw-alias-fill-l2);color:var(--dsw-alias-label-secondary);border-radius:5px;flex:none;padding:0 6px;font-size:11px;line-height:18px}.qxKMIq_rowPct{font-variant-numeric:tabular-nums;flex:none;font-size:12px;line-height:18px}.qxKMIq_bar{box-sizing:border-box;border-radius:3px;height:6px;overflow:hidden}.qxKMIq_barTrack-ok{background:var(--dsw-alias-state-success-tertiary)}.qxKMIq_barTrack-warn{background:var(--dsw-alias-state-warn-tertiary)}.qxKMIq_barTrack-danger{background:var(--dsw-alias-state-error-secondary)}.qxKMIq_barFill{border-radius:3px;height:100%}.qxKMIq_barFill-ok{background:var(--dsw-alias-state-success-primary)}.qxKMIq_barFill-warn{background:var(--dsw-alias-state-warn-primary)}.qxKMIq_barFill-danger{background:var(--dsw-alias-state-error-primary)}.qxKMIq_rowText{color:var(--dsw-alias-label-tertiary);white-space:nowrap;text-overflow:ellipsis;margin-top:4px;font-size:11px;line-height:18px;display:block;overflow:hidden}";
		const tagId = "@deepseek-ai/dsh-client-ui-opencode-go-usage/QuotaAction.module.css";
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "@deepseek-ai/dsh-client-ui-opencode-go-usage";
			tag.dataset.pluginCss = tagId;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		var QuotaAction_module_css_default = {
			"name": "qxKMIq_name",
			"errorDetail": "qxKMIq_errorDetail",
			"popover": "qxKMIq_popover",
			"header": "qxKMIq_header",
			"body": "qxKMIq_body",
			"bar": "qxKMIq_bar",
			"barTrack-warn": "qxKMIq_barTrack-warn",
			"barFill-warn": "qxKMIq_barFill-warn",
			"barFill-ok": "qxKMIq_barFill-ok",
			"list": "qxKMIq_list",
			"rowHead": "qxKMIq_rowHead",
			"errorTitle": "qxKMIq_errorTitle",
			"barFill-danger": "qxKMIq_barFill-danger",
			"rowText": "qxKMIq_rowText",
			"root": "qxKMIq_root",
			"trigger": "qxKMIq_trigger",
			"row": "qxKMIq_row",
			"barTrack-ok": "qxKMIq_barTrack-ok",
			"barFill": "qxKMIq_barFill",
			"rowPct": "qxKMIq_rowPct",
			"barTrack-danger": "qxKMIq_barTrack-danger"
		};
		//#endregion
		//#region src/client/QuotaAction.tsx
		/** Known provider status words map to copy; anything else renders verbatim. */
		const STATUS_KEYS = {
			ok: "status.ok",
			"rate-limited": "status.rate-limited"
		};
		/** Human status word for one quota window. */
		function statusWord(status, t) {
			if (status === "ok" || status === "rate-limited") return t(STATUS_KEYS[status]);
			/* v8 ignore next 2 -- callers guard `status !== undefined` before invoking statusWord. */
			return status === void 0 ? "" : t("status.other", { status });
		}
		/** The color tier for one window's used share of its allowance. */
		function usageLevel(percentUsed) {
			if (percentUsed >= 80) return "danger";
			if (percentUsed >= 50) return "warn";
			return "ok";
		}
		/** One human line for a quota window in the popover. */
		function quotaWindowLine(window, currency, t) {
			const base = window.unit === "%" ? t("window.percent", {
				used: window.percentUsed,
				remaining: window.remaining
			}) : t("window.amount", {
				used: window.used,
				remaining: window.remaining,
				unit: currency.length > 0 ? ` ${currency}` : ""
			});
			const status = window.status !== void 0 && window.status !== "ok" ? ` · ${statusWord(window.status, t)}` : "";
			const resets = window.resetsAt !== void 0 ? ` · ${t("window.resets", { time: window.resetsAt })}` : "";
			return `${window.window}: ${base}${status}${resets}`;
		}
		/**
		* Session-header entry point for the OpenCode Go quota. The button queries the
		* host route only when opened, and the result renders in the popover — no
		* model turn, no conversation message.
		* @param props - runtime slot currency plus the injected fetch callback and translator.
		* @returns the trigger and its popover, always visible (the button is the feature).
		*/
		function QuotaAction({ t, fetchQuota }) {
			const [open, setOpen] = (0, react.useState)(false);
			const [state, setState] = (0, react.useState)({ status: "idle" });
			const rootRef = (0, react.useRef)(null);
			const triggerRef = (0, react.useRef)(null);
			const refresh = async () => {
				setState({ status: "loading" });
				try {
					setState({
						status: "success",
						data: await fetchQuota()
					});
				} catch (error) {
					setState({
						status: "error",
						message: error instanceof Error ? error.message : String(error)
					});
				}
			};
			(0, react.useEffect)(() => {
				if (!open) return;
				const closeOutside = (event) => {
					if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
				};
				document.addEventListener("pointerdown", closeOutside);
				return () => {
					document.removeEventListener("pointerdown", closeOutside);
				};
			}, [open]);
			const onKeyDown = (event) => {
				if (event.key !== "Escape" || !open) return;
				event.preventDefault();
				setOpen(false);
				triggerRef.current?.focus();
			};
			const onToggle = () => {
				const next = !open;
				setOpen(next);
				if (next) refresh();
			};
			return /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
				ref: rootRef,
				className: QuotaAction_module_css_default.root,
				onKeyDown,
				children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("button", {
					ref: triggerRef,
					type: "button",
					className: QuotaAction_module_css_default.trigger,
					"aria-expanded": open,
					"aria-label": t("action.label"),
					onClick: onToggle,
					children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", { children: t("action.label") })
				}), open ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
					className: QuotaAction_module_css_default.popover,
					role: "dialog",
					"aria-label": t("popover.title"),
					children: [
						/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: QuotaAction_module_css_default.header,
							children: t("popover.title")
						}),
						state.status === "loading" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
							className: QuotaAction_module_css_default.body,
							children: t("loading")
						}) : null,
						state.status === "error" ? /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
							className: QuotaAction_module_css_default.body,
							children: [
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: QuotaAction_module_css_default.errorTitle,
									children: t("error.title")
								}),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", { children: t("error.hint") }),
								/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
									className: QuotaAction_module_css_default.errorDetail,
									children: state.message
								})
							]
						}) : null,
						state.status === "success" ? /* @__PURE__ */ (0, react_jsx_runtime.jsx)("ul", {
							className: QuotaAction_module_css_default.list,
							"aria-label": t("popover.title"),
							children: state.data.windows.map((window) => /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("li", {
								className: QuotaAction_module_css_default.row,
								children: [
									/* @__PURE__ */ (0, react_jsx_runtime.jsxs)("div", {
										className: QuotaAction_module_css_default.rowHead,
										children: [/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
											className: QuotaAction_module_css_default.name,
											children: window.window
										}), /* @__PURE__ */ (0, react_jsx_runtime.jsxs)("span", {
											className: QuotaAction_module_css_default.rowPct,
											children: [window.percentUsed, "%"]
										})]
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
										className: `${QuotaAction_module_css_default.bar} ${QuotaAction_module_css_default[`barTrack-${usageLevel(window.percentUsed)}`]}`,
										role: "progressbar",
										"aria-valuenow": window.percentUsed,
										"aria-valuemin": 0,
										"aria-valuemax": 100,
										"aria-label": `${window.window} ${t("aria.percent", { percent: window.percentUsed })}`,
										children: /* @__PURE__ */ (0, react_jsx_runtime.jsx)("div", {
											className: `${QuotaAction_module_css_default.barFill} ${QuotaAction_module_css_default[`barFill-${usageLevel(window.percentUsed)}`]}`,
											style: { width: `${Math.min(100, Math.max(0, window.percentUsed))}%` }
										})
									}),
									/* @__PURE__ */ (0, react_jsx_runtime.jsx)("span", {
										className: QuotaAction_module_css_default.rowText,
										children: quotaWindowLine(window, state.data.currency, t)
									})
								]
							}, window.window))
						}) : null
					]
				}) : null]
			});
		}
		//#endregion
		//#region src/client/locales.ts
		/** `opencodeGoUsage` namespace dictionaries. */
		/** Dictionary namespace owned by this plugin. */
		const NS = "opencodeGoUsage";
		/** Simplified Chinese dictionary (the key-set source of truth). */
		const zh = {
			"action.label": "OpenCode Go 额度",
			"popover.title": "OpenCode Go 额度",
			"loading": "查询中…",
			"error.title": "查询失败",
			"error.hint": "无法获取 OpenCode Go 额度。请确认已安装 opencode-go-usage 插件并配置密钥。",
			"status.ok": "正常",
			"status.rate-limited": "已限流",
			"status.other": "{status}",
			"window.percent": "已用 {used}%，剩余 {remaining}%",
			"window.amount": "已用 {used}{unit}，剩余 {remaining}{unit}",
			"window.status": "状态：{status}",
			"window.resets": "重置：{time}",
			"aria.percent": "已用 {percent}%"
		};
		/** English dictionary, key-identical to the Chinese source of truth. */
		const en = {
			"action.label": "OpenCode Go quota",
			"popover.title": "OpenCode Go quota",
			"loading": "Checking…",
			"error.title": "Query failed",
			"error.hint": "Could not fetch the OpenCode Go quota. Make sure the opencode-go-usage plugin is installed and a key is configured.",
			"status.ok": "ok",
			"status.rate-limited": "rate-limited",
			"status.other": "{status}",
			"window.percent": "{used}% used, {remaining}% remaining",
			"window.amount": "{used}{unit} used, {remaining}{unit} remaining",
			"window.status": "Status: {status}",
			"window.resets": "Resets: {time}",
			"aria.percent": "{percent}% used"
		};
		//#endregion
		//#region src/client/index.ts
		/** Required services for locale registration and header-slot contribution. */
		const inject = [
			"sessions",
			"slots",
			"locale"
		];
		/**
		* The conversation's current provider when it is an OpenCode route, or
		* `undefined` when the model-selection service is absent, the load fails, or
		* the provider is not OpenCode.
		*/
		async function currentOpenCodeProvider(ctx, sessionId) {
			const modelDirectories = ctx.get("modelDirectories");
			if (modelDirectories === void 0) return void 0;
			try {
				const provider = (await modelDirectories.directoryFor(sessionId).load()).current?.provider;
				return provider !== void 0 && provider.toLowerCase().includes("opencode") ? provider : void 0;
			} catch {
				return;
			}
		}
		/**
		* Client plugin body: register the dictionaries and the header action.
		* @param ctx - client root context.
		*/
		function apply(ctx) {
			ctx.effect(() => ctx.locale.register(NS, {
				zh,
				en
			}), "ui-opencode-go-usage: dictionaries");
			const quotaActions = (sessionId) => ({ fetchQuota: async () => {
				const provider = await currentOpenCodeProvider(ctx, sessionId);
				const url = provider === void 0 ? "/opencode-go-usage" : `/opencode-go-usage?provider=${encodeURIComponent(provider)}`;
				const response = await globalThis.fetch(url, { headers: { accept: "application/json" } });
				const body = await response.json().catch(() => null);
				if (body === null || !body.ok || !response.ok) {
					const message = body !== null && !body.ok ? body.error.message : `HTTP ${response.status}`;
					throw new Error(message);
				}
				return body.data;
			} });
			ctx.slots.inject("conversation.session.header.actions", () => ctx.slots.register({
				name: "conversation.session.header.actions",
				id: "opencode-go-usage",
				order: 30,
				locale: NS,
				inject: quotaActions
			}, QuotaAction));
		}
		//#endregion
		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});

//# sourceMappingURL=client.js.map