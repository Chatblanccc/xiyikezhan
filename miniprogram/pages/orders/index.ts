import { addToCart } from '../../utils/cart'
import { apiConfigurationError } from '../../config/env'
import {
  cancelRemoteOrder,
  createWechatPrepay,
  invokeWechatPayment,
  isRemoteApiConfigured,
  listRemoteOrders,
  PaymentCancelledError,
  queryOrderAfterPayment,
  remoteOrderToView,
} from '../../utils/api'
import { findOrder, orderViews, updateOrderPayment, updateOrderStatus } from '../../utils/orders'
import type { OrderStatus, OrderView } from '../../utils/types'
import { STORE } from '../../utils/catalog'

interface OrderFilter {
  id: string
  label: string
}

const FILTERS: OrderFilter[] = [
  { id: 'ALL', label: '全部' },
  { id: 'PENDING_PAYMENT', label: '待付款' },
  { id: 'PREPARING', label: '制作中' },
  { id: 'DELIVERING', label: '配送中' },
  { id: 'COMPLETED', label: '已完成' },
]

const REMOTE_PAGE_SIZE = 20

Page({
  data: {
    filters: FILTERS,
    activeFilter: 'ALL',
    allOrders: [] as OrderView[],
    visibleOrders: [] as OrderView[],
    loading: true,
    loadingMore: false,
    remotePage: 1,
    hasMore: false,
    configurationError: '',
  },
  onShow() {
    const tabBar = this.getTabBar()
    if (tabBar) {
      tabBar.setData({ selected: 1 })
    }
    this.refresh()
  },
  async refresh() {
    const configurationError = apiConfigurationError()
    if (configurationError) {
      this.setData({ configurationError, allOrders: [], visibleOrders: [], loading: false })
      return
    }
    this.setData({ configurationError: '' })
    if (isRemoteApiConfigured()) {
      this.setData({ loading: true })
      try {
        const response = await listRemoteOrders(1, REMOTE_PAGE_SIZE)
        const allOrders = response.items.map(remoteOrderToView)
        this.setData({
          allOrders,
          loading: false,
          remotePage: 1,
          hasMore: allOrders.length < response.total,
        })
        this.applyFilter(this.data.activeFilter, allOrders)
      } catch (error) {
        this.setData({ allOrders: [], visibleOrders: [], loading: false })
        wx.showToast({ title: error instanceof Error ? error.message : '订单加载失败', icon: 'none' })
      }
      return
    }
    const allOrders = orderViews()
    this.setData({ allOrders, loading: false })
    this.applyFilter(this.data.activeFilter, allOrders)
  },
  async onReachBottom() {
    if (!isRemoteApiConfigured() || this.data.loading || this.data.loadingMore || !this.data.hasMore) {
      return
    }
    const nextPage = this.data.remotePage + 1
    this.setData({ loadingMore: true })
    try {
      const response = await listRemoteOrders(nextPage, REMOTE_PAGE_SIZE)
      const allOrders = [...this.data.allOrders, ...response.items.map(remoteOrderToView)]
      this.setData({
        allOrders,
        loadingMore: false,
        remotePage: nextPage,
        hasMore: allOrders.length < response.total,
      })
      this.applyFilter(this.data.activeFilter, allOrders)
    } catch (error) {
      this.setData({ loadingMore: false })
      wx.showToast({ title: error instanceof Error ? error.message : '订单加载失败', icon: 'none' })
    }
  },
  selectFilter(event: WechatMiniprogram.BaseEvent) {
    const filter = String(event.currentTarget.dataset.filter)
    this.setData({ activeFilter: filter })
    this.applyFilter(filter, this.data.allOrders)
  },
  applyFilter(filter: string, orders: OrderView[]) {
    let visibleOrders = orders
    if (filter === 'PREPARING') {
      visibleOrders = orders.filter((order) => ['PAID_WAITING_ACCEPTANCE', 'PREPARING', 'READY_FOR_PICKUP', 'READY_FOR_DELIVERY'].includes(order.status))
    } else if (filter !== 'ALL') {
      visibleOrders = orders.filter((order) => order.status === filter)
    }
    this.setData({ visibleOrders })
  },
  openOrder(event: WechatMiniprogram.CustomEvent<{ orderId: string }>) {
    wx.navigateTo({ url: `/pages/order-detail/index?id=${event.detail.orderId}` })
  },
  handleAction(event: WechatMiniprogram.CustomEvent<{ orderId: string; action: string }>) {
    const { orderId, action } = event.detail
    if (action === '继续支付') {
      this.continuePayment(orderId)
      return
    }
    if (action === '取消订单') {
      this.cancelOrder(orderId)
      return
    }
    if (action === '再来一单') {
      this.reorder(orderId)
      return
    }
    if (action === '联系商家') {
      if (STORE.contactPhone) {
        wx.makePhoneCall({ phoneNumber: STORE.contactPhone })
      } else {
        wx.showToast({ title: '商家电话尚未配置', icon: 'none' })
      }
      return
    }
    wx.navigateTo({ url: `/pages/order-detail/index?id=${orderId}` })
  },
  continuePayment(orderId: string) {
    const order = this.data.allOrders.find((item) => item.id === orderId)
    if (!order) {
      return
    }
    if (isRemoteApiConfigured()) {
      this.continueRemotePayment(orderId)
      return
    }
    wx.showModal({
      title: '模拟微信支付',
      content: `隔离环境模拟支付 ${order.payableCents / 100} 元，不会真实扣款。`,
      cancelText: '取消支付',
      confirmText: '确认支付',
      confirmColor: '#173D32',
      success: (result) => {
        updateOrderPayment(orderId, result.confirm ? 'PAID' : 'CANCELLED')
        this.refresh()
        if (result.confirm) {
          wx.navigateTo({ url: `/pages/order-success/index?id=${orderId}` })
        }
      },
    })
  },
  cancelOrder(orderId: string) {
    wx.showModal({
      title: '取消这笔订单？',
      content: '未支付订单取消后不会产生费用。',
      confirmText: '确认取消',
      confirmColor: '#C94A32',
      success: (result) => {
        if (result.confirm) {
          if (isRemoteApiConfigured()) {
            cancelRemoteOrder(orderId)
              .then(() => this.refresh())
              .catch((error: Error) => wx.showToast({ title: error.message, icon: 'none' }))
          } else {
            updateOrderStatus(orderId, 'CLOSED' as OrderStatus)
            this.refresh()
          }
        }
      },
    })
  },
  reorder(orderId: string) {
    const order = isRemoteApiConfigured()
      ? this.data.allOrders.find((item) => item.id === orderId)
      : findOrder(orderId)
    if (!order) {
      return
    }
    order.items.forEach((item) => addToCart(item.productId, item.quantity))
    wx.navigateTo({ url: '/pages/cart/index' })
  },
  async continueRemotePayment(orderId: string) {
    try {
      const prepay = await createWechatPrepay(orderId)
      await invokeWechatPayment(prepay)
      await queryOrderAfterPayment(orderId)
      await this.refresh()
      wx.navigateTo({ url: `/pages/order-detail/index?id=${orderId}` })
    } catch (error) {
      if (error instanceof PaymentCancelledError) {
        wx.showToast({ title: '支付已取消', icon: 'none' })
      } else {
        wx.showToast({ title: error instanceof Error ? error.message : '支付未完成', icon: 'none' })
      }
      await this.refresh()
    }
  },
  browseMenu() {
    wx.switchTab({ url: '/pages/index/index' })
  },
})
