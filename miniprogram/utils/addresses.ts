import type { Address } from './types'
import { isLocalMockModeAllowed } from '../config/env'

const ADDRESS_STORAGE_KEY = 'xiyi.addresses.v1'
const SELECTED_ADDRESS_KEY = 'xiyi.selected-address.v1'

const DEVELOPMENT_ADDRESS: Address = {
  id: 'address-default',
  contactName: '陈先生',
  phone: '13800002026',
  province: '广东省',
  city: '深圳市',
  district: '南山区',
  detail: '春风里8栋1202',
  label: '家',
  isDefault: true,
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isAddress(value: unknown): value is Address {
  if (!isRecord(value)) {
    return false
  }
  return typeof value.id === 'string'
    && typeof value.contactName === 'string'
    && typeof value.phone === 'string'
    && typeof value.province === 'string'
    && typeof value.city === 'string'
    && typeof value.district === 'string'
    && typeof value.detail === 'string'
    && typeof value.label === 'string'
    && typeof value.isDefault === 'boolean'
}

export function readAddresses(): Address[] {
  const raw: unknown = wx.getStorageSync(ADDRESS_STORAGE_KEY)
  if (!Array.isArray(raw)) {
    if (isLocalMockModeAllowed()) {
      wx.setStorageSync(ADDRESS_STORAGE_KEY, [DEVELOPMENT_ADDRESS])
      return [DEVELOPMENT_ADDRESS]
    }
    return []
  }
  const addresses = raw.filter(isAddress)
  if (addresses.length === 0) {
    return []
  }
  return addresses
}

export function clearAddresses(): void {
  wx.removeStorageSync(ADDRESS_STORAGE_KEY)
  wx.removeStorageSync(SELECTED_ADDRESS_KEY)
}

export function saveAddress(address: Address): Address[] {
  const addresses = readAddresses()
  const normalized = address.isDefault
    ? addresses.map((item) => ({ ...item, isDefault: false }))
    : addresses
  const index = normalized.findIndex((item) => item.id === address.id)
  if (index >= 0) {
    normalized[index] = address
  } else {
    normalized.push(address)
  }
  wx.setStorageSync(ADDRESS_STORAGE_KEY, normalized)
  if (address.isDefault) {
    selectAddress(address)
  }
  return normalized
}

export function removeAddress(addressId: string): Address[] {
  const current = readAddresses()
  const removed = current.find((address) => address.id === addressId)
  let addresses = current.filter((address) => address.id !== addressId)
  if (removed?.isDefault && addresses.length > 0) {
    addresses = addresses.map((address, index) => ({ ...address, isDefault: index === 0 }))
  }
  wx.setStorageSync(ADDRESS_STORAGE_KEY, addresses)
  const selected: unknown = wx.getStorageSync(SELECTED_ADDRESS_KEY)
  if (isAddress(selected) && selected.id === addressId) {
    if (addresses.length > 0) {
      selectAddress(addresses.find((address) => address.isDefault) || addresses[0])
    } else {
      wx.removeStorageSync(SELECTED_ADDRESS_KEY)
    }
  }
  return addresses
}

export function selectAddress(address: Address): void {
  wx.setStorageSync(SELECTED_ADDRESS_KEY, address)
}

export function selectedAddress(): Address | undefined {
  const raw: unknown = wx.getStorageSync(SELECTED_ADDRESS_KEY)
  const addresses = readAddresses()
  if (isAddress(raw) && addresses.some((address) => address.id === raw.id)) {
    return raw
  }
  return addresses.find((address) => address.isDefault) ?? addresses[0]
}

export function addressSummary(address: Address): string {
  return `${address.province}${address.city}${address.district}${address.detail}`
}
