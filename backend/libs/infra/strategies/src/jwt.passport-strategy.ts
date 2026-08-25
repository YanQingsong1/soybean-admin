import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { ISecurityConfig, SecurityConfig } from '@lib/config';
import { IAuthentication } from '@lib/typings/global';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    @Inject(SecurityConfig.KEY)
    private readonly securityConfig: ISecurityConfig,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: securityConfig.jwtSecret,
    });
  }

  async validate(payload: any) {
    await this.validateAuthenticationPayload(payload);
    return payload;
  }

  //TODO 此处可用class-validator验证处理
  assertIsIAuthentication(payload: any): asserts payload is IAuthentication {
    if (typeof payload.uid !== 'string') {
      throw new UnauthorizedException('Invalid UID');
    }
    if (typeof payload.username !== 'string') {
      throw new UnauthorizedException('Invalid username');
    }
    if (typeof payload.domain !== 'string') {
      throw new UnauthorizedException('Invalid domain');
    }
    // 兼容旧 token：province 不存在时默认 henan
    if (typeof payload.province !== 'string') {
      payload.province = 'henan';
    }
    // provinces 数组：兼容旧 token，不存在时退化为单值 [province]
    if (!Array.isArray(payload.provinces)) {
      payload.provinces = [payload.province];
    } else {
      // 至少要有 1 条
      if (payload.provinces.length === 0) payload.provinces = [payload.province];
    }
  }

  async validateAuthenticationPayload(payload: any): Promise<IAuthentication> {
    this.assertIsIAuthentication(payload);
    return payload;
  }
}
