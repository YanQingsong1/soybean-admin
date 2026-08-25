/**
 * 统一的「取当前激活省区」工具：
 * Controller 层里 service 仍需 province 参数时（Dashboard/ProgressBoard 等旧改造方法），
 * 调用这个方法取值，与 Prisma 全局扩展 + ProvinceScopeInterceptor 保持严格一致。
 *
 * 优先级顺序：
 *   1. req.headers['x-active-province']（前端切换省区后立即写入 header，立即生效）
 *   2. JWT(req.user.province)
 *   3. 兜底 'henan'
 * 并做越权校验：取到的省份必须在 req.user.provinces 权限里，否则降级为用户首个省区。
 */
import type { IAuthentication } from '@lib/typings/global';

export function resolveActiveProvince(req: any): string {
  const user = (req?.user ?? {}) as Partial<IAuthentication> & { provinces?: string[] };
  const allowed: string[] =
    Array.isArray(user.provinces) && user.provinces.length > 0 ? user.provinces : [user.province || 'henan'];

  const headerProvince = pickFirstString(req?.headers?.['x-active-province']);
  const jwtProvince = user.province || 'henan';

  let active: string;
  if (headerProvince && allowed.includes(headerProvince)) {
    active = headerProvince;
  } else if (user.province && allowed.includes(user.province)) {
    active = jwtProvince;
  } else {
    active = allowed[0];
  }
  return active;
}

function pickFirstString(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.length > 0) {
    const first = v[0];
    return typeof first === 'string' ? first : null;
  }
  return null;
}
