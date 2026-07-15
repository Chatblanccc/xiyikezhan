import {
  addToCart,
  cartViewLines,
  quoteCart,
  recommendedProducts,
  removeCartProducts,
  setAllCartSelected,
  setCartQuantity,
  setCartSelected,
} from '../../utils/cart'
import { apiConfigurationError } from '../../config/env'
import { addressSummary, selectedAddress } from '../../utils/addresses'
import { STORE } from '../../utils/catalog'
import type { CartViewLine, CatalogProduct, Quote } from '../../utils/types'

const EMPTY_QUOTE: Quote = {
  itemTotalCents: 0,
  packagingFeeCents: 0,
  deliveryFeeCents: 0,
  discountCents: 0,
  payableCents: 0,
  itemTotalText: '¥0',
  packagingFeeText: '¥0',
  deliveryFeeText: '¥0',
  discountText: '¥0',
  payableText: '¥0',
}

Page({
  data: {
    lines: [] as CartViewLine[],
    recommendations: [] as CatalogProduct[],
    quote: EMPTY_QUOTE,
    allSelected: false,
    selectedCount: 0,
    editing: false,
    store: STORE,
    storeCanOrder: STORE.isOpen && STORE.acceptingOrders,
    deliverySummary: '结算时填写配送地址',
  },
  onShow() {
    this.refresh()
  },
  refresh() {
    const lines = cartViewLines()
    const selectedCount = lines.filter((line) => line.selected).length
    const address = selectedAddress()
    this.setData({
      lines,
      recommendations: recommendedProducts(),
      quote: quoteCart('DELIVERY'),
      allSelected: lines.length > 0 && selectedCount === lines.length,
      selectedCount,
      store: STORE,
      storeCanOrder: STORE.isOpen && STORE.acceptingOrders,
      deliverySummary: address ? `送至 ${addressSummary(address)}` : '结算时填写配送地址',
    })
  },
  toggleEditing() {
    this.setData({ editing: !this.data.editing })
  },
  toggleItem(event: WechatMiniprogram.BaseEvent) {
    const productId = String(event.currentTarget.dataset.id)
    const line = this.data.lines.find((item) => item.productId === productId)
    if (!line) {
      return
    }
    setCartSelected(productId, !line.selected)
    this.refresh()
  },
  toggleAll() {
    setAllCartSelected(!this.data.allSelected)
    this.refresh()
  },
  changeQuantity(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    const productId = String(event.currentTarget.dataset.id)
    setCartQuantity(productId, event.detail.value)
    this.refresh()
  },
  addRecommendation(event: WechatMiniprogram.CustomEvent<{ productId: string }>) {
    if (!this.data.storeCanOrder) {
      wx.showToast({ title: '门店当前暂停接单', icon: 'none' })
      return
    }
    addToCart(event.detail.productId)
    this.refresh()
    wx.showToast({ title: '已加入购物车', icon: 'success', duration: 900 })
  },
  openProduct(event: WechatMiniprogram.CustomEvent<{ productId: string }>) {
    wx.navigateTo({ url: `/pages/product/detail?id=${event.detail.productId}` })
  },
  removeSelected() {
    const selectedIds = this.data.lines.filter((line) => line.selected).map((line) => line.productId)
    if (selectedIds.length === 0) {
      wx.showToast({ title: '请先选择要删除的商品', icon: 'none' })
      return
    }
    wx.showModal({
      title: '移除所选商品？',
      content: '移除后可以重新从菜单加购。',
      confirmText: '移除',
      confirmColor: '#C94A32',
      success: (result) => {
        if (result.confirm) {
          removeCartProducts(selectedIds)
          this.refresh()
        }
      },
    })
  },
  checkout() {
    const configurationError = apiConfigurationError()
    if (configurationError) {
      wx.showModal({ title: '交易服务未配置', content: configurationError, showCancel: false })
      return
    }
    if (this.data.selectedCount === 0) {
      wx.showToast({ title: '请选择要结算的商品', icon: 'none' })
      return
    }
    if (!this.data.storeCanOrder) {
      wx.showToast({ title: '门店当前暂停接单', icon: 'none' })
      return
    }
    wx.navigateTo({ url: '/pages/checkout/index' })
  },
  backToMenu() {
    wx.switchTab({ url: '/pages/index/index' })
  },
})
