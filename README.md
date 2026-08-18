# dsh-opencode-go-usage

DeepSeek Harness (dsh) plugin for viewing **OpenCode Go** (opencode.ai "Go" plan) remaining quota. Two npm packages:

- [`@qweqwe12382/dsh-opencode-go-usage`](host/README.md) — host bundle: the model-facing `opencode_go_usage` tool plus the same-origin `GET /opencode-go-usage` JSON route the web button uses.
- [`@qweqwe12382/dsh-client-ui-opencode-go-usage`](client/README.md) — web session-header button: one click queries the route and shows a color-coded quota popover, **no model turn, no conversation output**.

English | [中文](README.zh.md)

## What it gives you

- Ask the model: "查一下 OpenCode Go 还剩多少额度" → structured answer per window (rolling / weekly / monthly), used / remaining / percent.
- Or click the **OpenCode Go 额度** button in the session header → popover with a color-coded usage bar (green < 50%, amber 50–80%, red ≥ 80%), status (e.g. `rate-limited`), and reset time.
- **Auto-detects the key you already configured**: env / `.env` / `$DSH_HOME/.credentials.yaml`, or the Models-page binding of any OpenCode provider route.
- **Follows the current conversation's provider**: pick `opencode1` / `opencode2` (or any OpenCode route) in the model selector and the button shows that account's quota; two accounts show their own numbers.

Endpoint (verified live): `https://opencode.ai/zen/go/v1/usage` with `Authorization: Bearer <your-api-key>`.

## Install

> Requirements: a DeepSeek Harness `web` profile (`dsh web`), and your own OpenCode Go subscription + API key (`sk-opencode-go-…`).

```sh
# host bundle (tool + route)
dsh plugin --profile web add @qweqwe12382/dsh-opencode-go-usage
# web button (client plugin into the web-app bundle)
dsh plugin --profile web add @qweqwe12382/dsh-client-ui-opencode-go-usage
```

Then bind your key — one of:

```sh
# env / .env
export OPENCODE_API_KEY=sk-opencode-go-...
# or $DSH_HOME/.credentials.yaml
#   OPENCODE_API_KEY: sk-opencode-go-...
# or the Models page: configure any provider route whose key/baseURL names "opencode"
```

Restart `dsh web`. The button appears in the session header; the model can also call `opencode_go_usage` directly.

> Local install from this repo: `dsh plugin --profile web add link:<abs-path>/host` and `… link:<abs-path>/client`.

## Sharing / using on another machine

- **Your key never ships with the plugin.** Each user configures their own key on their own machine; the plugin only sends it to `opencode.ai`.
- Unconfigured machine → the button/tool reports `no API key for "…"` with setup hints (HTTP 400 `NO_API_KEY`).
- Each user's quota is their own account's; no shared credentials, no cost impact (read-only `GET`).
- Requires outbound network to `opencode.ai` from the dsh host.

## Customization

- `apiKeyEnv` (default `OPENCODE_API_KEY`): which credential reference to resolve first.
- `usageEndpoint` (default the verified URL): override for a different gateway.
- `autoDetectApiKey` (default `true`): reuse the Models-page binding when the configured reference is unset.

## Development

`lib/` is committed prebuilt (produced from the DeepSeek Harness integration, per package README). To rebuild the host bundle:

```sh
cd host && tsc -p tsconfig.json
```

The client browser bundle is built in the DeepSeek Harness monorepo; see `client/README.md`.

## License

MIT
