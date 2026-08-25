import { Injectable } from '@nestjs/common';
import { Status } from '@prisma/client';

import {
  MenuProperties,
  MenuTreeProperties,
} from '@app/base-system/lib/bounded-contexts/iam/menu/domain/menu.read.model';
import { MenuReadRepoPort } from '@app/base-system/lib/bounded-contexts/iam/menu/ports/menu.read.repo-port';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

@Injectable()
export class MenuReadPostgresRepository implements MenuReadRepoPort {
  constructor(private prisma: PrismaService) {}

  async getChildrenMenuCount(id: number): Promise<number> {
    return this.prisma.sysMenu.count({
      where: {
        pid: id,
      },
    });
  }

  async getMenuById(id: number): Promise<Readonly<MenuProperties> | null> {
    return this.prisma.sysMenu.findUnique({
      where: { id },
    });
  }

  async findMenusByRoleCode(
    roleCode: string[],
    domain: string,
  ): Promise<Readonly<MenuProperties[]> | []> {
    const roles = await this.prisma.sysRole.findMany({
      where: {
        code: {
          in: roleCode,
        },
      },
      select: {
        id: true,
      },
    });

    const roleIds = roles.map((role) => role.id);

    if (roleIds.length === 0) {
      return [];
    }

    // 先用用户自身 domain 查询
    let roleMenus = await this.prisma.sysRoleMenu.findMany({
      where: {
        roleId: { in: roleIds },
        domain: domain,
      },
      select: {
        menuId: true,
      },
    });

    // fallback: 如果用户 domain 下没有菜单，回退到 built-in 域
    // 场景：菜单注册在 built-in，用户 domain 为 hubei 等子域
    if (roleMenus.length === 0 && domain !== 'built-in') {
      roleMenus = await this.prisma.sysRoleMenu.findMany({
        where: {
          roleId: { in: roleIds },
          domain: 'built-in',
        },
        select: {
          menuId: true,
        },
      });
    }

    const menuIds = roleMenus.map((rm) => rm.menuId);

    if (menuIds.length > 0) {
      return this.prisma.sysMenu.findMany({
        where: {
          id: { in: menuIds },
          status: Status.ENABLED,
        },
      });
    }

    return [];
  }

  async findMenusByRoleId(
    roleId: string,
    domain: string,
  ): Promise<Readonly<MenuProperties[]> | []> {
    // 先用用户自身 domain 查询
    let roleMenus = await this.prisma.sysRoleMenu.findMany({
      where: {
        roleId: roleId,
        domain: domain,
      },
      select: {
        menuId: true,
      },
    });

    // fallback: 用户 domain 下没有菜单，回退到 built-in
    if (roleMenus.length === 0 && domain !== 'built-in') {
      roleMenus = await this.prisma.sysRoleMenu.findMany({
        where: {
          roleId: roleId,
          domain: 'built-in',
        },
        select: {
          menuId: true,
        },
      });
    }

    const menuIds = roleMenus.map((rm) => rm.menuId);

    if (menuIds.length > 0) {
      return this.prisma.sysMenu.findMany({
        where: {
          id: { in: menuIds },
          status: Status.ENABLED,
          constant: false,
        },
      });
    }

    return [];
  }

  async getConstantRoutes(): Promise<Readonly<MenuProperties[]> | []> {
    return this.prisma.sysMenu.findMany({
      where: {
        constant: true,
        status: Status.ENABLED,
      },
    });
  }

  async findAll(): Promise<MenuTreeProperties[] | []> {
    return this.prisma.sysMenu.findMany();
  }

  async findAllConstantMenu(
    constant: boolean,
  ): Promise<MenuTreeProperties[] | []> {
    return this.prisma.sysMenu.findMany({
      where: {
        constant: constant,
      },
    });
  }

  async findMenusByIds(ids: number[]): Promise<MenuProperties[]> {
    return this.prisma.sysMenu.findMany({
      where: {
        id: {
          in: ids,
        },
      },
    });
  }

  async findMenuIdsByUserId(userId: string, domain: string): Promise<number[]> {
    const roleIds = await this.prisma.sysUserRole
      .findMany({
        where: {
          userId,
        },
        select: {
          roleId: true,
        },
      })
      .then((results) => results.map((item) => item.roleId));

    // 先用用户自身 domain 查询
    let menuResults = await this.prisma.sysRoleMenu
      .findMany({
        where: {
          roleId: {
            in: roleIds,
          },
          domain,
        },
        select: {
          menuId: true,
        },
      });

    // fallback: 用户 domain 下没有菜单，回退到 built-in
    if (menuResults.length === 0 && domain !== 'built-in') {
      menuResults = await this.prisma.sysRoleMenu
        .findMany({
          where: {
            roleId: {
              in: roleIds,
            },
            domain: 'built-in',
          },
          select: {
            menuId: true,
          },
        });
    }

    return menuResults.map((results) => results.menuId);
  }
}
