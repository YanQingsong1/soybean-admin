/**
 * 全局「省区作用域」拦截器：
 *  - 登录后（JwtAuthGuard 执行完毕），从 req.user / header x-active-province 取出当前激活省区
 *  - 把 {userId, activeProvince, bypassIsolation?} 放入 PROVINCE_SCOPE_STORAGE.run() 上下文
 *  - 这样 PrismaService.$extends 就能在同一个请求内为所有查询/写入自动注入 province 过滤，
 *    实现全局数据隔离（需求 2、4：上传/删除互不影响、所有页面数据全局隔离）
 *
 * 不隔离场景（白名单）：
 *  - 登录 / refresh / captcha / 健康检查 等未鉴权接口（req.user 为空，会 bypass）
 *  - 省区配置接口：/province/* 管理员用，需要能跨省区读写配置
 *  - header 带 x-bypass-province-isolation: 1
 */
import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { from, lastValueFrom, Observable } from 'rxjs';

import { IAuthentication } from '@lib/typings/global';
import { PROVINCE_SCOPE_STORAGE } from '@lib/shared/prisma/province-scope';

/** URL 前缀白名单：这些接口即使登录了，也不注入隔离（但上下文仍进入，只是 bypass=true），
 *  用于省区配置 CRUD、用户管理里的跨省区分配、省区切换等管理接口。 */
const BYPASS_URL_PREFIXES = ['/province/', '/auth/switch-province'];

@Injectable()
export class ProvinceScopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const http = context.switchToHttp();
    const req = http.getRequest<FastifyRequest>();
    const user: IAuthentication | undefined = (req as any).user;

    // 未登录/鉴权前：不在 AL 里包，Prisma 直接 bypass 隔离（启动健康检查、登录、refresh token 等）
    if (!user || typeof user.uid !== 'string') {
      return next.handle();
    }

    const url = (req.raw?.url || req.url || '') as string;

    // 读取 header 显式指定的激活省区（前端切换省区时写入 x-active-province，优先于 JWT 里的）
    const headerProvince = asString(req.headers['x-active-province']);
    const headerBypass = asString(req.headers['x-bypass-province-isolation']);
    const bypassByHeader = headerBypass === '1' || headerBypass?.toLowerCase() === 'true';
    const bypassByUrl = BYPASS_URL_PREFIXES.some((p) => url.startsWith(p));

    // 用户有权限的省区列表（JWT 兼容：没传就当作 [province]，即单省区）
    const allowed: string[] = Array.isArray((user as any).provinces) && (user as any).provinces.length > 0
      ? (user as any).provinces
      : [user.province || 'henan'];

    let activeProvince = user.province || 'henan';
    if (headerProvince && allowed.includes(headerProvince)) {
      activeProvince = headerProvince; // header 覆盖且做权限校验，避免越权
    } else if (headerProvince && !allowed.includes(headerProvince)) {
      // header 指定的省区不在用户权限里，强制降级为第一个有权限的，避免越权看其他省区
      activeProvince = allowed[0];
    }

    const bypass = bypassByHeader || bypassByUrl;

    // AsyncLocalStorage.run 包裹整个下游：controller handler + Prisma 调用都在同一上下文
    const runWrapped = async () =>
      PROVINCE_SCOPE_STORAGE.run(
        {
          userId: user.uid,
          activeProvince,
          bypassIsolation: bypass,
        },
        async () => lastValueFrom(next.handle().pipe()),
      );

    return from(runWrapped());
  }
}

function asString(v: unknown): string | null {
  if (typeof v === 'string') return v;
  if (Array.isArray(v) && v.length > 0) return String(v[0]);
  return null;
}
