# CloudBase 部署

此目录包含 CloudBase Run 容器和四个定时补偿函数。`cloudbaserc.json` 使用 CloudBase CLI v2 配置格式，环境 ID 与任务凭据通过本机/CI 环境变量注入，不写入仓库。

## 环境隔离

分别创建开发、测试、生产三个 CloudBase 环境，并在各环境执行同一套迁移。不要在环境之间复用数据库、支付证书、JWT 密钥或 `INTERNAL_JOB_TOKEN`。

```powershell
$env:CLOUDBASE_ENV_ID = 'your-dev-env-id'
$env:API_BASE_URL = 'https://your-api.example.com'
$env:INTERNAL_JOB_TOKEN = '<32+ random characters>'
cd cloudbase
tcb framework deploy
tcb fn deploy xiyi-close-expired-orders xiyi-expire-unaccepted-orders xiyi-reconcile-payments xiyi-process-wechat-operations
tcb fn trigger create xiyi-close-expired-orders
tcb fn trigger create xiyi-expire-unaccepted-orders
tcb fn trigger create xiyi-reconcile-payments
tcb fn trigger create xiyi-process-wechat-operations
cd ..
$env:VITE_API_BASE_URL = 'https://your-api.example.com'
$env:VITE_ENABLE_MOCK_FALLBACK = 'false'
pnpm --filter @xiyi/admin build:production
tcb hosting deploy admin/dist / -e $env:CLOUDBASE_ENV_ID
```

CloudBase Run 的运行时密钥应在控制台或 CI 密钥库配置。至少需要 API `.env.example` 中的数据库、顾客/员工 JWT、内部任务和微信支付变量。生产环境必须设置 `NODE_ENV=production` 与 `PAYMENT_PROVIDER=wechat`；API 会拒绝以 mock 支付启动生产实例。

## 订阅消息与发货信息管理

`xiyi-process-wechat-operations` 每分钟发现订单事件，并处理持久化的 `WechatOperation` 任务。任务使用抢占状态、五分钟租约、指数退避、最大尝试次数和死信状态；容器或函数中断后可继续补偿。日志只输出任务 ID、类型、错误码和汇总计数，不包含 openid、手机号、微信响应原文或访问令牌。

任务结果中的 `deadLetterBacklog` 应接入告警。排除配置或微信侧故障后，可使用受 `x-internal-job-token` 保护的 `POST /v1/internal/jobs/wechat-operations/:operationId/requeue` 将单条死信重置为待处理；不要通过直接改库绕过尝试次数与审计线索。

- `WECHAT_SUBSCRIPTION_ENABLED=true` 时，必须把微信公众平台实际选用的模板写入 `WECHAT_SUBSCRIPTION_TEMPLATES_JSON`。JSON 以 `OrderEvent.type` 为键，模板字段名和字段来源均由配置决定；仓库不内置假模板 ID。设置 `requestAtCheckout: true` 的模板会通过公开接口 `GET /v1/wechat/subscription-config` 的 `templateIds` 字段提供给小程序（去重后必须为 1–3 个）；小程序应在结算按钮的用户点击链路中把它们传给 `wx.requestSubscribeMessage` 取得单次订阅授权。
- `WECHAT_SHIPPING_INFO_ENABLED=true` 时，配送订单产生 `ADMIN_DISPATCH` 事件后，会按同城配送、统一发货录入微信发货信息。任务优先使用微信支付 `transaction_id`，尚未取得时使用 `mchid + out_trade_no`，并关联支付人的 openid。
- 开发与测试默认 `WECHAT_OPERATIONS_PROVIDER=mock`，任务可完成为安全 no-op，不访问微信。生产启用任一能力时必须设置 `WECHAT_OPERATIONS_PROVIDER=wechat`；API 启动校验会同时检查 AppID/AppSecret、支付提供方、商户号和模板配置。

## 发布门禁

1. 构建镜像并确认 `/health/live` 与 `/health` 均为 200。
2. 在测试环境执行 `prisma migrate deploy` 和 `prisma db seed`，完成外送、自取、支付通知和退款演练。
3. 生产迁移前备份数据库；发布新容器版本后先灰度流量，再检查错误率和 p95 延迟。
4. 验证三个定时函数日志只包含统计结果，不包含 token、支付通知原文或顾客个人信息。
5. 回滚应用时只回滚容器流量；数据库迁移必须采用向前兼容的 expand/contract 策略，禁止自动回滚已执行迁移。

当前 Dockerfile 在容器启动时运行 `prisma migrate deploy`。Prisma 会串行化迁移，但生产发布仍应保持最小副本为 1，待首个新版本健康后再扩容。
