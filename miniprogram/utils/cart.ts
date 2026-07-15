import { CATALOG, findProduct } from './catalog'
import { formatMoney } from './format'
import type { CartLine, CartViewLine, FulfillmentType, Quote } from './types'

const CART_STORAGE_KEY = 'xiyi.cart.v1'

interface CartStorage {
  version: 1
  items: CartLine[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCartLine(value: unknown): value is CartLine {
  if (!isRecord(value)) {
    return false
  }
  return typeof value.productId === 'string'
    && typeof value.quantity === 'number'
    && Number.isInteger(value.quantity)
    && value.quantity > 0
    && typeof value.selected === 'boolean'
}

function readStorage(): CartStorage {
  const raw: unknown = wx.getStorageSync(CART_STORAGE_KEY)
  if (!isRecord(raw) || raw.version !== 1 || !Array.isArray(raw.items)) {
    return { version: 1, items: [] }
  }
  return {
    version: 1,
    items: raw.items.filter(isCartLine).filter((line) => Boolean(findProduct(line.productId))),
  }
}

function writeStorage(items: CartLine[]): void {
  const storage: CartStorage = { version: 1, items }
  wx.setStorageSync(CART_STORAGE_KEY, storage)
}

export function readCart(): CartLine[] {
  return readStorage().items
}

export function clearCart(): void {
  wx.removeStorageSync(CART_STORAGE_KEY)
}

export function addToCart(productId: string, quantity = 1): CartLine[] {
  const product = findProduct(productId)
  if (!product || product.soldOut || quantity < 1) {
    return readCart()
  }
  const items = readCart()
  const existing = items.find((line) => line.productId === productId)
  if (existing) {
    existing.quantity = Math.min(existing.quantity + quantity, 99)
    existing.selected = true
  } else {
    items.push({ productId, quantity: Math.min(quantity, 99), selected: true })
  }
  writeStorage(items)
  return items
}

export function setCartQuantity(productId: string, quantity: number): CartLine[] {
  const items = readCart()
  const next = items
    .map((line) => line.productId === productId ? { ...line, quantity } : line)
    .filter((line) => line.quantity > 0)
  writeStorage(next)
  return next
}

export function setCartSelected(productId: string, selected: boolean): CartLine[] {
  const items = readCart().map((line) => line.productId === productId ? { ...line, selected } : line)
  writeStorage(items)
  return items
}

export function setAllCartSelected(selected: boolean): CartLine[] {
  const items = readCart().map((line) => ({ ...line, selected }))
  writeStorage(items)
  return items
}

export function removeCartProducts(productIds: string[]): CartLine[] {
  const idSet = new Set(productIds)
  const items = readCart().filter((line) => !idSet.has(line.productId))
  writeStorage(items)
  return items
}

export function selectedCartLines(): CartLine[] {
  return readCart().filter((line) => line.selected)
}

export function cartViewLines(): CartViewLine[] {
  return readCart().flatMap((line) => {
    const product = findProduct(line.productId)
    if (!product) {
      return []
    }
    const subtotalCents = product.priceCents * line.quantity
    return [{
      ...line,
      product,
      subtotalCents,
      subtotalText: formatMoney(subtotalCents),
    }]
  })
}

export function cartQuantityMap(): Record<string, number> {
  const result: Record<string, number> = {}
  readCart().forEach((line) => {
    result[line.productId] = line.quantity
  })
  return result
}

export function cartItemCount(selectedOnly = false): number {
  return readCart()
    .filter((line) => !selectedOnly || line.selected)
    .reduce((total, line) => total + line.quantity, 0)
}

export function quoteCart(fulfillmentType: FulfillmentType, selectedOnly = true): Quote {
  const lines = readCart().filter((line) => !selectedOnly || line.selected)
  const itemTotalCents = lines.reduce((total, line) => {
    const product = findProduct(line.productId)
    return total + (product ? product.priceCents * line.quantity : 0)
  }, 0)
  const packagingFeeCents = itemTotalCents > 0 ? 100 : 0
  const deliveryFeeCents = itemTotalCents > 0 && fulfillmentType === 'DELIVERY' ? 300 : 0
  const discountCents = itemTotalCents >= 2500 ? 300 : 0
  const payableCents = Math.max(0, itemTotalCents + packagingFeeCents + deliveryFeeCents - discountCents)
  return {
    itemTotalCents,
    packagingFeeCents,
    deliveryFeeCents,
    discountCents,
    payableCents,
    itemTotalText: formatMoney(itemTotalCents),
    packagingFeeText: formatMoney(packagingFeeCents),
    deliveryFeeText: formatMoney(deliveryFeeCents),
    discountText: formatMoney(discountCents),
    payableText: formatMoney(payableCents),
  }
}

export function recommendedProducts(): typeof CATALOG {
  const inCart = new Set(readCart().map((line) => line.productId))
  return CATALOG.filter((product) => !product.soldOut && !inCart.has(product.id)).slice(0, 2)
}
