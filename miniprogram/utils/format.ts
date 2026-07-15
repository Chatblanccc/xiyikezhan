import type { MoneyCents } from './types'

export function formatMoney(cents: MoneyCents): string {
  const value = cents / 100
  return Number.isInteger(value) ? `¥${value}` : `¥${value.toFixed(1)}`
}

export function formatDateTime(value: string): string {
  const date = new Date(value)
  const pad = (part: number): string => part.toString().padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

export function orderNumber(date: Date): string {
  const pad = (part: number): string => part.toString().padStart(2, '0')
  const stamp = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `XY${stamp}`
}

