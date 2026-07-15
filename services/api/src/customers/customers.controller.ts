import { Controller, Delete, HttpCode, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { CustomerRequest } from '../auth/auth.types.js';
import { CustomerAuthGuard } from '../auth/customer-auth.guard.js';
import { CustomersService } from './customers.service.js';

@ApiTags('customers')
@ApiBearerAuth()
@UseGuards(CustomerAuthGuard)
@Controller('v1/customers')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Delete('me')
  @HttpCode(204)
  @ApiOperation({ summary: '注销当前账号；匿名化身份资料并保留法定交易记录' })
  async deleteMe(@Req() request: CustomerRequest): Promise<void> {
    await this.customers.deleteMe(request.customer.id);
  }
}
