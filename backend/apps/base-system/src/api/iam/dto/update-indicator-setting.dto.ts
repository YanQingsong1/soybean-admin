import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

class IndicatorSettingItem {
  @ApiProperty({ description: '时间段，如 2025-06 或 2025-Q2' })
  @IsString()
  period: string;

  @ApiProperty({ description: '中心名称，省区指标传 null', required: false })
  @IsOptional()
  @IsString()
  center?: string | null;

  @ApiProperty({ description: '目标值' })
  @IsNumber()
  @Min(0)
  target: number;

  @ApiProperty({ description: '基础值' })
  @IsNumber()
  @Min(0)
  basic: number;
}

export class UpdateIndicatorSettingDto {
  @ApiProperty({ description: '指标设置列表', type: [IndicatorSettingItem] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IndicatorSettingItem)
  settings: IndicatorSettingItem[];
}
