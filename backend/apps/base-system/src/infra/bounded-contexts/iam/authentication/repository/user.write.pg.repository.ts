import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { User } from '@app/base-system/lib/bounded-contexts/iam/authentication/domain/user';
import { UserWriteRepoPort } from '@app/base-system/lib/bounded-contexts/iam/authentication/ports/user.write.repo-port';

import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { PROVINCE_SCOPE_STORAGE } from '@lib/shared/prisma/province-scope';

/**
 * SysUser 唯一约束字段/约束名 -> 友好中文名的映射。
 * 【设计】：虽然 schema.prisma 已经去掉了 email / phoneNumber 的 @unique，
 * 但这里仍然保留它们的识别能力：
 *  - 过渡阶段 DB 里的两个旧唯一索引可能还没来得及删除；
 *  - 将来若再次启用也无需改代码。
 */
const UNIQUE_FIELD_LABEL: Record<string, string> = {
  id: 'ID',
  username: '用户名',
  email: '邮箱',
  phoneNumber: '手机号',
  // PostgreSQL 返回约束名的场景兜底
  sys_user_pkey: 'ID',
};

/**
 * 解析 Prisma P2002 错误的 target 字段。
 * Prisma 不同版本 / 不同驱动下 meta.target 可能是 string、string[]，也可能缺失。
 */
function resolveUniqueTargets(target: unknown): string[] {
  if (Array.isArray(target)) return target.filter((t): t is string => typeof t === 'string');
  if (typeof target === 'string' && target) return [target];
  return [];
}

/**
 * 将 P2002 的 meta.target 解析为已知友好字段名。
 * 如果能识别出具体字段就返回中文名列表；识别不出返回空数组。
 */
function mapTargetsToLabels(target: unknown): string[] {
  const raw = resolveUniqueTargets(target);
  const labels: string[] = [];
  for (const t of raw) {
    // Prisma 里可能返回 modelName_fieldName 形式，兼容一下
    const stripped = t.includes('.') ? t.split('.').pop()! : t;
    const label = UNIQUE_FIELD_LABEL[stripped] ?? UNIQUE_FIELD_LABEL[t];
    if (label) labels.push(label);
  }
  return Array.from(new Set(labels));
}

@Injectable()
export class UserWriteRepository implements UserWriteRepoPort {
  private readonly logger = new Logger(UserWriteRepository.name);
  constructor(private prisma: PrismaService) {}

  /**
   * P2002 兜底：当 meta.target 无法识别时，直接去 DB 中反查
   * username / email / phoneNumber / id 哪个已存在，从而给出准确提示。
   * - excludeId: update 场景需要排除自身 id（按 id 更新时，查询重复不能把自己算进去）
   * 【保留 email/phone 反查】：虽然 schema 已去掉 @unique，但 DB 中旧索引删除前仍可能命中，
   *  能精确到字段远比"通用唯一冲突"更有价值。
   */
  private async detectDuplicateFieldsByDB(
    user: User,
    excludeId?: string,
  ): Promise<string[]> {
    const whereList: { field: string; where: Prisma.SysUserWhereInput }[] = [];
    if (user.username) {
      whereList.push({ field: 'username', where: { username: user.username } });
    }
    if (user.email) {
      whereList.push({ field: 'email', where: { email: user.email } });
    }
    if (user.phoneNumber) {
      whereList.push({ field: 'phoneNumber', where: { phoneNumber: user.phoneNumber } });
    }
    if (user.id) {
      whereList.push({ field: 'id', where: { id: user.id } });
    }
    const labels: string[] = [];
    for (const { field, where } of whereList) {
      try {
        const found = await this.prisma.sysUser.findFirst({
          where: excludeId
            ? { AND: [where, { id: { not: excludeId } }] }
            : where,
          select: { id: true },
        });
        if (found) {
          const label = UNIQUE_FIELD_LABEL[field] ?? field;
          labels.push(label);
        }
      } catch (_e) {
        // DB 查询异常不影响原错误上报，直接跳过
      }
    }
    return Array.from(new Set(labels));
  }

  /**
   * 处理 SysUser.create / update 时的 Prisma P2002 唯一约束错误：
   *  1) 先尝试解析 meta.target 快速映射
   *  2) 识别不出时走 DB 反查兜底
   *  3) 全程记录结构化日志（code / meta / message / user 关键字段）
   */
  private async handleSysUserUniqueError(
    err: unknown,
    user: User,
    excludeId?: string,
  ): Promise<never> {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === 'P2002'
    ) {
      // 1. 结构化日志，便于后续定位 Prisma 版本差异
      this.logger.warn(
        JSON.stringify({
          msg: 'SysUser P2002 unique constraint violation',
          prismaCode: err.code,
          prismaMeta: (err as any).meta ?? null,
          prismaMessage: err.message,
          userSnapshot: {
            id: user.id ?? null,
            username: user.username ?? null,
            email: user.email ?? null,
            phoneNumber: user.phoneNumber ?? null,
          },
          excludeId: excludeId ?? null,
        }),
      );

      // 2. 优先走 meta.target 快速映射
      let labels = mapTargetsToLabels((err.meta as any)?.target);

      // 3. target 识别不出则走 DB 反查兜底
      if (labels.length === 0) {
        labels = await this.detectDuplicateFieldsByDB(user, excludeId);
      }

      if (labels.length > 0) {
        throw new BadRequestException(`${labels.join('、')} 已存在，请更换后重试。`);
      }
      throw new BadRequestException('数据唯一约束冲突，请检查后重试。');
    }
    // 非 P2002 错误原样抛出
    throw err;
  }

  async deleteUserRoleByRoleId(roleId: string): Promise<void> {
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      await this.prisma.sysUserRole.deleteMany({
        where: { roleId },
      });
    });
  }

  async deleteUserRoleByDomain(domain: string): Promise<void> {
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      await this.prisma.$transaction(async (prisma) => {
        const users = await prisma.sysUser.findMany({
          where: { domain },
          select: { id: true },
        });

        const userIds = users.map((user) => user.id);

        if (userIds.length === 0) {
          return;
        }

        await prisma.sysUser.deleteMany({
          where: { id: { in: userIds } },
        });

        await prisma.sysUserRole.deleteMany({
          where: { userId: { in: userIds } },
        });
      });
    });
  }

  async deleteUserRoleByUserId(userId: string): Promise<void> {
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      await this.prisma.sysUserRole.deleteMany({
        where: { userId },
      });
    });
  }

  async deleteById(id: string): Promise<void> {
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      await this.prisma.sysUser.delete({
        where: { id },
      });
    });
  }

  async save(user: User): Promise<void> {
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      try {
        await this.prisma.sysUser.create({
          data: { ...user, password: user.password.getValue() },
        });
      } catch (err) {
        // 注意：此处 handleSysUserUniqueError 内部会再次调用 prisma 查询，
        // 但由于当前已经在 PROVINCE_SCOPE_STORAGE 的 bypassIsolation 上下文中，
        // 嵌套调用会继承该上下文，因此能看到全量用户数据。
        await this.handleSysUserUniqueError(err, user);
      }
    });
  }

  async update(user: User): Promise<void> {
    // 注意：sysUser 在白名单里，但 update 用于更新用户自己的激活省区/基础信息，
    // 跨省区管理时也可能改其他省用户，必须绕过隔离。
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      try {
        await this.prisma.sysUser.update({
          where: { id: user.id },
          data: {
            nickName: user.nickName,
            province: user.province,
            status: user.status,
            avatar: user.avatar,
            email: user.email,
            phoneNumber: user.phoneNumber,
            updatedAt: user.createdAt,
            updatedBy: user.createdBy,
          },
        });
      } catch (err) {
        // update 场景：反查重复时需要把自己 id 排除掉
        await this.handleSysUserUniqueError(err, user, user.id);
      }
    });
  }

  /**
   * 重分配用户省区：sysUserProvince 即使在「配置白名单」里也用 bypassIsolation 再包一层，
   * 防止有人改了白名单 / DMMF 命中错误时，把"其他省区的分配记录"因激活省区过滤而漏掉，
   * 造成"切到湖北后再也查不到河南 → 无法切回"的死锁。
   */
  async assignProvinces(userId: string, provinces: string[]): Promise<void> {
    if (!provinces || provinces.length === 0) return; // 空数组：不变更（用于 update 命令"前端未传"场景）
    const codes = Array.from(new Set(provinces));
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      await this.prisma.$transaction([
        this.prisma.sysUserProvince.deleteMany({ where: { userId } }),
        this.prisma.sysUserProvince.createMany({
          data: codes.map((p) => ({ userId, province: p })),
          skipDuplicates: true,
        }),
      ]);
    });
  }

  /**
   * 重分配用户角色：sysUserRole 先删后建的事务方式
   */
  async assignRoles(userId: string, roleIds: string[]): Promise<void> {
    const ids = Array.from(new Set(roleIds));
    await PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      await this.prisma.$transaction([
        this.prisma.sysUserRole.deleteMany({ where: { userId } }),
        this.prisma.sysUserRole.createMany({
          data: ids.map((roleId) => ({ userId, roleId })),
          skipDuplicates: true,
        }),
      ]);
    });
  }
}
