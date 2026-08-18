//#region lib/types/invariant.js
/**
* Package-owned invariant companion for `@deepseek-ai/dsh-opencode-go-usage`.
* @module @deepseek-ai/dsh-opencode-go-usage/invariant
*/
const PACKAGE_NAME = "@deepseek-ai/dsh-opencode-go-usage";
/** Cordis companion plugin name. */
const name = "opencode-go-usage-invariant";
/** Service required before the companion can reserve package ownership. */
const inject = ["invariants"];
/**
* No runtime invariant: the tool performs one stateless outbound quota query
* and writes no durable session state; execution relations belong to the
* tool registry it registers with.
*/
const install = () => {};
/**
* Register this package's invariant companion.
* @param ctx - Cordis context carrying the invariant service.
* @returns the installed registration's disposer after setup succeeds.
*/
const apply = (ctx) => Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install));
//#endregion
export { apply, inject, name };
