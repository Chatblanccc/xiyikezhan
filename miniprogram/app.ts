import { ensureOrdersSeeded } from './utils/orders'
import { hydrateCatalogCache } from './utils/catalog'
import { isLocalAccountDeleted } from './utils/account'
import { apiConfigurationError, isLocalMockModeAllowed, isRemoteApiConfigured } from './config/env'

App<IAppOption>({
  globalData: {},
  onLaunch() {
    if (isRemoteApiConfigured()) {
      hydrateCatalogCache()
    } else if (isLocalMockModeAllowed()) {
      if (!isLocalAccountDeleted()) ensureOrdersSeeded()
    } else {
      wx.showModal({
        title: '交易服务未配置',
        content: apiConfigurationError(),
        showCancel: false,
      })
    }
  },
})
