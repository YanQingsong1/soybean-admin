import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';

@Injectable()
export class ApiQuerySkill implements ISkill {
  name = 'api_query';
  description = '调用系统已有 REST API 获取数据';

  constructor(
    private readonly httpService: HttpService,
    private readonly config: ConfigService,
  ) {}

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    const { method, url, body } = args;
    const baseUrl = this.config.get('INTERNAL_API_BASE') || 'http://localhost:3000';
    const fullUrl = `${baseUrl}${url}`;
    const headers: any = { 'Content-Type': 'application/json' };
    if (context.userToken) headers.Authorization = context.userToken;

    try {
      const response = await lastValueFrom(
        this.httpService.request({
          method: method?.toUpperCase() || 'GET',
          url: fullUrl,
          data: body,
          headers,
        }),
      );
      return { success: true, data: response.data };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }
}
