import { HttpStatus, Injectable } from '@nestjs/common';
import { asMoneyCents, type CatalogResponse } from '@xiyi/contracts';
import { ApiError } from '../common/http-error.js';
import { businessDate } from '../common/date.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  async getCatalog(storeId: string): Promise<CatalogResponse> {
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
      include: {
        categories: { where: { active: true }, orderBy: { sortOrder: 'asc' } },
        products: {
          where: { active: true },
          orderBy: { sortOrder: 'asc' },
          include: {
            skus: { where: { active: true, isDefault: true }, take: 1 },
          },
        },
        inventories: { where: { inventoryDate: businessDate() } },
      },
    });
    if (!store) {
      throw new ApiError('STORE_NOT_FOUND', '门店不存在。', HttpStatus.NOT_FOUND);
    }
    const inventoryBySku = new Map(store.inventories.map((item) => [item.skuId, item.remainingQuantity]));
    return {
      store: {
        id: store.id as CatalogResponse['store']['id'],
        name: store.name,
        slogan: store.slogan,
        addressText: store.addressText,
        contactPhone: store.contactPhone,
        businessHours: store.businessHours,
        isOpen: store.isOpen,
        acceptingOrders: store.acceptingOrders,
        estimatedMinutes: store.estimatedMinutes,
        deliveryFeeCents: asMoneyCents(store.deliveryFeeCents),
        freeDeliveryThresholdCents: store.freeDeliveryThresholdCents === null
          ? null
          : asMoneyCents(store.freeDeliveryThresholdCents),
      },
      categories: store.categories.map(({ id, name }) => ({ id, name })),
      products: store.products.flatMap((product) => {
        const sku = product.skus[0];
        if (!sku) return [];
        const availableQuantity = inventoryBySku.get(sku.id) ?? sku.stockQuantity;
        return [{
          id: product.id as CatalogResponse['products'][number]['id'],
          storeId: store.id as CatalogResponse['products'][number]['storeId'],
          skuId: sku.id as CatalogResponse['products'][number]['skuId'],
          categoryId: product.categoryId,
          name: product.name,
          description: product.description,
          story: product.story,
          unitLabel: product.unitLabel,
          unitPriceCents: asMoneyCents(sku.unitPriceCents),
          imageUrl: product.imageUrl,
          monthlySales: product.monthlySales,
          isFeatured: product.isFeatured,
          availableQuantity,
          isAvailable: store.isOpen && store.acceptingOrders && availableQuantity > 0,
        }];
      }),
      promotion: store.promotionThresholdCents === null || store.promotionDiscountCents <= 0
        ? null
        : {
            thresholdCents: asMoneyCents(store.promotionThresholdCents),
            discountCents: asMoneyCents(store.promotionDiscountCents),
            label: `满${store.promotionThresholdCents / 100}元减${store.promotionDiscountCents / 100}元`,
          },
    };
  }
}
