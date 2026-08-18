/**
 * Package-owned invariant companion for `@deepseek-ai/dsh-opencode-go-usage`.
 * @module @deepseek-ai/dsh-opencode-go-usage/invariant
 */

/* jscpd:ignore-start */
import type { Context } from '@deepseek-ai/cordis'
import type { InvariantInstaller } from '@deepseek-ai/dsh-invariants'

const PACKAGE_NAME = '@deepseek-ai/dsh-opencode-go-usage'

/** Cordis companion plugin name. */
export const name = 'opencode-go-usage-invariant'
/** Service required before the companion can reserve package ownership. */
export const inject = ['invariants']

/**
 * No runtime invariant: the tool performs one stateless outbound quota query
 * and writes no durable session state; execution relations belong to the
 * tool registry it registers with.
 */
const install: InvariantInstaller = () => {}

/**
 * Register this package's invariant companion.
 * @param ctx - Cordis context carrying the invariant service.
 * @returns the installed registration's disposer after setup succeeds.
 */
export const apply = (ctx: Context): Promise<() => void> =>
  Promise.resolve(ctx.invariants.register(PACKAGE_NAME, install))
/* jscpd:ignore-end */
