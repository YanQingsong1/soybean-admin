import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  CreateNodeCommand,
  DeleteNodeCommand,
  UpdateNodeCommand,
} from '@app/base-system/lib/bounded-contexts/iam/development-profile-node/commands/node.command';
import { ListNodesByProfileQuery } from '@app/base-system/lib/bounded-contexts/iam/development-profile-node/queries/list-nodes.query';

import { ApiRes } from '@lib/infra/rest/res.response';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { CreateNodeDto, UpdateNodeDto } from '../dto/node.dto';

@ApiTags('新锐生发展档案节点')
@Controller('development-profile-node')
export class DevelopmentProfileNodeController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
    private readonly prisma: PrismaService,
  ) {}

  @Get('by-profile/:profileId')
  @ApiOperation({ summary: '获取档案的所有节点' })
  async listByProfile(@Param('profileId') profileId: number) {
    const query = new ListNodesByProfileQuery(profileId);
    const result = await this.queryBus.execute(query);
    return ApiRes.success(result);
  }

  @Post()
  @ApiOperation({ summary: '新增节点' })
  async create(@Body() dto: CreateNodeDto) {
    const sortOrder = dto.sortOrder ?? 0;
    const command = new CreateNodeCommand(
      dto.profileId,
      dto.nodeType,
      dto.title ?? "",
      sortOrder,
      dto.nodeData ?? {},
    );
    const result = await this.commandBus.execute(command);
    return ApiRes.success(result);
  }

  @Put(':id')
  @ApiOperation({ summary: '更新节点' })
  async update(@Param('id') id: number, @Body() dto: UpdateNodeDto) {
    const command = new UpdateNodeCommand(
      id,
      dto.title ?? "",
      dto.sortOrder ?? 0,
      dto.nodeData ?? {},
    );
    const result = await this.commandBus.execute(command);
    return ApiRes.success(result);
  }

  @Delete(':id')
  @ApiOperation({ summary: '删除节点' })
  async delete(@Param('id') id: number) {
    const command = new DeleteNodeCommand(id);
    const result = await this.commandBus.execute(command);
    return ApiRes.success(result);
  }
}