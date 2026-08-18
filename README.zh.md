# dsh-opencode-go-usage

DeepSeek Harness（dsh）查看 **OpenCode Go**（opencode.ai 的 "Go" 套餐）剩余额度的插件。两个 npm 包：

- [`@qweqwe12382/dsh-opencode-go-usage`](host/README.md) — 宿主 bundle：模型可见的 `opencode_go_usage` 工具 + 供 web 按钮使用的同源 `GET /opencode-go-usage` JSON 路由。
- [`@qweqwe12382/dsh-client-ui-opencode-go-usage`](client/README.md) — web 会话头按钮：点击一次即查询路由并展示颜色分级的额度弹层，**不经过模型回合、不产生对话输出**。

[English](README.md) | 中文

## 能力

- 对模型说"查一下 OpenCode Go 还剩多少额度" → 按窗口（rolling / weekly / monthly）返回已用 / 剩余 / 占比。
- 或点击会话头的 **OpenCode Go 额度** 按钮 → 弹层带颜色分级进度条（<50% 绿、50–80% 琥珀、≥80% 红）、状态（如 `rate-limited`）与重置时间。
- **自动识别你已配好的密钥**：环境变量 / `.env` / `$DSH_HOME/.credentials.yaml`，或 Models 页里任意 OpenCode 提供方路由的绑定。
- **跟随当前对话的提供方**：在模型选择器里切 `opencode1` / `opencode2`（或任意 OpenCode 路由），按钮就查那个账号；双账号各显各的。

端点（已实测）：`https://opencode.ai/zen/go/v1/usage` + `Authorization: Bearer <你的api-key>`。

## 安装

> 前提：DeepSeek Harness `web` profile（`dsh web`）、你自己的 OpenCode Go 订阅与 API key（`sk-opencode-go-…`）。

```sh
# 宿主 bundle（工具 + 路由）
dsh plugin --profile web add @qweqwe12382/dsh-opencode-go-usage
# web 按钮（客户端插件进 web-app bundle）
dsh plugin --profile web add @qweqwe12382/dsh-client-ui-opencode-go-usage
```

再绑定密钥，任选一种：

```sh
# 环境变量 / .env
export OPENCODE_API_KEY=sk-opencode-go-...
# 或 $DSH_HOME/.credentials.yaml
#   OPENCODE_API_KEY: sk-opencode-go-...
# 或 Models 页：配置任意 key/baseURL 含 "opencode" 的提供方路由
```

重启 `dsh web`。会话头即出现按钮；模型也可直接调用 `opencode_go_usage`。

> 本仓库本地安装：`dsh plugin --profile web add link:<绝对路径>/host` 与 `… link:<绝对路径>/client`。

## 分享 / 换机器使用

- **你的密钥不会随插件分发**。每个用户在自己的机器上配自己的 key；插件只把 key 发给 `opencode.ai`。
- 未配置的机器 → 按钮/工具报 `no API key for "…"` 并给出配置提示（HTTP 400 `NO_API_KEY`）。
- 每个用户看到的是自己账号的额度；不共享凭据、不消耗额度（只读 `GET`）。
- 需要 dsh 宿主能访问 `opencode.ai`。

## 自定义

- `apiKeyEnv`（默认 `OPENCODE_API_KEY`）：优先解析的凭证引用名。
- `usageEndpoint`（默认已验证 URL）：换网关时覆盖。
- `autoDetectApiKey`（默认 `true`）：配置引用未命中时复用 Models 页绑定。

## 开发

`lib/` 为预构建产物并已提交（由 DeepSeek Harness 集成产出，见各包 README）。重建宿主 bundle：

```sh
cd host && tsc -p tsconfig.json
```

客户端浏览器 bundle 在 DeepSeek Harness monorepo 中构建；见 `client/README.md`。

## License

MIT
