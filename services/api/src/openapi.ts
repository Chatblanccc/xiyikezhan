import { DocumentBuilder, type OpenAPIObject } from '@nestjs/swagger';

export const buildOpenApiConfig = (): Omit<OpenAPIObject, 'paths'> =>
  new DocumentBuilder()
    .setTitle('希夷客栈 API')
    .setDescription('顾客端、运营端和 CloudBase 定时任务共用的 v1 API')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', in: 'header', name: 'Idempotency-Key' }, 'idempotency')
    .build();
