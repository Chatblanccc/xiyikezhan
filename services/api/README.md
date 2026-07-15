# 希夷客栈交易 API

NestJS 模块化单体，供原生微信小程序、运营后台与 CloudBase 定时函数使用。MySQL 是交易事实源；金额统一使用整数分，订单和商品行均保存不可变快照。

## 本地启动

```powershell
Copy-Item .env.example .env
# 填写 DATABASE_URL 和 3 个不同的 32+ 位随机密钥
pnpm prisma:generate
pnpm prisma:migrate
$env:SEED_ADMIN_PASSWORD = '<12+ character local password>'
pnpm prisma:seed
pnpm dev
```

- API 文档：`http://localhost:3000/docs`
- OpenAPI JSON：`http://localhost:3000/docs-json`
- 静态导出：`pnpm openapi:generate`
- 存活检查：`GET /health/live`
- 就绪检查：`GET /health`

## 安全边界

- `POST /v1/auth/wechat` 用 `wx.login` code 换取顾客 JWT；只有 `ALLOW_DEV_AUTH=true` 时允许 `dev_*` code。
- `POST /v1/auth/wechat-phone` 消费一次性手机号 code，真实号码仅存服务端；后台订单详情按权限提供履约电话。
- `DELETE /v1/customers/me` 在没有未完成订单/退款时匿名化账号并递增 tokenVersion，使旧 JWT 立即失效。
- 后台账号由 `POST /v1/admin/auth/login` 登录。只有管理员可退款、管理员工、门店系统配置和配送区域。
- 创建订单必须带 `Idempotency-Key`；同一顾客复用 key 但改变 body 会返回冲突。
- 内部任务端点要求 `x-internal-job-token`，不会对公网调用者放行。
- `PAYMENT_PROVIDER=mock` 在 `NODE_ENV=production` 时会令进程启动失败。
- 生产环境同样拒绝 `ALLOW_DEV_AUTH=true`、通配/localhost/HTTP CORS；API 设置安全响应头并对登录、手机号、退款、回调和全局流量分级限流。多副本上线还应在 CloudBase 网关配置共享限流/WAF。

## 交易不变量

- 报价只读取服务端 SKU 价格、今日库存、门店满减和配送区；客户端金额不会入账。
- 创建订单在同一数据库事务内消费报价、条件扣减 `remainingQuantity`、增加 `reservedQuantity` 并生成订单快照。
- 报价与订单固化 `Asia/Shanghai` 业务日期，预留、释放、退款和核销始终操作同一日库存；后台改库存使用 version CAS 防止覆盖并发预留。
- 未支付关闭、整单退款会释放预留；订单完成会把预留转为已售。
- 支付通知先验签再处理，重复通知幂等；订单关闭后出现迟到支付会自动全额退款。
- 定时任务每批最多处理 100 条，可安全重复执行，避免一次函数超时形成更大故障面。

## 微信订阅与发货副作用

- 小程序通过公开的 `GET /v1/wechat/subscription-config` 读取 `{ enabled, templateIds }`。`templateIds` 只包含 `WECHAT_SUBSCRIPTION_TEMPLATES_JSON` 中标记 `requestAtCheckout: true` 的真实模板 ID，供结算按钮的用户点击链路调用 `wx.requestSubscribeMessage`。
- 每次 CloudBase `process-wechat-operations` 任务运行时，会扫描配置中同名的 `OrderEvent.type` 并按 `subscription:<eventId>` 创建订阅消息任务；`ADMIN_DISPATCH` 外送事件按 `shipping:<eventId>` 创建同城配送发货任务。唯一键与状态抢占确保并发发现/处理不会重复认领。
- 任务持久化尝试次数、下次重试时间、租约、成功和死信时间，按指数退避重试。内部端点 `POST /v1/internal/jobs/wechat-operations/:operationId/requeue` 可在排障后重放单条死信。
- 微信 API 客户端仅记录经过白名单化的错误码，绝不记录 openid、手机号、访问令牌、AppSecret 或微信响应原文。提供方返回成功但任务落库前进程退出时，语义为至少一次；发货使用相同微信订单键重放，订阅消息应依赖微信的一次性授权约束。

接口字段和发货载荷分别对齐微信官方的[订阅消息发送接口](https://developers.weixin.qq.com/miniprogram/dev/OpenApiDoc/mp-message-management/subscribe-message/sendMessage.html)与[小程序发货信息管理](https://developers.weixin.qq.com/miniprogram/dev/platform-capabilities/business-capabilities/order-shipping/order-shipping.html)。

正式发布前需用 CloudBase 测试环境完成并发库存、真实微信支付/退款、重复通知、迟到支付和数据库备份恢复演练。
