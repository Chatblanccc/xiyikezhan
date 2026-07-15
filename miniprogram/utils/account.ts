export const PROFILE_NAME_STORAGE_KEY = 'xiyi.profile-name.v1'
export const PHONE_MASKED_STORAGE_KEY = 'xiyi.phone-masked.v1'

const ACCOUNT_DELETED_STORAGE_KEY = 'xiyi.account-deleted.v1'

export function isLocalAccountDeleted(): boolean {
  return wx.getStorageSync(ACCOUNT_DELETED_STORAGE_KEY) === true
}

export function markLocalAccountDeleted(): void {
  wx.setStorageSync(ACCOUNT_DELETED_STORAGE_KEY, true)
}

export function clearLocalAccountDeleted(): void {
  wx.removeStorageSync(ACCOUNT_DELETED_STORAGE_KEY)
}

export function clearLocalProfileData(): void {
  wx.removeStorageSync(PROFILE_NAME_STORAGE_KEY)
  wx.removeStorageSync(PHONE_MASKED_STORAGE_KEY)
}
