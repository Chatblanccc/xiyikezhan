import { HttpStatus, Injectable } from '@nestjs/common';
import { FulfillmentType, asMoneyCents, type QuoteResponse } from '@xiyi/contracts';
import { calculatePricing } from '@xiyi/domain';
import { Prisma } from '@prisma/client';
import { ApiError } from '../common/http-error.js';
import { businessDate } from '../common/date.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateQuoteDto, DeliveryAddressDto } from './quote.dto.js';

@Injectable()
export class QuotesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateQuoteDto): Promise<QuoteResponse> {
    const quoteBusinessDate = businessDate();
    if (input.fulfillmentType === FulfillmentType.DELIVERY && !input.address) {
      throw new ApiError('ADDRESS_REQUIRED', '外送订单需要配送地址。', HttpStatus.BAD_REQUEST);
    }
    const quantities = new Map<string, number>();
    for (const item of input.items) quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
    if ([...quantities.values()].some((quantity) => quantity > 99)) {
      throw new ApiError('INVALID_QUANTITY', '单个商品最多购买 99 个。', HttpStatus.BAD_REQUEST);
    }

    const store = await this.prisma.store.findUnique({
      where: { id: input.storeId },
      include: {
        products: {
          where: { id: { in: [...quantities.keys()] }, active: true },
          include: { skus: { where: { active: true, isDefault: true }, take: 1 } },
        },
        inventories: { where: { inventoryDate: quoteBusinessDate } },
        deliveryZones: { where: { active: true } },
      },
    });
    if (!store) throw new ApiError('STORE_NOT_FOUND', '门店不存在。', HttpStatus.NOT_FOUND);
    if (!store.isOpen || !store.acceptingOrders) {
      throw new ApiError('STORE_CLOSED', '门店当前暂停接单。', HttpStatus.CONFLICT);
    }
    if (store.products.length !== quantities.size) {
      throw new ApiError('PRODUCT_UNAVAILABLE', '部分商品不存在或已下架。', HttpStatus.CONFLICT);
    }
    const deliveryZone = input.fulfillmentType === FulfillmentType.DELIVERY
      ? this.resolveDeliveryZone(store.deliveryZones, input.address!)
      : null;
    const inventoryBySku = new Map(store.inventories.map((item) => [item.skuId, item.remainingQuantity]));
    const lines = store.products.map((product) => {
      const sku = product.skus[0];
      if (!sku) throw new ApiError('PRODUCT_UNAVAILABLE', `${product.name} 暂无可售规格。`, HttpStatus.CONFLICT);
      const quantity = quantities.get(product.id)!;
      const available = inventoryBySku.get(sku.id) ?? sku.stockQuantity;
      if (available < quantity) {
        throw new ApiError('INSUFFICIENT_STOCK', `${product.name} 库存不足。`, HttpStatus.CONFLICT, {
          productId: product.id,
          availableQuantity: available,
        });
      }
      return { product, sku, quantity };
    });
    const pricing = calculatePricing(
      lines.map(({ sku, quantity }) => ({ unitPriceCents: asMoneyCents(sku.unitPriceCents), quantity })),
      input.fulfillmentType,
      {
        packagingFeeCents: asMoneyCents(store.packagingFeeCents),
        deliveryFeeCents: asMoneyCents(store.deliveryFeeCents + (deliveryZone?.additionalFeeCents ?? 0)),
        freeDeliveryThresholdCents: store.freeDeliveryThresholdCents === null
          ? null
          : asMoneyCents(store.freeDeliveryThresholdCents),
        promotionThresholdCents: store.promotionThresholdCents === null
          ? null
          : asMoneyCents(store.promotionThresholdCents),
        promotionDiscountCents: asMoneyCents(store.promotionDiscountCents),
      },
    );
    if (deliveryZone && pricing.itemSubtotalCents < deliveryZone.minOrderCents) {
      throw new ApiError('DELIVERY_MINIMUM_NOT_MET', '商品金额未达到该区域起送价。', HttpStatus.UNPROCESSABLE_ENTITY, {
        minimumCents: deliveryZone.minOrderCents,
        itemSubtotalCents: pricing.itemSubtotalCents,
      });
    }
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    const quote = await this.prisma.quote.create({
      data: {
        storeId: store.id,
        fulfillmentType: input.fulfillmentType,
        businessDate: quoteBusinessDate,
        itemSubtotalCents: pricing.itemSubtotalCents,
        packagingFeeCents: pricing.packagingFeeCents,
        deliveryFeeCents: pricing.deliveryFeeCents,
        discountCents: pricing.discountCents,
        payableCents: pricing.payableCents,
        addressSnapshot: input.address
          ? { ...input.address } as Prisma.InputJsonObject
          : undefined,
        warnings: [],
        expiresAt,
        lines: {
          create: lines.map(({ product, sku, quantity }) => ({
            productId: product.id,
            skuId: sku.id,
            name: product.name,
            imageUrl: product.imageUrl,
            unitPriceCents: sku.unitPriceCents,
            quantity,
            subtotalCents: sku.unitPriceCents * quantity,
          })),
        },
      },
      include: { lines: true },
    });
    return {
      id: quote.id as QuoteResponse['id'],
      storeId: quote.storeId as QuoteResponse['storeId'],
      fulfillmentType: quote.fulfillmentType as FulfillmentType,
      items: quote.lines.map((line) => ({
        productId: line.productId as QuoteResponse['items'][number]['productId'],
        skuId: line.skuId as QuoteResponse['items'][number]['skuId'],
        name: line.name,
        imageUrl: line.imageUrl,
        unitPriceCents: asMoneyCents(line.unitPriceCents),
        quantity: line.quantity,
        subtotalCents: asMoneyCents(line.subtotalCents),
      })),
      ...pricing,
      expiresAt: expiresAt.toISOString(),
      warnings: [],
    };
  }

  private resolveDeliveryZone(
    zones: Array<{ city: string | null; district: string | null; addressKeyword: string | null; minOrderCents: number; additionalFeeCents: number }>,
    address: DeliveryAddressDto,
  ): { minOrderCents: number; additionalFeeCents: number } {
    const match = zones.find((zone) =>
      (!zone.city || address.city.includes(zone.city) || zone.city.includes(address.city))
      && (!zone.district || address.district.includes(zone.district) || zone.district.includes(address.district))
      && (!zone.addressKeyword || address.detail.includes(zone.addressKeyword)));
    if (!match) {
      throw new ApiError('OUTSIDE_DELIVERY_ZONE', '该地址暂不在配送范围内。', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    return { minOrderCents: match.minOrderCents, additionalFeeCents: match.additionalFeeCents };
  }
}
