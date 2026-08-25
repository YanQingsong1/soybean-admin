import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { EventPublisher, QueryBus } from '@nestjs/cqrs';
import { JwtService } from '@nestjs/jwt';

import { TokensReadModel } from '@app/base-system/lib/bounded-contexts/iam/tokens/domain/tokens.read.model';
import { TokensByRefreshTokenQuery } from '@app/base-system/lib/bounded-contexts/iam/tokens/queries/tokens.by-refresh_token.query';

import { ISecurityConfig, SecurityConfig } from '@lib/config';
import { CacheConstant } from '@lib/constants/cache.constant';
import { RedisUtility } from '@lib/shared/redis/redis.util';
import { PROVINCE_SCOPE_STORAGE } from '@lib/shared/prisma/province-scope';
import { IAuthentication } from '@lib/typings/global';

import { TokenGeneratedEvent } from '../../../tokens/domain/events/token-generated.event';
import { TokensEntity } from '../../../tokens/domain/tokens.entity';
import { UserReadRepoPortToken } from '../../constants';
import { UserLoggedInEvent } from '../../domain/events/user-logged-in.event';
import { User } from '../../domain/user';
import { UserReadRepoPort } from '../../ports/user.read.repo-port';
import { PasswordIdentifierDTO } from '../dto/password-identifier.dto';
import { RefreshTokenDTO } from '../dto/refresh-token.dto';

@Injectable()
export class AuthenticationService {
  constructor(
    private jwtService: JwtService,
    private readonly publisher: EventPublisher,
    @Inject(UserReadRepoPortToken)
    private readonly repository: UserReadRepoPort,
    private queryBus: QueryBus,
    @Inject(SecurityConfig.KEY) private securityConfig: ISecurityConfig,
  ) {}

  /** 登录成功返回结构：token + 用户省区列表 + 激活省区 */
  async refreshToken(dto: RefreshTokenDTO) {
    const tokenDetails = await this.queryBus.execute<
      TokensByRefreshTokenQuery,
      TokensReadModel | null
    >(new TokensByRefreshTokenQuery(dto.refreshToken));
    if (!tokenDetails) {
      throw new NotFoundException('Refresh token not found.');
    }

    const payload = await this.jwtService.verifyAsync(tokenDetails.refreshToken, {
      secret: this.securityConfig.refreshJwtSecret,
    });

    // 从 userId 重新查出最新省区分配（refresh 时可能用户刚被重分配）
    const provinces = await this.repository.findProvincesByUserId(tokensAggregateUserId(payload, tokenDetails.userId));
    const activeProvince = chooseActiveProvince(payload?.province, provinces);

    const tokensAggregate = new TokensEntity(tokenDetails);
    await tokensAggregate.refreshTokenCheck();

    const tokens = await this.generateAccessToken(
      tokensAggregate.userId,
      tokenDetails.username,
      tokenDetails.domain,
      activeProvince,
      provinces,
    );

    tokensAggregate.apply(
      new TokenGeneratedEvent(
        tokens.token,
        tokens.refreshToken,
        tokensAggregate.userId,
        tokensAggregate.username,
        tokensAggregate.domain,
        dto.ip,
        dto.region,
        dto.userAgent,
        dto.requestId,
        dto.type,
        dto.port,
      ),
    );

    this.publisher.mergeObjectContext(tokensAggregate);
    tokensAggregate.commit();

    return tokens;
  }

  async execPasswordLogin(
    dto: PasswordIdentifierDTO,
  ): Promise<{ token: string; refreshToken: string; userId: string; username: string; activeProvince: string; provinces: string[] }> {
    const { identifier, password } = dto;
    const user = await this.repository.findUserByIdentifier(identifier);
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    const userAggregate = new User(user);
    const loginResult = await userAggregate.loginUser(password);

    if (!loginResult.success) {
      throw new BadRequestException(loginResult.message);
    }

    // 省区权限列表（多对多）+ 激活省区
    const provinces = await this.repository.findProvincesByUserId(user.id);
    const activeProvince = chooseActiveProvince(user.province, provinces);

    // 将激活省区写回 DB（保证下次登录/切换保持一致）
    if (user.province !== activeProvince) {
      // 轻量直接写：此处绕过 User write repo 用最小侵入
      await (this.repository as any).prisma?.sysUser?.update?.({
        where: { id: user.id },
        data: { province: activeProvince },
      }).catch(() => void 0);
    }

    const tokens = await this.generateAccessToken(
      user.id,
      user.username,
      user.domain,
      activeProvince,
      provinces,
    );

    userAggregate.apply(
      new UserLoggedInEvent(
        user.id,
        user.username,
        user.domain,
        dto.ip,
        dto.address,
        dto.userAgent,
        dto.requestId,
        dto.type,
        dto.port,
      ),
    );
    userAggregate.apply(
      new TokenGeneratedEvent(
        tokens.token,
        tokens.refreshToken,
        user.id,
        user.username,
        user.domain,
        dto.ip,
        dto.address,
        dto.userAgent,
        dto.requestId,
        dto.type,
        dto.port,
      ),
    );
    this.publisher.mergeObjectContext(userAggregate);
    userAggregate.commit();

    const result = await this.repository.findRolesByUserId(user.id);
    const key = `${CacheConstant.AUTH_TOKEN_PREFIX}${user.id}`;
    await RedisUtility.instance.del(key);
    await RedisUtility.instance.sadd(key, ...result);
    await RedisUtility.instance.expire(key, this.securityConfig.jwtExpiresIn);

    return {
      ...tokens,
      userId: user.id,
      username: user.username,
      activeProvince,
      provinces,
    };
  }

  /**
   * 切换激活省区：
   *  - 校验 targetProvince 是否在 userId 的省区权限列表内
   *  - 更新 sys_user.province = targetProvince
   *  - 重新签发 token（携带新 activeProvince 注入全局隔离）
   *
   * 注意：查询和写库都用 bypassIsolation 再包一层。因为当前请求激活省区已变（header 已传入 x-active-province=新值），
   * 如果隔离钩子仍生效，轻则只查到当前激活那一条分配、重则 sys_user.province 更新错。
   */
  async switchProvince(userId: string, targetProvince: string) {
    return PROVINCE_SCOPE_STORAGE.run({ bypassIsolation: true }, async () => {
      const provinces = await this.repository.findProvincesByUserId(userId);
      if (!provinces.includes(targetProvince)) {
        throw new UnauthorizedException(
          `当前账号未分配省区"${targetProvince}"的权限，无法切换`,
        );
      }
      const user = await this.repository.findUserById(userId);
      if (!user) throw new NotFoundException('User not found.');

      await (this.repository as any).prisma?.sysUser?.update?.({
        where: { id: userId },
        data: { province: targetProvince },
      });

      return this.generateAccessToken(
        userId,
        user.username,
        user.domain,
        targetProvince,
        provinces,
      );
    });
  }

  private async generateAccessToken(
    userId: string,
    username: string,
    domain: string,
    activeProvince: string,
    provinces: string[],
  ): Promise<{ token: string; refreshToken: string }> {
    const payload: IAuthentication = {
      uid: userId,
      username: username,
      domain: domain,
      province: activeProvince,
      provinces,
    };
    const accessToken = await this.jwtService.signAsync(payload);
    const refreshToken = await this.jwtService.signAsync(payload, {
      secret: this.securityConfig.refreshJwtSecret,
      expiresIn: this.securityConfig.refreshJwtExpiresIn,
    });

    return { token: accessToken, refreshToken: refreshToken };
  }
}

/** 选择激活省区：如果用户传入的 active 仍在权限列表里，就用它；否则用列表第一个。 */
function chooseActiveProvince(curr: string | undefined | null, provinces: string[]): string {
  if (provinces.length === 0) return 'henan';
  if (curr && provinces.includes(curr)) return curr;
  return provinces[0];
}

/** 兼容老 payload：refresh token payload 里可能没有 uid 字段，直接用 tokenDetails.userId 兜底 */
function tokensAggregateUserId(payload: any, fallbackUserId: string): string {
  return payload?.uid || fallbackUserId;
}
