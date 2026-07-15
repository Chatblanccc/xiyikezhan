import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { AdminOrderAction, FulfillmentType, OrderStatus, StaffRole } from '@xiyi/contracts';
import { StaffStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class AdminLoginDto {
  @IsString()
  @Length(1, 80)
  username!: string;

  @IsString()
  @Length(8, 200)
  password!: string;
}

export class PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize = 20;
}

export class AdminOrderQueryDto extends PaginationDto {
  @ApiPropertyOptional({ enum: OrderStatus })
  @IsOptional()
  @IsEnum(OrderStatus)
  status?: OrderStatus;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  keyword?: string;

  @IsOptional()
  @IsEnum(FulfillmentType)
  fulfillmentType?: FulfillmentType;

  @IsOptional()
  @IsDateString()
  from?: string;

  @IsOptional()
  @IsDateString()
  to?: string;
}

export class AdminActionDto {
  @ApiProperty({ enum: AdminOrderAction })
  @IsEnum(AdminOrderAction)
  action!: AdminOrderAction;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 300)
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 80)
  courierName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(7, 32)
  courierPhone?: string;
}

export class AdminRefundDto {
  @ApiPropertyOptional({ description: '省略则退还全部可退金额' })
  @IsOptional()
  @IsInt()
  @Min(1)
  amountCents?: number;

  @IsString()
  @Length(1, 300)
  reason!: string;
}

export class UpdateStoreConfigDto {
  @IsOptional() @IsString() @Length(1, 80) name?: string;
  @IsOptional() @IsString() @Length(0, 160) slogan?: string;
  @IsOptional() @IsString() @Length(1, 255) addressText?: string;
  @IsOptional() @Matches(/^(?:1\d{10}|0\d{2,3}-?\d{7,8})$/) contactPhone?: string;
  @IsOptional() @IsString() @Length(1, 80) businessHours?: string;
  @IsOptional() @IsBoolean() isOpen?: boolean;
  @IsOptional() @IsBoolean() acceptingOrders?: boolean;
  @IsOptional() @IsInt() @Min(1) @Max(240) estimatedMinutes?: number;
  @IsOptional() @IsInt() @Min(0) deliveryFeeCents?: number;
  @IsOptional() @IsInt() @Min(0) packagingFeeCents?: number;
  @IsOptional() @IsInt() @Min(0) freeDeliveryThresholdCents?: number | null;
  @IsOptional() @IsInt() @Min(0) promotionThresholdCents?: number | null;
  @IsOptional() @IsInt() @Min(0) promotionDiscountCents?: number;
}

export class CreateProductDto {
  @IsString() @Length(1, 100) categoryId!: string;
  @IsString() @Length(1, 80) name!: string;
  @IsString() @Length(0, 500) description!: string;
  @IsString() @Length(0, 5000) story!: string;
  @IsString() @Length(1, 12) unitLabel = '个';
  @IsUrl({ require_protocol: true }) imageUrl!: string;
  @IsInt() @Min(0) unitPriceCents!: number;
  @IsInt() @Min(0) stockQuantity!: number;
  @IsOptional() @IsBoolean() isFeatured = false;
  @IsOptional() @IsBoolean() active = true;
  @IsOptional() @IsInt() sortOrder = 0;
}

export class UpdateProductDto extends PartialType(CreateProductDto) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;
}

export class UpdateInventoryDto {
  @ApiProperty({ example: '2026-07-15' })
  @IsString()
  @Length(10, 10)
  inventoryDate!: string;

  @IsInt()
  @Min(0)
  totalQuantity!: number;
}

export class CreateDeliveryZoneDto {
  @IsString() @Length(1, 80) name!: string;
  @IsOptional() @IsString() @Length(1, 80) city?: string;
  @IsOptional() @IsString() @Length(1, 80) district?: string;
  @IsOptional() @IsString() @Length(1, 120) addressKeyword?: string;
  @IsOptional() @IsInt() @Min(0) minOrderCents = 0;
  @IsOptional() @IsInt() @Min(0) additionalFeeCents = 0;
  @IsOptional() @IsBoolean() active = true;
}

export class UpdateDeliveryZoneDto extends PartialType(CreateDeliveryZoneDto) {}

export class CreateStaffDto {
  @IsString() @Length(1, 80) username!: string;
  @IsString() @Length(1, 80) displayName!: string;
  @IsEnum(StaffRole) role!: StaffRole;
  @IsString() @Length(12, 200) password!: string;
}

export class UpdateStaffDto {
  @IsOptional() @IsString() @Length(1, 80) displayName?: string;
  @IsOptional() @IsEnum(StaffRole) role?: StaffRole;
  @IsOptional() @IsEnum(StaffStatus) status?: StaffStatus;
  @IsOptional() @IsString() @Length(12, 200) password?: string;
}
