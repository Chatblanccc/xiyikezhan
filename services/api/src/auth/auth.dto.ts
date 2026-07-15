import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class WechatLoginDto {
  @ApiProperty({ description: 'wx.login 返回的临时 code' })
  @IsString()
  @Length(3, 256)
  code!: string;
}

export class WechatPhoneDto {
  @ApiProperty({ description: 'getPhoneNumber 返回的动态 code；只可使用一次' })
  @IsString()
  @Length(3, 256)
  code!: string;
}
