import { ApiProperty } from '@nestjs/swagger';

export interface DevelopmentProfileNodeProperties {
  id: number;
  profileId: number;
  nodeType: string;
  title: string;
  sortOrder: number;
  nodeData: any;
}

export class DevelopmentProfileNodeReadModel {
  @ApiProperty({ description: 'ID' }) id: number;
  @ApiProperty({ description: '档案ID' }) profileId: number;
  @ApiProperty({ description: '节点类型' }) nodeType: string;
  @ApiProperty({ description: '节点标题' }) title: string;
  @ApiProperty({ description: '排序' }) sortOrder: number;
  @ApiProperty({ description: '节点数据' }) nodeData: Record<string, any> | null;
}