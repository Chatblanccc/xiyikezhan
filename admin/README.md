# 希夷客栈运营后台

React + Vite + TypeScript + Ant Design 的门店运营后台。默认使用内置 mock，可独立体验接单、制作、配送、库存和门店配置流程。

常规 `pnpm build` 使用 `preview` 模式，允许隔离演示数据。正式部署必须运行 `pnpm build:production`，并提供 HTTPS `VITE_API_BASE_URL`、设置 `VITE_ENABLE_MOCK_FALLBACK=false`；缺少任一项时构建会直接失败。

```bash
pnpm --filter @xiyi/admin dev
pnpm --filter @xiyi/admin test
pnpm --filter @xiyi/admin build
```

复制 `.env.example` 为 `.env.local` 并配置 `VITE_API_BASE_URL` 后切换到真实 API。生产环境应关闭 `VITE_ENABLE_MOCK_FALLBACK`，身份认证由服务端会话或网关接管。
