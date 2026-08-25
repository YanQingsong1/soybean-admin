import { ApiProperty } from '@nestjs/swagger';

export interface PromotionProperties {
  id: number;
  employeeId: string;
  name: string;
  gender: string;
  transferDate: Date;
  transferType: string;
  preCenter: string;
  preLevel: string;
  prePosition: string;
  postCenter: string;
  postLevel: string;
  postPosition: string;
  status: string;
}

export class PromotionReadModel {
  @ApiProperty({ description: 'ID' }) id: number;
  @ApiProperty({ description: '工号' }) employeeId: string;
  @ApiProperty({ description: '姓名' }) name: string;
  @ApiProperty({ description: '性别' }) gender: string;
  @ApiProperty({ description: '异动日期' }) transferDate: Date;
  @ApiProperty({ description: '异动类型' }) transferType: string;
  @ApiProperty({ description: '异动前所在中心' }) preCenter: string;
  @ApiProperty({ description: '异动前职级' }) preLevel: string;
  @ApiProperty({ description: '异动前岗位' }) prePosition: string;
  @ApiProperty({ description: '异动后所在中心' }) postCenter: string;
  @ApiProperty({ description: '异动后职级' }) postLevel: string;
  @ApiProperty({ description: '异动后岗位' }) postPosition: string;
  @ApiProperty({ description: '在职状态' }) status: string;
}
