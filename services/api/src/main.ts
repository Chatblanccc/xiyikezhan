import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { requestContextMiddleware } from './common/request-context.middleware.js';
import { buildOpenApiConfig } from './openapi.js';
import { rateLimitMiddleware, securityHeadersMiddleware } from './common/security.middleware.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  app.use(requestContextMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(rateLimitMiddleware);
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: true },
  }));
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
  const config = app.get(ConfigService);
  const corsOrigins = config.getOrThrow<string>('CORS_ORIGINS').split(',').map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({ origin: corsOrigins, credentials: true });

  if (config.getOrThrow<string>('NODE_ENV') !== 'production') {
    const document = SwaggerModule.createDocument(
      app,
      buildOpenApiConfig(),
    );
    SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'docs-json' });
  }

  await app.listen(config.getOrThrow<number>('PORT'), '0.0.0.0');
}

void bootstrap();
