import { PrismaClient, StaffRole } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const startOfToday = (): Date => {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: process.env.BUSINESS_TIME_ZONE ?? 'Asia/Shanghai',
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return new Date(`${value.year}-${value.month}-${value.day}T00:00:00.000Z`);
};

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    const requiredSeedValues = ['ASSET_BASE_URL', 'STORE_ADDRESS_TEXT', 'STORE_CONTACT_PHONE', 'STORE_BUSINESS_HOURS']
      .filter((key) => !process.env[key]);
    if (requiredSeedValues.length > 0) {
      throw new Error(`Production seed requires explicit values: ${requiredSeedValues.join(', ')}`);
    }
    const productionAssetBase = process.env.ASSET_BASE_URL ?? '';
    if (!productionAssetBase.startsWith('https://') || productionAssetBase.includes('example.invalid')) {
      throw new Error('Production ASSET_BASE_URL must be a real HTTPS CloudBase/CDN origin.');
    }
  }
  const assetBaseUrl = (process.env.ASSET_BASE_URL ?? 'https://static.example.invalid/xiyi').replace(/\/$/, '');
  const store = await prisma.store.upsert({
    where: { id: 'store-nanshan' },
    update: {
      name: '希夷客栈·南山店',
      addressText: process.env.STORE_ADDRESS_TEXT ?? '深圳市南山区春风里一层',
      contactPhone: process.env.STORE_CONTACT_PHONE ?? '0755-88886666',
      businessHours: process.env.STORE_BUSINESS_HOURS ?? '05:30–13:30',
    },
    create: {
      id: 'store-nanshan',
      name: '希夷客栈·南山店',
      slogan: '一笼一味，慢品人间',
      addressText: process.env.STORE_ADDRESS_TEXT ?? '深圳市南山区春风里一层',
      contactPhone: process.env.STORE_CONTACT_PHONE ?? '0755-88886666',
      businessHours: process.env.STORE_BUSINESS_HOURS ?? '05:30–13:30',
      isOpen: true,
      acceptingOrders: true,
      estimatedMinutes: 35,
      deliveryFeeCents: 300,
      packagingFeeCents: 100,
      freeDeliveryThresholdCents: 3900,
      promotionThresholdCents: 4900,
      promotionDiscountCents: 500,
    },
  });

  const categories = await Promise.all([
    prisma.category.upsert({
      where: { id: 'category_signature' },
      update: {},
      create: { id: 'category_signature', storeId: store.id, name: '招牌点心', sortOrder: 10 },
    }),
    prisma.category.upsert({
      where: { id: 'category_seasonal' },
      update: {},
      create: { id: 'category_seasonal', storeId: store.id, name: '时令风物', sortOrder: 20 },
    }),
  ]);

  const products = [
    {
      id: 'product_osmanthus', skuId: 'sku_osmanthus', categoryId: categories[0].id,
      name: '桂花定胜糕', description: '软糯米香，缀以金桂', story: '取江南传统米糕做法，每日现蒸。',
      price: 800, stock: 80, image: 'osmanthus-cake.webp', featured: true, sortOrder: 10,
    },
    {
      id: 'product_lotus', skuId: 'sku_lotus', categoryId: categories[0].id,
      name: '荷香糯米烧卖', description: '荷香清雅，糯米丰润', story: '糯米与菌菇慢炒入味，以薄皮收口。',
      price: 900, stock: 70, image: 'lotus-shumai.webp', featured: true, sortOrder: 20,
    },
    {
      id: 'product_chestnut', skuId: 'sku_chestnut', categoryId: categories[1].id,
      name: '栗蓉酥', description: '酥皮层叠，栗香温润', story: '应时板栗制蓉，少糖慢焙。',
      price: 1000, stock: 50, image: 'chestnut-pastry.webp', featured: false, sortOrder: 30,
    },
  ];

  for (const item of products) {
    await prisma.product.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id,
        storeId: store.id,
        categoryId: item.categoryId,
        name: item.name,
        description: item.description,
        story: item.story,
        imageUrl: `${assetBaseUrl}/products/${item.image}`,
        isFeatured: item.featured,
        sortOrder: item.sortOrder,
        skus: {
          create: {
            id: item.skuId,
            unitPriceCents: item.price,
            stockQuantity: item.stock,
            isDefault: true,
          },
        },
      },
    });
    await prisma.dailyInventory.upsert({
      where: {
        storeId_skuId_inventoryDate: {
          storeId: store.id,
          skuId: item.skuId,
          inventoryDate: startOfToday(),
        },
      },
      update: {},
      create: {
        storeId: store.id,
        skuId: item.skuId,
        inventoryDate: startOfToday(),
        totalQuantity: item.stock,
        remainingQuantity: item.stock,
      },
    });
  }

  await prisma.deliveryZone.upsert({
    where: { id: 'zone_default' },
    update: {},
    create: {
      id: 'zone_default',
      storeId: store.id,
      name: '默认配送区',
      city: '深圳市',
      district: '南山区',
    },
  });

  await prisma.staff.upsert({
    where: { username: 'admin' },
    update: process.env.SEED_ADMIN_PASSWORD
      ? { passwordHash: await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12) }
      : {},
    create: {
      id: 'staff_admin',
      storeId: store.id,
      username: 'admin',
      displayName: '系统管理员',
      role: StaffRole.ADMIN,
      passwordHash: process.env.SEED_ADMIN_PASSWORD
        ? await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD, 12)
        : null,
    },
  });
}

main()
  .finally(async () => prisma.$disconnect());
