import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';

process.env.NODE_ENV ??= 'test';
process.env.DATABASE_URL ??= 'mysql://schema-only:schema-only@127.0.0.1:3306/schema_only';
process.env.ADMIN_JWT_SECRET ??= 'schema-only-admin-secret-32-characters';
process.env.CUSTOMER_JWT_SECRET ??= 'schema-only-customer-secret-32-chars';
process.env.INTERNAL_JOB_TOKEN ??= 'schema-only-job-token-32-characters';
process.env.PAYMENT_PROVIDER ??= 'mock';

const { AppModule } = await import('./app.module.js');
const { buildOpenApiConfig } = await import('./openapi.js');

const app = await NestFactory.create(AppModule, { logger: ['error'], abortOnError: false });
const document = SwaggerModule.createDocument(app, buildOpenApiConfig());
await writeFile(resolve(process.cwd(), 'openapi.json'), `${JSON.stringify(document, null, 2)}\n`, 'utf8');
await app.close();
