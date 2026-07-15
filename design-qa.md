# 希夷客栈视觉 QA

## 基准与方法

- 设计源：`design/xiyi.pen`。
- 设计导出：`design/reference-screens/`，共 8 张 430 × 932 基准图。
- 实现环境：微信开发者工具 Stable v2.01.2510290，iPhone 12/13 模拟器。
- 对照方式：同一业务状态下，将设计图和实现截图统一到 430 × 932；`node scripts/build-design-qa-comparisons.mjs` 生成“左侧设计 / 右侧实现”的并排图。
- 临时截图与对照图位于被 Git 忽略的 `design/qa-captures/`，不会进入小程序包或生产仓库历史。

| 屏幕 | 设计导出 | 实现路由 | 验收结果 |
| --- | --- | --- | --- |
| 首页 | `h7DmEN.png` | `pages/index/index` | 通过 |
| 商品详情 | `N1ljSl.png` | `pages/product/detail` | 通过 |
| 购物车 | `oqt8u.png` | `pages/cart/index` | 通过 |
| 确认订单 | `dBaro.png` | `pages/checkout/index` | 通过 |
| 下单成功 | `Yomfi.png` | `pages/order-success/index` | 通过 |
| 订单列表 | `hK3uq.png` | `pages/orders/index` | 通过 |
| 订单详情 | `iPFDt.png` | `pages/order-detail/index` | 通过 |
| 我的 | `n4ZMt.png` | `pages/profile/index` | 通过 |

## 已修复差异

- 修正原生 `button` 默认最小宽度导致的圆形加购、步进器、返回键和底部主按钮变形。
- 修正购物车选择区、确认订单地址区、订单五段筛选、个人资料操作区的宽度和对齐。
- 修正首页分类、活动 CTA、购物车结算条与底部三栏导航的层级和安全区间距。
- 清除页面与组件 Less 中微信小程序不支持的标签、ID 和属性选择器；全局基础选择器仅保留在 `app.less`。
- 复核弱色正文、价格、状态徽标和禁用态，正文使用加深后的文本 token，金色仅承担装饰和次级信息。

## 经产品规则确认的设计偏差

- Tab Bar 固定为“首页 / 订单 / 我的”，不保留没有页面支撑的会员 Tab。
- 商品按单个计价，详情页不显示 `2/4/6 个`包装规格；数量就是购买个数。
- 确认订单提供外送/自取切换，只保留一处餐具选项，不展示号码保护。
- 订单详情使用事件时间线和预计送达，不模拟实时骑手地图。
- “我的”仅展示已实现的资料、地址、客服、协议、隐私和注销能力，不展示虚构积分、等级或空入口。

## 当前结论与发布前复验

本轮 8 屏同尺寸对照中未发现遗留的 P0、P1 或 P2 视觉差异；小程序重新编译后页面可渲染，组件选择器告警已清除。正式发布前仍须在真实 Android/iOS 设备上覆盖 320–430 逻辑像素宽度、不同安全区、大字体、弱网、售罄、停业、价格变化、库存不足、支付取消/失败、退款和配送异常状态，并将结果纳入发布验收记录。

## 2026-07-16 滚动与按钮回归

### 对照证据

- Source visual truth：用户问题截图 `C:/Users/CHATBL~1/AppData/Local/Temp/codex-clipboard-acef28a2-04a0-4f08-8436-6a759be79354.png`、`C:/Users/CHATBL~1/AppData/Local/Temp/codex-clipboard-2ab17e8e-fb38-4d90-913a-9f64173e9047.png`，以及 `design/reference-screens/hK3uq.png`。
- Implementation screenshot：`design/qa-captures/window-layout-home-before.jpg`、`window-layout-home-scrolled.jpg`、`window-layout-orders-before.jpg`、`window-layout-orders-scrolled.jpg`、`window-layout-profile-centered.jpg`。
- Viewport：微信开发者工具 Stable v2.01.2510290，iPhone 15 Pro 模拟器；窗口截图 1250 × 1000，设备区域约 362 × 785。
- State：首页购物车 3 件并将商品区滚至末项；订单页“全部”状态从列表顶部滚至末尾；“我的”页为默认资料状态。
- Full-view comparison：`design/qa-captures/compare-layout-home-scroll.png`、`compare-layout-orders-scroll.png`、`compare-layout-profile-button.png`。
- Focused region comparison：`design/qa-captures/focus-layout-home-tabbar.png`、`focus-layout-profile-button.png`。底部层级和小尺寸按钮文字无法仅靠全屏缩略图准确判断，因此保留了局部放大证据。

### 比较历史与修复

- [P1] 首页整页滚动及内容侵入 Tab Bar：首轮问题截图中商品卡进入购物车条和 Tab Bar 区域。修复为固定 100vh 外壳、页面禁用滚动、商品列表独立 `scroll-view`；购物车存在时为列表增加末尾空间，Tab Bar 层级提升至 1000。复验时滚动商品列表，导航、门店信息、主视觉、履约切换、搜索和分类栏坐标均未变化，最后一张商品卡可停在购物车条上方。
- [P1] 订单页整页滚动：修复为固定导航和状态筛选，仅订单内容独立滚动，并将原触底分页绑定迁移到该滚动容器。复验前后“我的订单”和五段筛选坐标不变，订单末项及说明条完整停在 Tab Bar 上方。
- [P2] “编辑资料”文字偏左：为按钮补齐 `justify-content: center` 与 `text-align: center`。局部复验显示文字横向、纵向均处于框体中央。
- [P2] 订单复验时发现状态徽标首次渲染会收到空属性并产生组件告警：绑定增加空字符串与 `muted` 回退；重新编译并进入订单页后该组件告警不再出现。

### 必检表面

- Fonts and typography：字体族、字号、字重和行高保持原设计；仅修正按钮文字对齐。
- Spacing and layout rhythm：固定头部、列表可用高度、购物车条、Tab Bar 与安全区间距通过滚动前后截图复核。
- Colors and visual tokens：米白、墨绿、朱红、线框和弱色 token 未发生漂移。
- Image quality and asset fidelity：主视觉、商品图、头像和图标未替换、拉伸或降质。
- Copy and content：业务文案、订单状态和导航名称未改变。

### 交互与控制台

- 已验证商品列表独立滚动、首页“去尝鲜”回到商品区顶部、三栏 Tab 切换、订单列表独立滚动和订单触底区域。
- 重新编译后页面可渲染；清空控制台并进入订单页后无应用错误或状态徽标属性告警。开发者工具自身的自动热重载提示不计为应用告警。

final result: passed
