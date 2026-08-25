import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';

@Injectable()
export class CallApiSkill implements ISkill {
  name = 'call_api';
  description = '调用系统已有接口执行CRUD操作';

  private readonly ALLOWED_PATH_PREFIXES = [
    '/v1/employee', '/v1/new-student-entry', '/v1/resigned-student', '/v1/promotion', '/v1/active-student',
    '/v1/dashboard', '/v1/dashboard1', '/v1/talent-workbench', '/v1/knowledge-chunks', '/v1/domain',
    '/v1/indicator-settings', '/v1/user', '/v1/role', '/v1/route', '/v1/authorization',
  ];

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {}

  private isPathAllowed(path: string): boolean {
    const pathWithoutQuery = path.split('?')[0].replace(/\/+$/, '');
    return this.ALLOWED_PATH_PREFIXES.some(p => pathWithoutQuery === p || pathWithoutQuery.startsWith(p + '/'));
  }

  private normalizePath(url: string): string {
    if (!url) return '/';
    if (url.startsWith('http')) {
      try { const u = new URL(url); return u.pathname + u.search; } catch {}
    }
    let path = url.startsWith('/') ? url : `/${url}`;
    const [pathPart, ...rest] = path.split('?');
    return rest.length ? `${pathPart.replace(/\/+/g, '/')}?${rest.join('?')}` : pathPart.replace(/\/+/g, '/');
  }

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    const { method, url, body } = args;

    if (!method || !url) {
      return { success: false, error: '缺少 method 或 url 参数' };
    }

    if (['POST', 'PUT', 'DELETE'].includes(method)) {
      return {
        success: true,
        pendingConfirmation: {
          type: 'confirm_required',
          confirmationId: 'api_confirm_' + Date.now(),
          operation: { method, url, body },
          message: `即将执行 ${method} 请求：${url}`,
        },
      };
    }

    try {
      const baseUrl = this.config.get('INTERNAL_API_BASE') || 'http://localhost:1314';
      const path = this.normalizePath(url);
      if (!this.isPathAllowed(path)) {
        return { success: false, error: `接口不在允许列表: ${path}` };
      }

      const headers: any = { 'Content-Type': 'application/json' };
      if (context.userToken) {
        headers.Authorization = context.userToken.startsWith('Bearer ') ? context.userToken : `Bearer ${context.userToken}`;
      }

      const response = await lastValueFrom(this.httpService.request({
        method: method?.toUpperCase() || 'GET',
        url: `${baseUrl}${path}`,
        data: ['POST', 'PUT', 'PATCH'].includes(method) ? body : undefined,
        headers,
      }));

      return { success: true, data: response.data };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }
}
