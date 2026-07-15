import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { FulfillmentType } from '@xiyi/contracts';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsPhoneNumber,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class CartLineDto {
  @ApiProperty()
  @IsString()
  @Length(1, 100)
  productId!: string;

  @ApiProperty({ minimum: 1, maximum: 99 })
  @IsInt()
  @Min(1)
  @Max(99)
  quantity!: number;
}

export class DeliveryAddressDto {
  @ApiProperty()
  @IsString()
  @Length(1, 80)
  recipientName!: string;

  @ApiProperty()
  @IsPhoneNumber('CN')
  phone!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 80)
  province!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 80)
  city!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 80)
  district!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  detail!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLatitude()
  latitude?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsLongitude()
  longitude?: number;
}

export class CreateQuoteDto {
  @ApiProperty()
  @IsString()
  @Length(1, 100)
  storeId!: string;

  @ApiProperty({ enum: FulfillmentType })
  @IsEnum(FulfillmentType)
  fulfillmentType!: FulfillmentType;

  @ApiProperty({ type: [CartLineDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => CartLineDto)
  items!: CartLineDto[];

  @ApiPropertyOptional({ type: DeliveryAddressDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  address?: DeliveryAddressDto;
}
