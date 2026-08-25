import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { UserProperties } from '@app/base-system/lib/bounded-contexts/iam/authentication/domain/user.read.model';
import { UserReadRepoPort } from '@app/base-system/lib/bounded-contexts/iam/authentication/ports/user.read.repo-port';
import { PageUsersQuery } from '@app/base-system/lib/bounded-contexts/iam/authentication/queries/page-users.query';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { PROVINCE_SCOPE_STORAGE } from '@lib/shared/prisma/province-scope';

@Injectable()
export class UserReadRepository implements UserReadRepoPort {
  constructor(private prisma: PrismaService) {}

  async findUserById(id: string): Promise<UserProperties | null> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, () =>
      this.prisma.sysUser.findUnique({
        where: { id },
      }),
    );
  }

  async findUserIdsByRoleId(roleId: string): Promise<string[]> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      const results = await this.prisma.sysUserRole.findMany({
        where: { roleId },
        select: { userId: true },
      });
      return results.map(item => item.userId);
    });
  }

  async findUsersByIds(ids: string[]): Promise<UserProperties[]> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, () =>
      this.prisma.sysUser.findMany({
        where: { id: { in: ids } },
      }),
    );
  }

  private readonly USER_ESSENTIAL_FIELDS = {
    id: true,
    username: true,
    domain: true,
    province: true,
    avatar: true,
    email: true,
    phoneNumber: true,
    nickName: true,
    status: true,
    createdAt: true,
    createdBy: true,
    updatedAt: true,
    updatedBy: true,
    password: false,
  };

  async findUserByIdentifier(identifier: string): Promise<UserProperties | null> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, () =>
      this.prisma.sysUser.findFirst({
        where: {
          OR: [
            { username: identifier },
            { email: identifier },
            { phoneNumber: identifier },
          ],
        },
      }),
    );
  }

  /**
   * 后台用户管理分页：
   *  - 这是"管理员跨用户查看"的后台接口，本身不应被业务数据隔离影响；
   *  - 全部用 bypassIsolation 包住，保证：
   *    1) 激活在湖北的管理员也能看到河南的用户；
   *    2) 用户的 sysUserProvince 记录不会因为当前激活省区被悄悄过滤（关键！否则"分配了两个省区却只显示一个"）。
   */
  async pageUsers(
    query: PageUsersQuery,
  ): Promise<PaginationResult<UserProperties>> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      const where: Prisma.SysUserWhereInput = {};

      if (query.username) where.username = { contains: query.username };
      if (query.nickName) where.nickName = { contains: query.nickName };
      if (query.status) where.status = query.status;

      // 省区搜索：显式条件 → 直接用 (sysUserProvince.some 匹配 OR sys_user.province)
      if (query.province) {
        where.OR = [
          { userProvinces: { some: { province: query.province } } },
          { province: query.province },
        ];
      }

      const users = await this.prisma.sysUser.findMany({
        where,
        skip: (query.current - 1) * query.size,
        take: query.size,
        select: this.USER_ESSENTIAL_FIELDS,
        orderBy: [{ createdAt: 'desc' }],
      });

      const total = await this.prisma.sysUser.count({ where });

      // 批量补充 provinces（注意：已 bypass 隔离，能读到这个用户被分配的所有省区，不是只有激活的那个）
      let records: UserProperties[] = users as UserProperties[];
      if (users.length > 0) {
        const ids = users.map(u => u.id);
        const rows = await this.prisma.sysUserProvince.findMany({
          where: { userId: { in: ids } },
          select: { userId: true, province: true },
        });
        const byUser = new Map<string, string[]>();
        for (const r of rows) {
          const arr = byUser.get(r.userId) ?? [];
          arr.push(r.province);
          byUser.set(r.userId, arr);
        }

        // 批量补充角色信息
        const userRoleRows = await this.prisma.sysUserRole.findMany({
          where: { userId: { in: ids } },
          select: { userId: true, roleId: true },
        });
        const roleIds = [...new Set(userRoleRows.map(ur => ur.roleId))];
        const roleMap = new Map<string, { id: string; name: string; code: string }>();
        if (roleIds.length > 0) {
          const roles = await this.prisma.sysRole.findMany({
            where: { id: { in: roleIds } },
            select: { id: true, name: true, code: true },
          });
          for (const r of roles) {
            roleMap.set(r.id, { id: r.id, name: r.name, code: r.code });
          }
        }
        const userRolesMap = new Map<string, { id: string; name: string; code: string }[]>();
        for (const ur of userRoleRows) {
          const role = roleMap.get(ur.roleId);
          if (role) {
            const arr = userRolesMap.get(ur.userId) ?? [];
            arr.push(role);
            userRolesMap.set(ur.userId, arr);
          }
        }

        records = users.map((u: any) => {
          const list = byUser.get(u.id) ?? (u.province ? [u.province] : ['henan']);
          const uniq = Array.from(new Set(list));
          const userRoles = userRolesMap.get(u.id) ?? [];
          return {
            ...u,
            activeProvince: u.province,
            provinces: uniq.length ? uniq : u.province ? [u.province] : ['henan'],
            roles: userRoles,
          };
        });
      }

      return new PaginationResult<UserProperties>(
        query.current,
        query.size,
        total,
        records,
      );
    });
  }

  async getUserByUsername(username: string): Promise<Readonly<UserProperties> | null> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, () =>
      this.prisma.sysUser.findUnique({ where: { username } }),
    );
  }

  async findRolesByUserId(userId: string): Promise<Set<string>> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      const userRoles = await this.prisma.sysUserRole.findMany({
        where: { userId },
        select: { roleId: true },
      });
      const roleIds = userRoles.map(ur => ur.roleId);
      const roles = await this.prisma.sysRole.findMany({
        where: { id: { in: roleIds } },
        select: { code: true },
      });
      return new Set(roles.map(r => r.code));
    });
  }

  /**
   * 查当前登录用户被分配的省区列表：
   *  - 切换激活省区后，后续请求都会带 x-active-province=新值；
   *  - 如果 SysUserProvince.findMany 被隔离钩子命中，会只查出"当前激活省区"那一条 → 再也切不回去；
   *  - 因此这里强制 bypassIsolation，确保永远查的是全量分配。
   */
  async findProvincesByUserId(userId: string): Promise<string[]> {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      const rows = await this.prisma.sysUserProvince.findMany({
        where: { userId },
        select: { province: true },
      });
      if (rows.length > 0) {
        return Array.from(new Set(rows.map(r => r.province)));
      }
      const user = await this.prisma.sysUser.findUnique({
        where: { id: userId },
        select: { province: true },
      });
      if (user?.province) return [user.province];
      return ['henan'];
    });
  }
}
