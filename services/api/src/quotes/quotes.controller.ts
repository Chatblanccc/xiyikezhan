import { Body, Controller, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { QuoteResponse } from '@xiyi/contracts';
import { CreateQuoteDto } from './quote.dto.js';
import { QuotesService } from './quotes.service.js';

@ApiTags('quotes')
@Controller('v1/quotes')
export class QuotesController {
  constructor(private readonly quotes: QuotesService) {}

  @Post()
  @ApiOperation({ summary: '服务端校验库存、配送范围并生成短期有效报价' })
  create(@Body() input: CreateQuoteDto): Promise<QuoteResponse> {
    return this.quotes.create(input);
  }
}
