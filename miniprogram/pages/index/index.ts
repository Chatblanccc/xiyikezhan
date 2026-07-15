import { CATALOG, CATEGORIES, replaceCatalog, STORE, STORE_ID } from '../../utils/catalog'
import { apiConfigurationError } from '../../config/env'
import { fetchCatalog, isRemoteApiConfigured } from '../../utils/api'
import { addToCart, cartItemCount, cartQuantityMap, quoteCart } from '../../utils/cart'
import { formatMoney } from '../../utils/format'
import type { CatalogProduct, FulfillmentType } from '../../utils/types'

interface HomeProduct extends CatalogProduct {
  cartQuantity: number
}

Page({
  data: {
    categories: CATEGORIES,
    store: STORE,
    storeCanOrder: STORE.isOpen && STORE.acceptingOrders,
    storeStatusText: STORE.isOpen && STORE.acceptingOrders ? '营业中' : '暂停接单',
    products: [] as HomeProduct[],
    selectedCategory: 'hot',
    searchText: '',
    fulfillmentType: 'DELIVERY' as FulfillmentType,
    quantityMap: {} as Record<string, number>,
    cartCount: 0,
    cartTotalText: '¥0',
    cartHint: '配送费另计',
    productScrollTop: 0,
    loading: true,
    error: false,
    errorTitle: '菜单暂时走丢了',
    errorDescription: '请检查网络后再试一次',
    errorActionText: '重新加载',
  },
  onLoad() {
    this.loadCatalog()
  },
  async loadCatalog() {
    this.setData({ loading: true, error: false })
    const configurationError = apiConfigurationError()
    if (configurationError) {
      this.setData({
        loading: false,
        error: true,
        errorTitle: '交易服务尚未开放',
        errorDescription: configurationError,
        errorActionText: '',
      })
      return
    }
    if (!isRemoteApiConfigured()) {
      this.refreshProducts('hot', '')
      setTimeout(() => this.setData({ loading: false }), 220)
      return
    }
    try {
      const catalog = await fetchCatalog(STORE_ID)
      replaceCatalog(catalog.store, catalog.categories, catalog.products)
      const storeCanOrder = STORE.isOpen && STORE.acceptingOrders
      this.setData({
        categories: CATEGORIES,
        store: STORE,
        storeCanOrder,
        storeStatusText: storeCanOrder ? '营业中' : '暂停接单',
        loading: false,
      })
      this.refreshProducts(this.data.selectedCategory, this.data.searchText)
    } catch {
      this.setData({
        loading: false,
        error: true,
        errorTitle: '菜单暂时走丢了',
        errorDescription: '请检查网络后再试一次',
        errorActionText: '重新加载',
      })
    }
  },
  onShow() {
    const tabBar = this.getTabBar()
    if (tabBar) {
      tabBar.setData({ selected: 0 })
    }
    this.refreshCart()
  },
  refreshProducts(categoryId: string, query: string) {
    const normalized = query.trim().toLowerCase()
    const quantities = cartQuantityMap()
    const products = CATALOG.filter((product) => {
      const categoryMatches = categoryId === 'hot' ? product.featured : product.categoryId === categoryId
      const searchMatches = !normalized
        || product.name.toLowerCase().includes(normalized)
        || product.tagline.toLowerCase().includes(normalized)
      return categoryMatches && searchMatches
    }).map((product) => ({ ...product, cartQuantity: quantities[product.id] || 0 }))
    this.setData({ products })
  },
  refreshCart() {
    const quote = quoteCart(this.data.fulfillmentType, false)
    const remaining = Math.max(0, 2500 - quote.itemTotalCents)
    const quantityMap = cartQuantityMap()
    this.setData({
      quantityMap,
      products: this.data.products.map((product) => ({ ...product, cartQuantity: quantityMap[product.id] || 0 })),
      cartCount: cartItemCount(),
      cartTotalText: formatMoney(quote.itemTotalCents),
      cartHint: remaining > 0 ? `再加购${formatMoney(remaining)}享满减` : '已享门店满减',
    })
  },
  selectCategory(event: WechatMiniprogram.BaseEvent) {
    const categoryId = String(event.currentTarget.dataset.id)
    this.setData({ selectedCategory: categoryId })
    this.refreshProducts(categoryId, this.data.searchText)
  },
  onSearchInput(event: WechatMiniprogram.Input) {
    const searchText = event.detail.value
    this.setData({ searchText })
    this.refreshProducts(this.data.selectedCategory, searchText)
  },
  clearSearch() {
    this.setData({ searchText: '' })
    this.refreshProducts(this.data.selectedCategory, '')
  },
  switchFulfillment(event: WechatMiniprogram.BaseEvent) {
    const fulfillmentType = String(event.currentTarget.dataset.type) as FulfillmentType
    this.setData({ fulfillmentType })
    this.refreshCart()
  },
  addProduct(event: WechatMiniprogram.CustomEvent<{ productId: string }>) {
    if (!this.data.storeCanOrder) {
      wx.showToast({ title: '门店当前暂停接单', icon: 'none' })
      return
    }
    addToCart(event.detail.productId)
    this.refreshCart()
    wx.showToast({ title: '已加入购物车', icon: 'success', duration: 900 })
  },
  openProduct(event: WechatMiniprogram.CustomEvent<{ productId: string }>) {
    wx.navigateTo({ url: `/pages/product/detail?id=${event.detail.productId}` })
  },
  openCart() {
    if (this.data.cartCount === 0) {
      wx.showToast({ title: '先挑几样现蒸点心吧', icon: 'none' })
      return
    }
    wx.navigateTo({ url: '/pages/cart/index' })
  },
  scrollToMenu() {
    this.setData({ productScrollTop: 0 })
  },
  retry() {
    this.loadCatalog()
  },
})
