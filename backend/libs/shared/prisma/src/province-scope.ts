/**
 * 全局省区作用域（请求级 AsyncLocalStorage）：
 * 保存当前登录用户 + 当前激活省区，供 PrismaService.$extends 全局自动注入 province 过滤与写入。
 * 本文件作为共享库内部单例，不依赖 Nest IoC，任何代码（包括 Prisma 扩展）都能直接读写。
 */
import { AsyncLocalStorage } from 'node:async_hooks';

export interface ProvinceScopeContext {
  /** 当前登录用户ID，可用于审计 */
  userId?: string;
  /** 当前激活的省区编码（如 'henan'），用于全局数据隔离；
   *  当 bypassIsolation=true 时允许省略 activeProvince（例如只用于绕过隔离的批量上下文）。
   *  当未 bypass 时，推荐设置 activeProvince 以启用自动过滤。
   */
  activeProvince?: string;
  /** true = 临时跳过自动注入隔离，用于 seed / 跨省区数据查询 / 省区配置 CRUD / 登录鉴权 CRUD 等场景 */
  bypassIsolation?: boolean;
}

// 单例：整个进程共享同一个 AsyncLocalStorage 实例
export const PROVINCE_SCOPE_STORAGE = new AsyncLocalStorage<ProvinceScopeContext>();

/**
 * 在当前作用域获取上下文。如果返回 null，说明当前不在请求链路中（比如启动/seed/定时任务）。
 * 这种情况下默认不过滤，也不报错（让调用方按自己逻辑处理）。
 */
export function getProvinceScope(): ProvinceScopeContext | null {
  try {
    return PROVINCE_SCOPE_STORAGE.getStore() ?? null;
  } catch {
    return null;
  }
}

/** 取当前激活省区。未进入请求上下文或 bypass 时返回 null（表示不注入过滤）。 */
export function getActiveProvinceOrNull(): string | null {
  const scope = getProvinceScope();
  if (!scope) return null;
  if (scope.bypassIsolation) return null;
  if (!scope.activeProvince) return null;
  return scope.activeProvince;
}
