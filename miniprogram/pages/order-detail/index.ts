import { addressSummary } from '../../utils/addresses'
import { addToCart } from '../../utils/cart'
import {
  cancelRemoteOrder,
  createWechatPrepay,
  getRemoteOrder,
  invokeWechatPayment,
  isRemoteApiConfigured,
  PaymentCancelledError,
  queryOrderAfterPayment,
  remoteOrderToView,
} from '../../utils/api'
import { findOrder, orderView, updateOrderPayment, updateOrderStatus } from '../../utils/orders'
import type { MockOrder, OrderView } from '../../utils/types'
import { STORE } from '../../utils/catalog'

function statusDescription(order: MockOrder): { title: string; description: string } {
  switch (order.status) {
    case 'PENDING_PAYMENT':
      return {
        title: order.paymentState === 'CANCELLED' ? '支付已取消' : '等待支付',
        description: '完成支付后，门店会立即接单制作',
      }
    case 'PAID_WAITING_ACCEPTANCE':
      return { title: '等待商家接单', description: '预计5分钟内确认，超时将自动退款' }
    case 'PREPARING':
      return { title: '正在现蒸', description: `预计${order.estimatedTime}完成` }
    case 'READY_FOR_PICKUP':
      return { title: '可以取餐了', description: `取餐码 ${order.pickupCode || '----'}` }
    case 'READY_FOR_DELIVERY':
      return { title: '等待配送', description: '餐品已打包，正在安排配送' }
    case 'DELIVERING':
      return { title: '正在配送', description: `预计${order.estimatedTime}送达` }
    case 'COMPLETED':
      return { title: '订单已完成', description: order.fulfillmentType === 'DELIVERY' ? '餐品已经送达' : '餐品已经取走' }
    case 'CLOSED':
      return { title: '订单已关闭', description: '本单未产生费用' }
    case 'REFUNDING':
      return { title: '退款处理中', description: '退款将原路退回支付账户' }
    case 'REFUNDED':
      return { title: '退款已完成', description: '款项已原路退回支付账户' }
  }
}

Page({
  data: {
    orderId: '',
    order: undefined as OrderView | undefined,
    statusTitle: '',
    statusDescription: '',
    addressText: '',
    missing: false,
    remoteMode: isRemoteApiConfigured(),
  },
  onLoad(query: Record<string, string | undefined>) {
    this.setData({ orderId: query.id || '' })
    this.refresh()
  },
  onShow() {
    if (this.data.orderId) {
      this.refresh()
    }
  },
  async refresh() {
    if (isRemoteApiConfigured()) {
      try {
        const remoteOrder = await getRemoteOrder(this.data.orderId)
        const view = remoteOrderToView(remoteOrder)
        const status = statusDescription(view)
        this.setData({
          missing: false,
          order: view,
          statusTitle: status.title,
          statusDescription: status.description,
          addressText: remoteOrder.addressText || `${STORE.name}到店自取 · ${STORE.address || '门店地址待运营配置'}`,
        })
      } catch {
        this.setData({ missing: true, order: undefined })
      }
      return
    }
    const rawOrder = findOrder(this.data.orderId)
    if (!rawOrder) {
      this.setData({ missing: true, order: undefined })
      return
    }
    const status = statusDescription(rawOrder)
    this.setData({
      missing: false,
      order: orderView(rawOrder),
      statusTitle: status.title,
      statusDescription: status.description,
      addressText: rawOrder.address ? addressSummary(rawOrder.address) : `${STORE.name}到店自取 · ${STORE.address || ''}`,
    })
  },
  primaryAction() {
    const order = this.data.order
    if (!order) {
      return
    }
    if (order.primaryAction === '继续支付') {
      this.continuePayment(order)
      return
    }
    if (order.primaryAction === '再来一单') {
      order.items.forEach((item) => addToCart(item.productId, item.quantity))
      wx.navigateTo({ url: '/pages/cart/index' })
      return
    }
    wx.showToast({ title: order.statusLabel, icon: 'none' })
  },
  secondaryAction() {
    const order = this.data.order
    if (!order) {
      return
    }
    if (order.secondaryAction === '取消订单') {
      wx.showModal({
        title: '取消这笔订单？',
        content: '未支付订单取消后不会产生费用。',
        confirmText: '确认取消',
        confirmColor: '#C94A32',
        success: (result) => {
          if (result.confirm) {
            if (isRemoteApiConfigured()) {
              cancelRemoteOrder(order.id)
                .then(() => this.refresh())
                .catch((error: Error) => wx.showToast({ title: error.message, icon: 'none' }))
            } else {
              updateOrderStatus(order.id, 'CLOSED')
              this.refresh()
            }
          }
        },
      })
      return
    }
    if (STORE.contactPhone) {
      wx.makePhoneCall({ phoneNumber: STORE.contactPhone })
    } else {
      wx.showToast({ title: '商家电话尚未配置', icon: 'none' })
    }
  },
  continuePayment(order: OrderView) {
    if (isRemoteApiConfigured()) {
      this.continueRemotePayment(order.id)
      return
    }
    wx.showModal({
      title: '模拟微信支付',
      content: `隔离环境模拟支付 ${order.payableText}，不会真实扣款。`,
      cancelText: '取消支付',
      confirmText: '确认支付',
      confirmColor: '#173D32',
      success: (result) => {
        updateOrderPayment(order.id, result.confirm ? 'PAID' : 'CANCELLED')
        if (result.confirm) {
          wx.redirectTo({ url: `/pages/order-success/index?id=${order.id}` })
        } else {
          this.refresh()
        }
      },
    })
  },
  async continueRemotePayment(orderId: string) {
    try {
      const prepay = await createWechatPrepay(orderId)
      await invokeWechatPayment(prepay)
      await queryOrderAfterPayment(orderId)
      await this.refresh()
    } catch (error) {
      if (error instanceof PaymentCancelledError) {
        wx.showToast({ title: '支付已取消', icon: 'none' })
      } else {
        wx.showToast({ title: error instanceof Error ? error.message : '支付未完成', icon: 'none' })
      }
      await this.refresh()
    }
  },
  callCourier() {
    const phone = this.data.order?.courierPhone
    if (phone) {
      wx.makePhoneCall({ phoneNumber: phone })
    } else {
      wx.showToast({ title: '配送员电话暂不可用', icon: 'none' })
    }
  },
  browseOrders() {
    wx.switchTab({ url: '/pages/orders/index' })
  },
})
