/**
 * 这里仅保存公开的 API 域名，不得放入 AppSecret、支付证书或任何私钥。
 * 正式发布前，为 release 填入已在微信公众平台配置 request 合法域名的 HTTPS 地址。
 */
const API_BASE_URL_BY_ENV: Record<string, string> = {
  develop: '',
  trial: '',
  release: '',
}

const RUNTIME_API_KEY = 'xiyi.api-base-url.v1'

function normalizeBaseUrl(value: string): string {
  return value.trim().replace(/\/+$/, '')
}

export function environmentVersion(): 'develop' | 'trial' | 'release' {
  const version = wx.getAccountInfoSync().miniProgram.envVersion
  return version === 'trial' || version === 'release' ? version : 'develop'
}

export function apiBaseUrl(): string {
  const envVersion = environmentVersion()
  if (envVersion === 'develop') {
    const runtimeValue: unknown = wx.getStorageSync(RUNTIME_API_KEY)
    if (typeof runtimeValue === 'string' && runtimeValue.trim()) {
      return normalizeBaseUrl(runtimeValue)
    }
  }
  return normalizeBaseUrl(API_BASE_URL_BY_ENV[envVersion] || '')
}

export function isRemoteApiConfigured(): boolean {
  const value = apiBaseUrl()
  return value.startsWith('https://')
    || (environmentVersion() === 'develop' && value.startsWith('http://localhost'))
}

/**
 * release 包绝不能静默降级到本地交易模拟器；否则客户端会展示一笔服务端不存在的订单。
 */
export function apiConfigurationError(): string {
  const value = apiBaseUrl()
  if (value && !isRemoteApiConfigured()) {
    return 'API 地址无效，请使用已配置为微信 request 合法域名的 HTTPS 地址。'
  }
  if (environmentVersion() !== 'develop' && !value) {
    return '当前版本尚未配置交易服务，暂不能点餐。请联系运营人员完成 API 配置。'
  }
  return ''
}

export function isLocalMockModeAllowed(): boolean {
  return environmentVersion() === 'develop' && !isRemoteApiConfigured() && !apiConfigurationError()
}
