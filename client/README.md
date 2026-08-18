# @qweqwe12382/dsh-client-ui-opencode-go-usage (web button)

The browser half of the OpenCode Go quota plugin: a session-header button that queries the host `/opencode-go-usage` route on click and shows a color-coded quota popover — no model turn, no conversation output.

See the [root README](../README.md) for install and usage.

## Behavior

- Always visible in the session header; click opens a popover and starts a fresh query.
- Each window (rolling / weekly / monthly) shows a color-coded bar (green < 50%, amber 50–80%, red ≥ 80%), used/remaining percent, non-`ok` status (e.g. `rate-limited`), and reset time.
- When the conversation's current model provider is an OpenCode route, the request pins `?provider=<route>` and the host queries that account; otherwise the host falls back to its own key discovery.
- Reads the current provider fresh from the host's model-selection service on every click, so changing the model in the selector switches the queried account.
- Errors render inside the popover with the route's classified message.

## Dependency contract

The browser bundle is committed prebuilt (from the DeepSeek Harness integration); the `@deepseek-ai/dsh-client-*` services it reads are provided by the dsh web-app composition. No model-visible schema, prompt, or tool result is registered.

## Development

`tsc -p tsconfig.json --noEmit` typechecks the source. The browser bundle (`lib/client.js`) is rebuilt from the DeepSeek Harness monorepo.
