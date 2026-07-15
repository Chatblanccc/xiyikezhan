import { formatMoney } from './format'
import { environmentVersion } from '../config/env'
import type { CatalogProduct, Category, StoreView } from './types'

export const STORE_ID = 'store-nanshan'
export const STORE_NAME = '希夷客栈·南山店'
const CATALOG_CACHE_KEY = 'xiyi.catalog.v1'

const developmentStoreDetails = environmentVersion() === 'release'
  ? {}
  : {
      address: '深圳市南山区春风里一层',
      contactPhone: '0755-88886666',
      businessHours: '05:30–13:30',
    }

export const STORE: StoreView = {
  id: STORE_ID,
  name: environmentVersion() === 'release' ? '希夷客栈' : STORE_NAME,
  slogan: '一笼手作，一席烟火',
  isOpen: true,
  acceptingOrders: true,
  estimatedMinutes: 25,
  deliveryFeeCents: 300,
  freeDeliveryThresholdCents: null,
  ...developmentStoreDetails,
}

export const CATEGORIES: Category[] = [
  { id: 'hot', name: '热销' },
  { id: 'signature', name: '招牌鲜包' },
  { id: 'vegetable', name: '时令素包' },
  { id: 'pastry', name: '手作点心' },
  { id: 'drink', name: '粥汤饮品' },
  { id: 'combo', name: '超值套餐' },
]

const products: Array<Omit<CatalogProduct, 'priceText' | 'storeId'>> = [
  {
    id: 'pork-bun',
    categoryId: 'signature',
    name: '希夷鲜肉包',
    tagline: '每日鲜肉 · 月售826',
    description: '鲜猪前腿肉｜手工揉面｜醒发60分钟',
    craftStory: '热食 · 少盐 · 不加葱｜每天清晨五点半开始和面，只卖当天现包的鲜味。',
    priceCents: 380,
    image: '/assets/images/pork-bun.jpg',
    detailImage: '/assets/images/pork-bun-detail.jpg',
    monthlySales: 826,
    soldOut: false,
    featured: true,
  },
  {
    id: 'preserved-vegetable-bun',
    categoryId: 'signature',
    name: '梅干菜肉包',
    tagline: '咸香回甘 · 月售506',
    description: '绍兴梅干菜｜鲜肉手拌｜慢火收香',
    craftStory: '梅干菜提前一夜回润，和鲜肉一同拌匀，蒸透后咸香回甘。',
    priceCents: 480,
    image: '/assets/images/preserved-vegetable-bun.jpg',
    detailImage: '/assets/images/preserved-vegetable-bun.jpg',
    monthlySales: 506,
    soldOut: false,
    featured: true,
  },
  {
    id: 'vegetable-bun',
    categoryId: 'vegetable',
    name: '香菇青菜包',
    tagline: '清爽素馅 · 月售389',
    description: '当季青菜｜香菇提鲜｜清爽少油',
    craftStory: '当天到店的青菜现切现拌，保留脆嫩与清甜。',
    priceCents: 350,
    image: '/assets/images/vegetable-bun.jpg',
    detailImage: '/assets/images/vegetable-bun.jpg',
    monthlySales: 389,
    soldOut: false,
    featured: true,
  },
  {
    id: 'custard-bun',
    categoryId: 'pastry',
    name: '流沙奶黄包',
    tagline: '咸甜流心 · 月售275',
    description: '咸蛋黄｜黄油奶香｜轻甜流心',
    craftStory: '奶黄馅低温静置后再包制，入口绵密，趁热会流心。',
    priceCents: 580,
    image: '/assets/images/custard-bun.jpg',
    detailImage: '/assets/images/custard-bun.jpg',
    monthlySales: 275,
    soldOut: false,
    featured: true,
  },
  {
    id: 'millet-congee',
    categoryId: 'drink',
    name: '现熬小米粥',
    tagline: '慢火熬煮 · 晨间现制',
    description: '山西小米｜慢火熬煮｜温润清甜',
    craftStory: '每天早晨分锅熬煮，不加香精与增稠剂。',
    priceCents: 600,
    image: '/assets/images/millet-congee.jpg',
    detailImage: '/assets/images/millet-congee.jpg',
    monthlySales: 318,
    soldOut: false,
    featured: false,
  },
  {
    id: 'soy-milk',
    categoryId: 'drink',
    name: '陈皮豆浆',
    tagline: '晨间现制 · 清香回甘',
    description: '非转基因黄豆｜新会陈皮｜现磨现煮',
    craftStory: '豆浆过滤两次，再用一小片陈皮提香。',
    priceCents: 900,
    image: '/assets/images/soy-milk.jpg',
    detailImage: '/assets/images/soy-milk.jpg',
    monthlySales: 186,
    soldOut: false,
    featured: false,
  },
  {
    id: 'osmanthus-cake',
    categoryId: 'pastry',
    name: '桂花米糕',
    tagline: '软糯米香 · 限量供应',
    description: '现磨米浆｜金桂蜜｜低糖蒸制',
    craftStory: '米浆自然发酵，蒸熟后点上少量桂花蜜。',
    priceCents: 1200,
    image: '/assets/images/osmanthus-cake.jpg',
    detailImage: '/assets/images/osmanthus-cake.jpg',
    monthlySales: 142,
    soldOut: false,
    featured: false,
  },
  {
    id: 'morning-combo',
    categoryId: 'combo',
    name: '晨食双人套餐',
    tagline: '鲜包配粥 · 省心搭配',
    description: '鲜肉包×4｜青菜包×2｜小米粥×2',
    craftStory: '一笼鲜包配两碗热粥，适合两人共享的清晨。',
    priceCents: 2580,
    image: '/assets/images/order-preview.jpg',
    detailImage: '/assets/images/order-preview.jpg',
    monthlySales: 223,
    soldOut: true,
    featured: false,
  },
]

export const CATALOG: CatalogProduct[] = products.map((product) => ({
  ...product,
  storeId: STORE_ID,
  priceText: formatMoney(product.priceCents),
}))

export function findProduct(productId: string): CatalogProduct | undefined {
  return CATALOG.find((product) => product.id === productId)
}

export function replaceCatalog(store: StoreView, categories: Category[], catalog: CatalogProduct[]): void {
  Object.assign(STORE, store)
  CATEGORIES.splice(0, CATEGORIES.length, ...categories)
  CATALOG.splice(0, CATALOG.length, ...catalog)
  wx.setStorageSync(CATALOG_CACHE_KEY, { version: 2, store, categories, catalog })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isCategory(value: unknown): value is Category {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string'
}

function isStoreView(value: unknown): value is StoreView {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.name === 'string'
    && typeof value.slogan === 'string'
    && typeof value.isOpen === 'boolean'
    && typeof value.acceptingOrders === 'boolean'
    && typeof value.estimatedMinutes === 'number'
}

function isCatalogProduct(value: unknown): value is CatalogProduct {
  return isRecord(value)
    && typeof value.id === 'string'
    && typeof value.storeId === 'string'
    && typeof value.categoryId === 'string'
    && typeof value.name === 'string'
    && typeof value.priceCents === 'number'
    && typeof value.priceText === 'string'
    && typeof value.image === 'string'
    && typeof value.detailImage === 'string'
    && typeof value.soldOut === 'boolean'
}

export function hydrateCatalogCache(): void {
  const raw: unknown = wx.getStorageSync(CATALOG_CACHE_KEY)
  if (!isRecord(raw) || raw.version !== 2 || !isStoreView(raw.store) || !Array.isArray(raw.categories) || !Array.isArray(raw.catalog)) {
    return
  }
  const categories = raw.categories.filter(isCategory)
  const catalog = raw.catalog.filter(isCatalogProduct)
  if (categories.length > 0 && catalog.length > 0) {
    Object.assign(STORE, raw.store)
    CATEGORIES.splice(0, CATEGORIES.length, ...categories)
    CATALOG.splice(0, CATALOG.length, ...catalog)
  }
}
