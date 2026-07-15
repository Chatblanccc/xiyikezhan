import { addressSummary, selectedAddress } from '../../utils/addresses'
import { apiConfigurationError } from '../../config/env'
import { PHONE_MASKED_STORAGE_KEY } from '../../utils/account'
import { cartViewLines, quoteCart, removeCartProducts } from '../../utils/cart'
import {
  ApiRequestError,
  bindWechatPhone,
  createIdempotencyKey,
  createRemoteOrder,
  createRemoteQuote,
  createWechatPrepay,
  getWechatSubscriptionConfig,
  invokeWechatPayment,
  isRemoteApiConfigured,
  PaymentCancelledError,
  queryOrderAfterPayment,
  remoteQuoteToQuote,
  requestWechatOrderSubscription,
} from '../../utils/api'
import { STORE, STORE_ID } from '../../utils/catalog'
import { createOrder, updateOrderPayment } from '../../utils/orders'
import type { Address, CartViewLine, FulfillmentType, Quote } from '../../utils/types'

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
    quote: EMPTY_QUOTE,
    fulfillmentType: 'DELIVERY' as FulfillmentType,
    address: undefined as Address | undefined,
    addressText: '',
    addressValid: true,
    utensils: '无需餐具',
    note: '',
    submitting: false,
    paymentCancelled: false,
    createdOrderId: '',
    remoteMode: isRemoteApiConfigured(),
    store: STORE,
    apiConfigError: apiConfigurationError(),
    remoteQuoteId: '',
    idempotencyKey: '',
    quoteLoading: false,
    quoteError: '',
    paymentStateTitle: '支付已取消',
    paymentStateDescription: '订单已为你保留，可以继续支付或稍后前往订单页处理。',
    paymentActionText: '继续支付',
    paymentActionMode: 'RETRY',
    pickupContactName: '',
    pickupContactPhone: '',
    pickupPhoneMasked: '',
    bindingPhone: false,
    pickupContactValid: false,
    subscriptionTemplateIds: [] as string[],
    subscriptionPrompted: false,
  },
  onShow() {
    this.loadSubscriptionConfig()
    this.loadCheckout()
  },
  async loadSubscriptionConfig() {
    if (!this.data.remoteMode || this.data.subscriptionTemplateIds.length > 0) {
      return
    }
    try {
      const config = await getWechatSubscriptionConfig()
      this.setData({
        subscriptionTemplateIds: config.enabled ? config.templateIds.slice(0, 3) : [],
      })
    } catch {
      // Subscription consent is optional; checkout remains available if configuration cannot be loaded.
    }
  },
  async loadCheckout() {
    const address = selectedAddress()
    const lines = cartViewLines().filter((line) => line.selected)
    const addressValid = !address || Boolean(
      address.contactName.trim()
      && /^1\d{10}$/.test(address.phone)
      && address.province.trim()
      && address.city.trim()
      && address.district.trim()
      && address.detail.trim(),
    )
    const pickupPhoneMasked = String(wx.getStorageSync(PHONE_MASKED_STORAGE_KEY) || '')
    this.setData({
      address,
      addressText: address ? addressSummary(address) : '',
      addressValid,
      lines,
      pickupPhoneMasked,
      pickupContactValid: Boolean(this.data.pickupContactName.trim())
        && (Boolean(pickupPhoneMasked) || /^1\d{10}$/.test(this.data.pickupContactPhone)),
    })
    await this.refreshQuote(lines, address, this.data.fulfillmentType)
  },
  async refreshQuote(lines: CartViewLine[], address: Address | undefined, fulfillmentType: FulfillmentType) {
    const configurationError = apiConfigurationError()
    if (configurationError) {
      this.setData({ quote: EMPTY_QUOTE, quoteLoading: false, quoteError: configurationError, apiConfigError: configurationError })
      return
    }
    if (!this.data.remoteMode) {
      this.setData({ quote: quoteCart(fulfillmentType), quoteLoading: false, quoteError: '' })
      return
    }
    if (lines.length === 0 || (fulfillmentType === 'DELIVERY' && !address)) {
      this.setData({ quote: EMPTY_QUOTE, remoteQuoteId: '', quoteLoading: false })
      return
    }
    this.setData({ quoteLoading: true, quoteError: '', remoteQuoteId: '' })
    try {
      const remoteQuote = await createRemoteQuote(
        STORE_ID,
        fulfillmentType,
        lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
        fulfillmentType === 'DELIVERY' ? address : undefined,
      )
      this.setData({
        quote: remoteQuoteToQuote(remoteQuote),
        remoteQuoteId: remoteQuote.id,
        idempotencyKey: createIdempotencyKey(),
        quoteLoading: false,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : '服务端报价失败，请稍后再试'
      this.setData({ quote: EMPTY_QUOTE, quoteLoading: false, quoteError: message })
    }
  },
  async switchFulfillment(event: WechatMiniprogram.BaseEvent) {
    const fulfillmentType = String(event.currentTarget.dataset.type) as FulfillmentType
    this.setData({
      fulfillmentType,
      paymentCancelled: false,
    })
    await this.refreshQuote(this.data.lines, this.data.address, fulfillmentType)
  },
  openAddresses() {
    wx.navigateTo({ url: '/pages/addresses/index?mode=select' })
  },
  selectUtensils() {
    wx.showActionSheet({
      itemList: ['无需餐具', '1份餐具', '按人数提供'],
      success: (result) => {
        const values = ['无需餐具', '1份餐具', '按人数提供']
        this.setData({ utensils: values[result.tapIndex] })
      },
    })
  },
  onNoteInput(event: WechatMiniprogram.Input) {
    this.setData({ note: event.detail.value.slice(0, 80) })
  },
  onPickupContactInput(event: WechatMiniprogram.Input) {
    const field = String(event.currentTarget.dataset.field)
    const value = event.detail.value
    const pickupContactName = field === 'name' ? value : this.data.pickupContactName
    const pickupContactPhone = field === 'phone' ? value : this.data.pickupContactPhone
    this.setData({
      pickupContactName,
      pickupContactPhone,
      pickupContactValid: Boolean(pickupContactName.trim())
        && (Boolean(this.data.pickupPhoneMasked) || /^1\d{10}$/.test(pickupContactPhone)),
    })
  },
  async onGetPhoneNumber(event: WechatMiniprogram.CustomEvent<{ code?: string; errMsg?: string }>) {
    const code = event.detail.code
    if (!code) {
      wx.showToast({ title: '未授权手机号，可继续手动填写', icon: 'none' })
      return
    }
    this.setData({ bindingPhone: true })
    try {
      const result = await bindWechatPhone(code)
      wx.setStorageSync(PHONE_MASKED_STORAGE_KEY, result.phoneMasked)
      this.setData({
        pickupPhoneMasked: result.phoneMasked,
        pickupContactPhone: '',
        pickupContactValid: Boolean(this.data.pickupContactName.trim()),
        bindingPhone: false,
      })
      wx.showToast({ title: '手机号已绑定', icon: 'success' })
    } catch (error) {
      const message = error instanceof Error ? error.message : '手机号绑定失败，请手动填写'
      this.setData({ bindingPhone: false })
      wx.showModal({ title: '手机号未绑定', content: message, showCancel: false })
    }
  },
  openPrivacy() {
    wx.navigateTo({ url: '/pages/privacy/index' })
  },
  submitOrder() {
    if (this.data.submitting) {
      return
    }
    if (this.data.apiConfigError) {
      wx.showModal({ title: '交易服务未配置', content: this.data.apiConfigError, showCancel: false })
      return
    }
    if (this.data.lines.length === 0) {
      wx.showToast({ title: '购物车中没有可结算商品', icon: 'none' })
      return
    }
    if (this.data.fulfillmentType === 'DELIVERY' && !this.data.address) {
      wx.showToast({ title: '请先填写配送地址', icon: 'none' })
      this.openAddresses()
      return
    }
    if (this.data.fulfillmentType === 'DELIVERY' && !this.data.addressValid) {
      wx.showToast({ title: '请完善联系人与详细地址', icon: 'none' })
      return
    }
    if (this.data.fulfillmentType === 'PICKUP' && !this.data.pickupContactValid) {
      wx.showToast({ title: '请填写取餐人，并授权或填写有效手机号', icon: 'none' })
      return
    }
    if (this.data.remoteMode) {
      if (!this.data.subscriptionPrompted && this.data.subscriptionTemplateIds.length > 0) {
        // Keep this call in the synchronous user-tap stack as required by WeChat.
        this.setData({ subscriptionPrompted: true })
        requestWechatOrderSubscription(this.data.subscriptionTemplateIds)
      }
      this.submitRemoteOrder()
      return
    }
    this.setData({ submitting: true, paymentCancelled: false })
    const order = createOrder(
      this.data.lines,
      this.data.quote,
      this.data.fulfillmentType,
      this.data.utensils,
      this.data.note,
    )
    removeCartProducts(this.data.lines.map((line) => line.productId))
    this.setData({ createdOrderId: order.id })
    this.requestMockPayment(order.id)
  },
  retryPayment() {
    if (!this.data.createdOrderId) {
      return
    }
    if (this.data.paymentActionMode === 'VIEW_ORDER') {
      wx.redirectTo({ url: `/pages/order-detail/index?id=${this.data.createdOrderId}` })
      return
    }
    if (this.data.remoteMode) {
      this.setData({ submitting: true, paymentCancelled: false })
      this.requestRemotePayment(this.data.createdOrderId)
      return
    }
    this.setData({ submitting: true, paymentCancelled: false })
    this.requestMockPayment(this.data.createdOrderId)
  },
  requestMockPayment(orderId: string) {
    wx.showModal({
      title: '模拟微信支付',
      content: `隔离开发环境不会发起真实扣款。本次模拟支付 ${this.data.quote.payableText}。`,
      cancelText: '取消支付',
      confirmText: '确认支付',
      confirmColor: '#173D32',
      success: (result) => {
        if (result.confirm) {
          updateOrderPayment(orderId, 'PAID')
          wx.redirectTo({ url: `/pages/order-success/index?id=${orderId}` })
          return
        }
        updateOrderPayment(orderId, 'CANCELLED')
        this.setData({
          submitting: false,
          paymentCancelled: true,
          paymentStateTitle: '支付已取消',
          paymentStateDescription: '订单已为你保留，可以继续支付或稍后前往订单页处理。',
          paymentActionText: '继续支付',
          paymentActionMode: 'RETRY',
        })
      },
      fail: () => {
        updateOrderPayment(orderId, 'FAILED')
        this.setData({
          submitting: false,
          paymentCancelled: true,
          paymentStateTitle: '支付没有完成',
          paymentStateDescription: '请检查网络后重试，订单仍在保留时间内。',
          paymentActionText: '重试支付',
          paymentActionMode: 'RETRY',
        })
      },
    })
  },
  async submitRemoteOrder() {
    if (!this.data.remoteQuoteId || !this.data.idempotencyKey) {
      wx.showToast({ title: '请等待服务端报价完成', icon: 'none' })
      return
    }
    const address = this.data.fulfillmentType === 'DELIVERY' ? this.data.address : undefined
    const contactName = address?.contactName || this.data.pickupContactName.trim()
    const contactPhone = address?.phone || this.data.pickupContactPhone || undefined
    this.setData({ submitting: true, paymentCancelled: false, quoteError: '' })
    try {
      const order = await createRemoteOrder(
        this.data.remoteQuoteId,
        contactName,
        contactPhone,
        address,
        this.data.utensils !== '无需餐具',
        this.data.note,
        this.data.idempotencyKey,
      )
      removeCartProducts(this.data.lines.map((line) => line.productId))
      this.setData({ createdOrderId: order.id })
      await this.requestRemotePayment(order.id)
    } catch (error) {
      const message = error instanceof ApiRequestError && error.code === 'PHONE_REQUIRED'
        ? '请先授权微信手机号，或手动填写有效手机号'
        : (error instanceof ApiRequestError ? error.message : '订单提交失败，请稍后再试')
      this.setData({ submitting: false })
      wx.showModal({ title: '提交未完成', content: message, showCancel: false })
    }
  },
  async requestRemotePayment(orderId: string) {
    try {
      const prepay = await createWechatPrepay(orderId)
      await invokeWechatPayment(prepay)
      const confirmedOrder = await queryOrderAfterPayment(orderId)
      if (confirmedOrder.paymentStatus === 'PAID' || confirmedOrder.status !== 'PENDING_PAYMENT') {
        wx.redirectTo({ url: `/pages/order-success/index?id=${orderId}` })
      } else {
        wx.redirectTo({ url: `/pages/order-detail/index?id=${orderId}` })
        wx.showToast({ title: '支付结果确认中', icon: 'none' })
      }
    } catch (error) {
      if (error instanceof PaymentCancelledError) {
        this.setData({
          submitting: false,
          paymentCancelled: true,
          paymentStateTitle: '支付已取消',
          paymentStateDescription: '服务端订单已保留，可以在有效期内继续支付。',
          paymentActionText: '继续支付',
          paymentActionMode: 'RETRY',
        })
        return
      }
      const mockGateway = error instanceof ApiRequestError && error.code === 'REMOTE_PAYMENT_IS_MOCK'
      this.setData({
        submitting: false,
        paymentCancelled: true,
        paymentStateTitle: mockGateway ? '支付网关仍为模拟模式' : '支付没有完成',
        paymentStateDescription: mockGateway
          ? '服务端订单已经创建，但远程环境尚未切换真实微信支付。请在订单页继续联调。'
          : (error instanceof Error ? error.message : '请稍后重试，订单仍在保留时间内。'),
        paymentActionText: mockGateway ? '查看订单' : '重试支付',
        paymentActionMode: mockGateway ? 'VIEW_ORDER' : 'RETRY',
      })
    }
  },
})
