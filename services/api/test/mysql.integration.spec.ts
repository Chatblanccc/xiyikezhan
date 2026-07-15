import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaClient } from '@prisma/client';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

const prisma = new PrismaClient();
const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
const storeId = `it-store-${suffix}`;
const categoryId = `it-category-${suffix}`;
const productId = `it-product-${suffix}`;
const skuId = `it-sku-${suffix}`;
const inventoryDate = new Date('2030-01-02T00:00:00.000Z');
let app: INestApplication;

describe('MySQL production invariants', () => {
  beforeAll(async () => {
    await prisma.store.create({
      data: {
        id: storeId,
        name: '集成测试门店',
        slogan: '仅用于隔离测试',
        addressText: '测试地址',
        contactPhone: '075588886666',
        businessHours: '00:00–23:59',
      },
    });
    await prisma.category.create({ data: { id: categoryId, storeId, name: '测试分类' } });
    await prisma.product.create({
      data: {
        id: productId,
        storeId,
        categoryId,
        name: '并发库存商品',
        description: '验证数据库原子扣减',
        story: 'integration-only',
        imageUrl: 'https://assets.example.invalid/integration.webp',
        skus: {
          create: {
            id: skuId,
            unitPriceCents: 100,
            stockQuantity: 10,
            isDefault: true,
          },
        },
      },
    });
    await prisma.dailyInventory.create({
      data: {
        storeId,
        skuId,
        inventoryDate,
        totalQuantity: 10,
        remainingQuantity: 10,
      },
    });

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await prisma.idempotencyKey.deleteMany({ where: { scope: `integration:${suffix}` } });
    await prisma.store.delete({ where: { id: storeId } });
    await prisma.$disconnect();
  });

  it('never reserves more units than remain under concurrent transactions', async () => {
    const attempts = await Promise.all(Array.from({ length: 30 }, () =>
      prisma.$transaction((tx) => tx.dailyInventory.updateMany({
        where: { storeId, skuId, inventoryDate, remainingQuantity: { gte: 1 } },
        data: {
          remainingQuantity: { decrement: 1 },
          reservedQuantity: { increment: 1 },
          version: { increment: 1 },
        },
      })),
    ));
    expect(attempts.reduce((sum, result) => sum + result.count, 0)).toBe(10);
    const inventory = await prisma.dailyInventory.findUniqueOrThrow({
      where: { storeId_skuId_inventoryDate: { storeId, skuId, inventoryDate } },
    });
    expect(inventory).toMatchObject({ remainingQuantity: 0, reservedQuantity: 10, version: 10 });
  });

  it('enforces one durable idempotency record under concurrent inserts', async () => {
    const scope = `integration:${suffix}`;
    const writes = await Promise.allSettled(Array.from({ length: 12 }, () =>
      prisma.idempotencyKey.create({
        data: {
          scope,
          key: 'same-request',
          requestHash: 'same-payload',
          expiresAt: new Date(Date.now() + 60_000),
        },
      }),
    ));
    expect(writes.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.idempotencyKey.count({ where: { scope, key: 'same-request' } })).toBe(1);
  });

  it('serves the database-backed health endpoint through Nest', async () => {
    await request(app.getHttpServer()).get('/health').expect(200).expect(({ body }) => {
      expect(body).toMatchObject({ status: 'ok', database: 'ok' });
    });
  });
});
