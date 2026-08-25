import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { Prisma } from '@prisma/client';

import { EndpointProperties } from '@app/base-system/lib/bounded-contexts/api-endpoint/api-endpoint/domain/endpoint.read.model';
import { FindEndpointsByIdsQuery } from '@app/base-system/lib/bounded-contexts/api-endpoint/api-endpoint/queries/endpoints.by-ids.query';
import { DomainProperties } from '@app/base-system/lib/bounded-contexts/iam/domain/domain/domain.read.model';
import { FindDomainByCodeQuery } from '@app/base-system/lib/bounded-contexts/iam/domain/queries/domain.by-code.query';
import { MenuProperties } from '@app/base-system/lib/bounded-contexts/iam/menu/domain/menu.read.model';
import { MenuIdsByRoleIdAndDomainQuery } from '@app/base-system/lib/bounded-contexts/iam/menu/queries/menu-ids.by-role_id&domain.query';
import { MenusByIdsQuery } from '@app/base-system/lib/bounded-contexts/iam/menu/queries/menus.by-ids.query';
import { RoleProperties } from '@app/base-system/lib/bounded-contexts/iam/role/domain/role.read.model';
import { FindRoleByIdQuery } from '@app/base-system/lib/bounded-contexts/iam/role/queries/role.by-id.query';

import { AuthZRBACService } from '@lib/infra/casbin';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { RoleAssignPermissionCommand } from '../../commands/role-assign-permission.command';
import { RoleAssignRouteCommand } from '../../commands/role-assign-route.command';
import { RoleAssignUserCommand } from '../../commands/role-assign-user.command';
import { UserProperties } from '../../domain/user.read.model';
import { UserIdsByRoleIdQuery } from '../../queries/user-ids.by-role_id.query';
import { UsersByIdsQuery } from '../../queries/users.by-ids.query';

@Injectable()
export class AuthorizationService {
  constructor(
    private readonly queryBus: QueryBus,
    private readonly authZRBACService: AuthZRBACService,
    private readonly prisma: PrismaService,
  ) {}

  async assignPermission(command: RoleAssignPermissionCommand) {
    const { domainCode, roleCode } = await this.checkDomainAndRole(
      command.domain,
      command.roleId,
    );

    const permissions = await this.queryBus.execute<
      FindEndpointsByIdsQuery,
      EndpointProperties[]
    >(new FindEndpointsByIdsQuery(command.permissions));
    if (!permissions.length) {
      throw new NotFoundException('One or more permissions not found.');
    }

    const existingPermissions =
      await this.authZRBACService.enforcer.getFilteredPolicy(
        0,
        roleCode,
        '',
        '',
        domainCode,
      );

    await this.syncRolePermissions(
      roleCode,
      domainCode,
      permissions,
      existingPermissions,
    );
  }

  async assignRoutes(command: RoleAssignRouteCommand) {
    const { domainCode, roleId } = await this.checkDomainAndRole(
      command.domain,
      command.roleId,
    );

    const routes = await this.queryBus.execute<
      MenusByIdsQuery,
      MenuProperties[]
    >(new MenusByIdsQuery(command.menuIds));
    if (!routes.length) {
      throw new NotFoundException('One or more routes not found.');
    }

    const existingRouteIds = await this.queryBus.execute<
      MenuIdsByRoleIdAndDomainQuery,
      number[]
    >(new MenuIdsByRoleIdAndDomainQuery(roleId, domainCode));

    // 先对传入的 menuIds 去重，避免同一请求里重复值导致 createMany 冲突
    const uniqueMenuIds = Array.from(new Set(command.menuIds));

    const newRouteIds = uniqueMenuIds.filter(
      (id) => !existingRouteIds.includes(id),
    );
    const routeIdsToDelete = existingRouteIds.filter(
      (id) => !uniqueMenuIds.includes(id),
    );

    try {
      const operations: Prisma.PrismaPromise<any>[] = [];

      // 新增：用 createMany + skipDuplicates 原子跳过已存在的 (roleId, menuId, domain)
      // 这样即使差集计算遗漏（并发/重复提交），也不会触发 P2002
      if (newRouteIds.length > 0) {
        operations.push(
          this.prisma.sysRoleMenu.createMany({
            data: newRouteIds.map((routeId) => ({
              roleId: roleId,
              menuId: routeId,
              domain: domainCode,
            })),
            skipDuplicates: true,
          }),
        );
      }

      // 删除：合并成一条 where menuId IN (...)，比逐条发请求更可靠也更快
      if (routeIdsToDelete.length > 0) {
        operations.push(
          this.prisma.sysRoleMenu.deleteMany({
            where: {
              roleId: roleId,
              domain: domainCode,
              menuId: { in: routeIdsToDelete },
            },
          }),
        );
      }

      if (operations.length > 0) {
        await this.prisma.$transaction(operations);
      }
    } catch (err) {
      // 兜底：如果 skipDuplicates 之外仍命中唯一冲突（极端场景），返回友好提示
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new BadRequestException(
          '部分路由已分配给该角色，请刷新后重试。',
        );
      }
      throw err;
    }
  }

  async assignUsers(command: RoleAssignUserCommand) {
    await this.checkRole(command.roleId);

    const users = await this.queryBus.execute<
      UsersByIdsQuery,
      UserProperties[]
    >(new UsersByIdsQuery(command.userIds));
    if (!users.length) {
      throw new NotFoundException('One or more users not found.');
    }

    const existingUserIds = await this.queryBus.execute<
      UserIdsByRoleIdQuery,
      string[]
    >(new UserIdsByRoleIdQuery(command.roleId));

    // 先对传入的 userIds 去重，避免同一请求里重复值导致 createMany 冲突
    const uniqueUserIds = Array.from(new Set(command.userIds));

    const newUserIds = uniqueUserIds.filter(
      (id) => !existingUserIds.includes(id),
    );
    const userIdsToDelete = existingUserIds.filter(
      (id) => !uniqueUserIds.includes(id),
    );

    try {
      const operations: Prisma.PrismaPromise<any>[] = [];

      // 新增：createMany + skipDuplicates 跳过已存在的 (userId, roleId)
      if (newUserIds.length > 0) {
        operations.push(
          this.prisma.sysUserRole.createMany({
            data: newUserIds.map((userId) => ({
              roleId: command.roleId,
              userId: userId,
            })),
            skipDuplicates: true,
          }),
        );
      }

      // 删除：合并成一条 where userId IN (...)
      if (userIdsToDelete.length > 0) {
        operations.push(
          this.prisma.sysUserRole.deleteMany({
            where: {
              roleId: command.roleId,
              userId: { in: userIdsToDelete },
            },
          }),
        );
      }

      if (operations.length > 0) {
        await this.prisma.$transaction(operations);
      }
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new BadRequestException(
          '部分用户已分配给该角色，请刷新后重试。',
        );
      }
      throw err;
    }
  }

  private async checkDomainAndRole(domainCode: string, roleId: string) {
    const domain = await this.queryBus.execute<
      FindDomainByCodeQuery,
      Readonly<DomainProperties> | null
    >(new FindDomainByCodeQuery(domainCode));
    if (!domain) {
      throw new NotFoundException('Domain not found.');
    }

    const { roleCode } = await this.checkRole(roleId);

    return { domainCode: domain.code, roleId, roleCode };
  }

  private async checkRole(roleId: string) {
    const role = await this.queryBus.execute<
      FindRoleByIdQuery,
      Readonly<RoleProperties> | null
    >(new FindRoleByIdQuery(roleId));
    if (!role) {
      throw new NotFoundException('Role not found.');
    }

    return { roleCode: role.code };
  }

  private async syncRolePermissions(
    roleCode: string,
    domain: string,
    newPermissions: EndpointProperties[],
    existingPermissions: string[][],
  ): Promise<void> {
    // 转换新权限为 Casbin 策略格式
    const newPermSet = new Set(
      newPermissions.map((perm) =>
        JSON.stringify([roleCode, perm.resource, perm.action, domain, 'allow']),
      ),
    );

    const existingPermSet = new Set(
      existingPermissions.map((perm) => JSON.stringify(perm)),
    );

    // 删除在新权限中不存在的现有权限
    for (const perm of existingPermissions) {
      if (!newPermSet.has(JSON.stringify(perm))) {
        await this.authZRBACService.enforcer.removeFilteredPolicy(
          0,
          roleCode,
          perm[1],
          perm[2],
          domain,
        );
      }
    }

    // 添加不存在的新权限
    for (const perm of newPermissions) {
      const permArray = [roleCode, perm.resource, perm.action, domain, 'allow'];
      if (!existingPermSet.has(JSON.stringify(permArray))) {
        await this.authZRBACService.enforcer.addPermissionForUser(
          roleCode,
          perm.resource,
          perm.action,
          domain,
        );
      }
    }
  }
}
