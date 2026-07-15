import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CatalogResponse } from '@xiyi/contracts';
import { CatalogService } from './catalog.service.js';

@ApiTags('catalog')
@Controller('v1/stores')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get(':storeId/catalog')
  @ApiOperation({ summary: '获取门店目录和今日库存' })
  getCatalog(@Param('storeId') storeId: string): Promise<CatalogResponse> {
    return this.catalog.getCatalog(storeId);
  }
}
