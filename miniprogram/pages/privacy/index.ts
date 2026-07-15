Page({
  onLoad(query: Record<string, string | undefined>) {
    const section = query.section === 'service' ? '#service' : '#privacy'
    setTimeout(() => {
      wx.pageScrollTo({ selector: section, duration: 0 })
    }, 120)
  },
})
