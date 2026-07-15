import { clearAddresses } from '../../utils/addresses'
import {
  clearLocalAccountDeleted,
  clearLocalProfileData,
  isLocalAccountDeleted,
  markLocalAccountDeleted,
  PROFILE_NAME_STORAGE_KEY,
} from '../../utils/account'
import { clearAccessToken, deleteRemoteCustomer, isRemoteApiConfigured } from '../../utils/api'
import { clearCart } from '../../utils/cart'
import { clearLocalOrders } from '../../utils/orders'
import { STORE } from '../../utils/catalog'

const DEFAULT_NICKNAME = '游客'

Page({
  data: {
    nickname: DEFAULT_NICKNAME,
    accountDeleted: false,
    deleting: false,
    remoteMode: isRemoteApiConfigured(),
    businessHours: STORE.businessHours || '以门店公告为准',
  },
  onShow() {
    const tabBar = this.getTabBar()
    if (tabBar) {
      tabBar.setData({ selected: 2 })
    }
    const accountDeleted = isLocalAccountDeleted()
    const storedNickname: unknown = wx.getStorageSync(PROFILE_NAME_STORAGE_KEY)
    const nickname = typeof storedNickname === 'string' && storedNickname.trim()
      ? storedNickname
      : DEFAULT_NICKNAME
    this.setData({ accountDeleted, nickname, businessHours: STORE.businessHours || '以门店公告为准' })
  },
  editProfile() {
    if (this.data.accountDeleted) {
      return
    }
    wx.showModal({
      title: '编辑称呼',
      content: this.data.nickname,
      editable: true,
      placeholderText: '请输入你的称呼',
      confirmText: '保存',
      confirmColor: '#173D32',
      success: (result) => {
        const nickname = result.content?.trim()
        if (result.confirm && nickname) {
          clearLocalAccountDeleted()
          wx.setStorageSync(PROFILE_NAME_STORAGE_KEY, nickname)
          this.setData({ nickname, accountDeleted: false })
        }
      },
    })
  },
  openAddresses() {
    wx.navigateTo({ url: '/pages/addresses/index' })
  },
  openPrivacy(event: WechatMiniprogram.BaseEvent) {
    const section = String(event.currentTarget.dataset.section || 'privacy')
    wx.navigateTo({ url: `/pages/privacy/index?section=${section}` })
  },
  requestAccountDeletion() {
    if (this.data.deleting || this.data.accountDeleted) {
      return
    }
    const firstContent = this.data.remoteMode
      ? '注销后，可删除的账号资料将被删除或匿名化，本机地址、购物车和资料也会清除。依法需要保留的交易记录仍会按规定留存。'
      : '开发模拟账号的地址、购物车、订单和本地资料会被清除，且无法恢复。'
    wx.showModal({
      title: '申请注销账号？',
      content: firstContent,
      confirmText: '继续注销',
      confirmColor: '#C94A32',
      success: (firstResult) => {
        if (!firstResult.confirm) {
          return
        }
        wx.showModal({
          title: '再次确认',
          content: this.data.remoteMode
            ? '确认注销希夷客栈账号？服务端确认成功后，本机资料才会清除。'
            : '确认清除本机上的希夷客栈开发模拟账号？',
          confirmText: '确认注销',
          confirmColor: '#C94A32',
          success: (secondResult) => {
            if (secondResult.confirm) {
              this.performAccountDeletion()
            }
          },
        })
      },
    })
  },
  async performAccountDeletion() {
    this.setData({ deleting: true })
    try {
      if (this.data.remoteMode) {
        await deleteRemoteCustomer()
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : '网络或服务暂时不可用'
      this.setData({ deleting: false })
      wx.showModal({
        title: '注销未完成',
        content: `账号仍然保留，本机资料也没有清除。${reason}，请稍后重试。`,
        showCancel: false,
        confirmText: '我知道了',
      })
      return
    }

    clearAccessToken()
    clearAddresses()
    clearCart()
    clearLocalOrders()
    clearLocalProfileData()
    markLocalAccountDeleted()
    this.setData({
      nickname: DEFAULT_NICKNAME,
      accountDeleted: true,
      deleting: false,
    })
    wx.showToast({ title: '账号已注销', icon: 'success' })
  },
})
