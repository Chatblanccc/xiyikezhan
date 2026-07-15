import type { Prisma } from '@prisma/client';
import {
  FulfillmentType,
  OrderStatus,
  PaymentStatus,
  asMoneyCents,
  type OrderDetail,
} from '@xiyi/contracts';

export const orderDetailInclude = {
  store: true,
  items: { orderBy: { id: 'asc' } },
  events: { orderBy: { createdAt: 'asc' } },
  fulfillment: true,
} satisfies Prisma.OrderInclude;

export type OrderWithDetails = Prisma.OrderGetPayload<{ include: typeof orderDetailInclude }>;

const maskPhone = (phone: string): string =>
  phone.length >= 7 ? `${phone.slice(0, 3)}****${phone.slice(-4)}` : '****';

export function presentOrder(order: OrderWithDetails): OrderDetail {
  const items = order.items.map((line) => ({
    productId: line.productId as OrderDetail['items'][number]['productId'],
    skuId: line.skuId as OrderDetail['items'][number]['skuId'],
    name: line.name,
    imageUrl: line.imageUrl,
    unitPriceCents: asMoneyCents(line.unitPriceCents),
    quantity: line.quantity,
    subtotalCents: asMoneyCents(line.subtotalCents),
  }));
  const address = order.addressSnapshot as Record<string, unknown> | null;
  return {
    id: order.id as OrderDetail['id'],
    orderNumber: order.orderNumber,
    storeId: order.storeId as OrderDetail['storeId'],
    storeName: order.store.name,
    status: order.status as OrderStatus,
    paymentStatus: order.paymentStatus as PaymentStatus,
    fulfillmentType: order.fulfillmentType as FulfillmentType,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    items,
    payableCents: asMoneyCents(order.payableCents),
    createdAt: order.createdAt.toISOString(),
    expectedAt: order.expectedAt?.toISOString(),
    pickupCode: order.pickupCode ?? undefined,
    contactName: order.contactName,
    contactPhoneMasked: maskPhone(order.contactPhone),
    addressText: address
      ? [address.province, address.city, address.district, address.detail].filter(Boolean).join('')
      : undefined,
    utensilRequired: order.utensilRequired,
    note: order.note,
    itemSubtotalCents: asMoneyCents(order.itemSubtotalCents),
    packagingFeeCents: asMoneyCents(order.packagingFeeCents),
    deliveryFeeCents: asMoneyCents(order.deliveryFeeCents),
    discountCents: asMoneyCents(order.discountCents),
    events: order.events.map((event) => ({
      id: event.id,
      type: event.type,
      title: event.title,
      detail: event.detail ?? undefined,
      createdAt: event.createdAt.toISOString(),
    })),
    courier: order.fulfillment?.courierName && order.fulfillment.courierPhone
      ? {
          name: order.fulfillment.courierName,
          phoneMasked: maskPhone(order.fulfillment.courierPhone),
          phone: order.fulfillment.courierPhone,
        }
      : undefined,
  };
}
