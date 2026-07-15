import { findOrder, orderView } from '../../utils/orders'
import { getRemoteOrder, isRemoteApiConfigured, remoteOrderToView } from '../../utils/api'
import type { OrderView } from '../../utils/types'

Page({
  data: {
    order: undefined as OrderView | undefined,
    missing: false,
  },
  async onLoad(query: Record<string, string | undefined>) {
    const orderId = query.id || ''
    if (isRemoteApiConfigured()) {
      try {
        const remoteOrder = await getRemoteOrder(orderId)
        this.setData({ order: remoteOrderToView(remoteOrder), missing: false })
      } catch {
        this.setData({ order: undefined, missing: true })
      }
      return
    }
    const order = findOrder(orderId)
    this.setData({ order: order ? orderView(order) : undefined, missing: !order })
  },
  viewOrder() {
    if (!this.data.order) {
      return
    }
    wx.redirectTo({ url: `/pages/order-detail/index?id=${this.data.order.id}` })
  },
  backHome() {
    wx.switchTab({ url: '/pages/index/index' })
  },
  browseOrders() {
    wx.switchTab({ url: '/pages/orders/index' })
  },
})
