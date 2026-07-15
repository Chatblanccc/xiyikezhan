Component({
  options: {
    multipleSlots: true,
  },
  properties: {
    extClass: {
      type: String,
      value: '',
    },
    title: {
      type: String,
      value: '',
    },
    subtitle: {
      type: String,
      value: '',
    },
    titleAlign: {
      type: String,
      value: 'center',
    },
    background: {
      type: String,
      value: '#F7F2E8',
    },
    color: {
      type: String,
      value: '#2B2925',
    },
    back: {
      type: Boolean,
      value: true,
    },
    loading: {
      type: Boolean,
      value: false,
    },
    homeButton: {
      type: Boolean,
      value: false,
    },
    overlay: {
      type: Boolean,
      value: false,
    },
    show: {
      type: Boolean,
      value: true,
    },
    delta: {
      type: Number,
      value: 1,
    },
  },
  data: {
    navHeight: 88,
    statusBarHeight: 44,
    contentHeight: 44,
    sideWidth: 88,
  },
  lifetimes: {
    attached() {
      const rect = wx.getMenuButtonBoundingClientRect()
      const systemInfo = wx.getSystemInfoSync()
      const statusBarHeight = systemInfo.statusBarHeight || 0
      const capsuleContentHeight = rect.height + Math.max(0, rect.top - statusBarHeight) * 2
      const minimumContentHeight = this.properties.subtitle ? 58 : 44
      const contentHeight = Math.max(minimumContentHeight, capsuleContentHeight)
      const sideWidth = Math.max(72, systemInfo.windowWidth - rect.left)
      this.setData({
        navHeight: statusBarHeight + contentHeight,
        statusBarHeight,
        contentHeight,
        sideWidth,
      })
    },
  },
  methods: {
    back() {
      const delta = this.properties.delta
      if (getCurrentPages().length > 1) {
        wx.navigateBack({ delta })
      } else {
        wx.switchTab({ url: '/pages/index/index' })
      }
      this.triggerEvent('back', { delta })
    },
    home() {
      wx.switchTab({ url: '/pages/index/index' })
      this.triggerEvent('home')
    },
  },
})
