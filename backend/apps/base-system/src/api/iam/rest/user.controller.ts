import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Request,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';

import { UserCreateCommand } from '@app/base-system/lib/bounded-contexts/iam/authentication/commands/user-create.command';
import { UserDeleteCommand } from '@app/base-system/lib/bounded-contexts/iam/authentication/commands/user-delete.command';
import { UserUpdateCommand } from '@app/base-system/lib/bounded-contexts/iam/authentication/commands/user-update.command';
import { UserAssignRoleCommand } from '@app/base-system/lib/bounded-contexts/iam/authentication/commands/user-assign-role.command';
import {
  UserProperties,
  UserReadModel,
} from '@app/base-system/lib/bounded-contexts/iam/authentication/domain/user.read.model';
import { PageUsersQuery } from '@app/base-system/lib/bounded-contexts/iam/authentication/queries/page-users.query';

import { ApiResponseDoc } from '@lib/infra/decorators/api-result.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PaginationResult } from '@lib/shared/prisma/pagination';

import { PageUsersDto } from '../dto/page-users.dto';
import { UserAssignRoleDto } from '../dto/user-assign-role.dto';
import { UserCreateDto, UserUpdateDto } from '../dto/user.dto';

@ApiTags('User - Module')
@Controller('user')
export class UserController {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly commandBus: CommandBus,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Retrieve Paginated Users',
  })
  @ApiResponseDoc({ type: UserReadModel, isPaged: true })
  async page(
    @Query() queryDto: PageUsersDto,
  ): Promise<ApiRes<PaginationResult<UserProperties>>> {
    const query = new PageUsersQuery({
      current: queryDto.current,
      size: queryDto.size,
      username: queryDto.username,
      nickName: queryDto.nickName,
      status: queryDto.status,
      province: queryDto.province,
    });
    const result = await this.queryBus.execute<
      PageUsersQuery,
      PaginationResult<UserProperties>
    >(query);
    return ApiRes.success(result);
  }

  @Post()
  @ApiOperation({ summary: 'Create a New User' })
  @ApiResponse({
    status: 201,
    description: 'The user has been successfully created.',
  })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  async createUser(
    @Body() dto: UserCreateDto,
    @Request() req: any,
  ): Promise<ApiRes<{ id: string }>> {
    // 规则：不再支持"默认激活省区"单独指定，激活省区统一取 provinces[0]
    // 前端没有传也兼容 dto.province（仅作为 provinces 空时的单省区兜底），最终激活仍是数组第一项。
    const provinces =
      Array.isArray(dto.provinces) && dto.provinces.length > 0
        ? Array.from(new Set(dto.provinces))
        : dto.province
          ? [dto.province]
          : ['henan'];
    const province = provinces[0];
    const userId = await this.commandBus.execute<
      UserCreateCommand,
      string
    >(
      new UserCreateCommand(
        dto.username,
        dto.password,
        dto.domain,
        province,
        provinces,
        dto.nickName,
        dto.avatar,
        dto.email,
        dto.phoneNumber,
        req.user.uid,
      ),
    );
    return ApiRes.success({ id: userId });
  }

  @Put()
  @ApiOperation({ summary: 'Update a User' })
  @ApiResponse({
    status: 201,
    description: 'The user has been successfully updated.',
  })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  async updateUser(
    @Body() dto: UserUpdateDto,
    @Request() req: any,
  ): Promise<ApiRes<null>> {
    // 规则：provinces 有值 → 激活省区 = 第一项；
    //       provinces 空数组（前端未改动分配）→ 激活省区保留原来的 sys_user.province；
    //       兼容老前端：dto.province 有值时仅在"分配没改、但用户希望显式写一次"时生效。
    const provinces = Array.isArray(dto.provinces)
      ? Array.from(new Set(dto.provinces))
      : [];
    const province =
      provinces.length > 0
        ? provinces[0]
        : dto.province || 'henan';
    await this.commandBus.execute(
      new UserUpdateCommand(
        dto.id,
        dto.username,
        dto.nickName,
        province,
        provinces,
        dto.avatar,
        dto.email,
        dto.phoneNumber,
        req.user.uid,
        dto.status,
      ),
    );
    return ApiRes.ok();
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a User' })
  @ApiResponse({
    status: 201,
    description: 'The user has been successfully deleted.',
  })
  @ApiResponse({ status: 403, description: 'Forbidden.' })
  async deleteUser(@Param('id') id: string): Promise<ApiRes<null>> {
    await this.commandBus.execute(new UserDeleteCommand(id));
    return ApiRes.ok();
  }

  @Post('assign-roles')
  @ApiOperation({
    summary: 'Assign Roles to User',
    description: 'Assigns a set of roles to a specified user.',
  })
  async assignRoles(@Body() dto: UserAssignRoleDto): Promise<ApiRes<null>> {
    await this.commandBus.execute(
      new UserAssignRoleCommand(dto.userId, dto.roleIds),
    );
    return ApiRes.ok();
  }
}
