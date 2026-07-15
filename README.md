# 希夷客栈

希夷客栈是一个原生微信小程序交易系统，包含顾客端小程序、CloudBase 托管 API、MySQL 数据模型和浏览器运营后台。

## 目录

- `miniprogram/`：原生微信小程序（TypeScript、WXML、Less）
- `admin/`：React + Vite + Ant Design 运营后台
- `services/api/`：NestJS 模块化交易 API 与 Prisma 数据模型
- `packages/contracts/`：跨端接口与领域类型
- `packages/domain/`：定价与订单状态机纯函数
- `cloudbase/`：CloudBase 环境、定时任务与部署配置
- `design/`：Pencil 设计源与开发期图片素材

## 本地开发

1. 安装 Node.js 22 和 pnpm。
2. 可选运行 `docker compose -f compose.dev.yml up -d` 启动本地 MySQL。
3. 复制 `services/api/.env.example` 为 `services/api/.env`，不要提交真实密钥。
4. 运行 `pnpm install && pnpm prisma:generate`。
5. 首次启动数据库时运行 `pnpm prisma:migrate`，随后执行 `pnpm --filter @xiyi/api prisma:seed`。
6. 分别运行 `pnpm dev:api` 和 `pnpm dev:admin`；小程序使用微信开发者工具打开仓库根目录。
7. 提交前运行 `pnpm check` 完成类型、测试、构建和小程序包体积检查。

## 视觉验收

设计稿的 8 屏对照方法、允许偏差和本轮结论见 [视觉 QA 记录](design-qa.md)。在微信开发者工具中按约定文件名保存 8 张窗口截图到 `design/qa-captures/` 后，运行 `node scripts/build-design-qa-comparisons.mjs` 可重新生成同尺寸并排对照图。

默认 `PAYMENT_PROVIDER=mock`，没有真实商户资源时仍可完成开发和自动化测试；生产环境会拒绝启用模拟支付。

系统边界与交易不变量见 [架构说明](docs/architecture.md)，正式发布按 [上线清单](docs/release-checklist.md) 验收。安全问题处理与凭据约束见 [安全策略](SECURITY.md)。

`project.config.json` 仅保留本地开发者工具当前可用的测试 AppID。正式 AppID 及对应主体权限仍是发布门禁；发布前由发布负责人在受控环境中确认，并按上线清单复核合法域名、隐私声明与支付配置。
