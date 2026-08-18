# @qweqwe12382/dsh-opencode-go-usage (host bundle)

The host half of the OpenCode Go quota plugin: a model-facing `opencode_go_usage` tool and a same-origin `GET /opencode-go-usage` JSON route that reuses the same key discovery and bounded fetch, so the web button needs no model turn.

See the [root README](../README.md) for install and usage.

## What ships

- `opencode_go_usage` tool (no parameters): queries the verified endpoint `https://opencode.ai/zen/go/v1/usage` with the resolved bearer key and returns per-window used/remaining/percent.
- `GET /opencode-go-usage` route (used by `@qweqwe12382/dsh-client-ui-opencode-go-usage`): same query, `?provider=<route>` pins the queried account.
- Key discovery: configured `apiKeyEnv` (default `OPENCODE_API_KEY`) via env/`.env`/`$DSH_HOME/.credentials.yaml`, then any Models-page-bound OpenCode route (route key or baseURL names `opencode`), in settings order; a named `?provider=` pins to exactly that route.
- Bundled patch layer `cordis.patch.yml` (`dsh.bundle.patch`) — installable via `dsh plugin --profile web add`.

## Customization

| Config | Default | Meaning |
|---|---|---|
| `apiKeyEnv` | `OPENCODE_API_KEY` | Credential reference resolved first. |
| `usageEndpoint` | `https://opencode.ai/zen/go/v1/usage` | Usage endpoint URL. |
| `autoDetectApiKey` | `true` | Reuse the Models-page binding when the configured reference is unset. |
| `timeoutMs` | `15000` | Query timeout. |
| `maxResponseBytes` | `262144` | Response body cap. |

Override via the profile's `cordis.patch.yml` (id-targeted config replacement on the `opencode-go-usage` row).

## Dependency contract

Runtime `@deepseek-ai/dsh-*` services (tools, credentials, settings, timeout) are provided by the DeepSeek Harness installation; only `schemastery` is declared as a dependency, matching the established plugin pattern. `lib/` is committed prebuilt from the DeepSeek Harness integration.

## Development

`tsc -p tsconfig.json --noEmit` typechecks the source.
