import { HttpStatus, Injectable } from '@nestjs/common';
import { OrderStatus, RefundStatus } from '@xiyi/contracts';
import { ApiError } from '../common/http-error.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService) {}

  async deleteMe(customerId: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const locked = await tx.customer.updateMany({
        where: { id: customerId, deletedAt: null },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0) return;
      const [activeOrders, activeRefunds] = await Promise.all([
        tx.order.count({
          where: {
            customerId,
            status: { notIn: [OrderStatus.CLOSED, OrderStatus.COMPLETED, OrderStatus.REFUNDED] },
          },
        }),
        tx.refund.count({
          where: {
            order: { customerId },
            status: { in: [RefundStatus.REQUESTED, RefundStatus.PROCESSING] },
          },
        }),
      ]);
      if (activeOrders + activeRefunds > 0) {
        throw new ApiError(
          'ACCOUNT_DELETION_BLOCKED',
          '仍有未完成订单或退款，请处理完成后再注销；如需帮助请联系客服。',
          HttpStatus.CONFLICT,
          { activeOrderCount: activeOrders, activeRefundCount: activeRefunds },
        );
      }
      await tx.customer.updateMany({
        where: { id: customerId, deletedAt: null },
        data: {
          wechatOpenId: null,
          phone: null,
          nickname: null,
          deletedAt: new Date(),
          tokenVersion: { increment: 1 },
        },
      });
    });
  }
}
