import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsPhoneNumber, IsString, Length, Max, Min, ValidateNested } from 'class-validator';
import { DeliveryAddressDto } from '../quotes/quote.dto.js';

export class CreateOrderDto {
  @ApiProperty()
  @IsString()
  @Length(1, 100)
  quoteId!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 80)
  contactName!: string;

  @ApiPropertyOptional({ description: '可省略，服务端优先使用已授权手机号；手工填写时必须为中国大陆手机号' })
  @IsOptional()
  @IsPhoneNumber('CN')
  contactPhone?: string;

  @ApiPropertyOptional({ type: DeliveryAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  address?: DeliveryAddressDto;

  @ApiProperty()
  @IsBoolean()
  utensilRequired!: boolean;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @Length(0, 500)
  note!: string;
}

export class CustomerOrderQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @ApiPropertyOptional({ default: 20, maximum: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  pageSize = 20;
}
