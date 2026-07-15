interface TabItem {
  pagePath: string
  text: string
  icon: string
}

Component({
  data: {
    selected: 0,
    list: [
      { pagePath: '/pages/index/index', text: '首页', icon: '/assets/icons/home.png' },
      { pagePath: '/pages/orders/index', text: '订单', icon: '/assets/icons/receipt-text.png' },
      { pagePath: '/pages/profile/index', text: '我的', icon: '/assets/icons/user-round.png' },
    ] as TabItem[],
  },
  methods: {
    switchTab(event: WechatMiniprogram.BaseEvent) {
      const index = Number(event.currentTarget.dataset.index)
      const item = this.data.list[index]
      if (!item || index === this.data.selected) {
        return
      }
      wx.switchTab({ url: item.pagePath })
    },
  },
})
