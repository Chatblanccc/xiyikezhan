import { CATALOG, findProduct, STORE } from '../../utils/catalog'
import { addToCart } from '../../utils/cart'
import { formatMoney } from '../../utils/format'
import type { CatalogProduct } from '../../utils/types'

Page({
  data: {
    product: CATALOG[0] as CatalogProduct,
    quantity: 1,
    totalText: CATALOG[0].priceText,
    loading: true,
    notFound: false,
    storeCanOrder: STORE.isOpen && STORE.acceptingOrders,
  },
  onLoad(query: Record<string, string | undefined>) {
    const product = findProduct(query.id || '')
    if (!product) {
      this.setData({ loading: false, notFound: true })
      return
    }
    this.setData({ product, totalText: product.priceText })
    setTimeout(() => this.setData({ loading: false }), 180)
  },
  onQuantityChange(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    const quantity = event.detail.value
    this.setData({
      quantity,
      totalText: formatMoney(this.data.product.priceCents * quantity),
    })
  },
  addToCart() {
    if (!this.data.storeCanOrder) {
      wx.showToast({ title: '门店当前暂停接单', icon: 'none' })
      return
    }
    if (this.data.product.soldOut) {
      wx.showToast({ title: '今日已售罄', icon: 'none' })
      return
    }
    addToCart(this.data.product.id, this.data.quantity)
    wx.showModal({
      title: '已放入购物车',
      content: `${this.data.product.name} × ${this.data.quantity}`,
      cancelText: '继续点餐',
      confirmText: '去购物车',
      success: (result) => {
        if (result.confirm) {
          wx.navigateTo({ url: '/pages/cart/index' })
        }
      },
    })
  },
  backToMenu() {
    wx.switchTab({ url: '/pages/index/index' })
  },
})
