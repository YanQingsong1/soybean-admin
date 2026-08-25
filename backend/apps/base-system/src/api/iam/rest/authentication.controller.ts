import { Body, Controller, Get, Param, Post, Request } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { FastifyRequest } from 'fastify';

import { PasswordIdentifierDTO } from '@app/base-system/lib/bounded-contexts/iam/authentication/application/dto/password-identifier.dto';
import { RefreshTokenDTO } from '@app/base-system/lib/bounded-contexts/iam/authentication/application/dto/refresh-token.dto';
import { AuthenticationService } from '@app/base-system/lib/bounded-contexts/iam/authentication/application/service/authentication.service';

import { CacheConstant } from '@lib/constants/cache.constant';
import { USER_AGENT } from '@lib/constants/rest.constant';
import { Public } from '@lib/infra/decorators/public.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PrismaService } from '@lib/shared/prisma/prisma.service';
import { Ip2regionService } from '@lib/shared/ip2region/ip2region.service';
import { RedisUtility } from '@lib/shared/redis/redis.util';
import { IAuthentication } from '@lib/typings/global';
import { getClientIpAndPort } from '@lib/utils/ip.util';

import { PasswordLoginDto } from '../dto/password-login.dto';

@ApiTags('Authentication - Module')
@Controller('auth')
export class AuthenticationController {
  constructor(
    private readonly authenticationService: AuthenticationService,
    private readonly prisma: PrismaService,
  ) {}

  @Public()
  @Post('login')
  @ApiOperation({
    summary: 'Password-based User Authentication',
    description:
      'Authenticates a user by verifying provided password credentials and issues a JSON Web Token (JWT) upon successful authentication.',
  })
  async login(
    @Body() dto: PasswordLoginDto,
    @Request() request: FastifyRequest,
  ): Promise<ApiRes<any>> {
    const { ip, port } = getClientIpAndPort(request);
    let region = 'Unknown';

    try {
      const ip2regionResult = await Ip2regionService.getSearcher().search(ip);
      region = ip2regionResult.region || region;
    } catch (_) {}
    const result = await this.authenticationService.execPasswordLogin(
      new PasswordIdentifierDTO(
        dto.identifier,
        dto.password,
        ip,
        region,
        request.headers[USER_AGENT] ?? '',
        'TODO',
        'PC',
        port,
      ),
    );
    return ApiRes.success(result);
  }

  @Public()
  @Post('refreshToken')
  async refreshToken(
    @Body('refreshToken') refreshToken: string,
    @Request() request: FastifyRequest,
  ): Promise<ApiRes<any>> {
    const { ip, port } = getClientIpAndPort(request);
    let region = 'Unknown';

    try {
      const ip2regionResult = await Ip2regionService.getSearcher().search(ip);
      region = ip2regionResult.region || region;
    } catch (_) {}
    const token = await this.authenticationService.refreshToken(
      new RefreshTokenDTO(
        refreshToken,
        ip,
        region,
        request.headers[USER_AGENT] ?? '',
        'TODO',
        'PC',
        port,
      ),
    );
    return ApiRes.success(token);
  }

  /**
   * 直查 DB 返回当前用户最新的 userInfo。
   *  - provinces 永远以 sys_user_province 多对多表为准，保证管理员在「用户管理」里改了省区分配后，
   *    前端 getUserInfo 一调用就能拿到最新，不需要退出重登（JWT 内的旧 provinces 仅作兜底）。
   *  - 不走 UserReadRepoPort 注入：避免把端口仓库暴露到 ApiModule DI 作用域引发额外模块配置；
   *    AuthenticationController 已经注入了 PrismaService，用 Prisma 直查就够。
   */
  @Get('getUserInfo')
  async getProfile(@Request() req: any): Promise<ApiRes<any>> {
    const user: IAuthentication = req.user;

    const [userRoles, dbUser, provinceRows] = await Promise.all([
      RedisUtility.instance.smembers(
        `${CacheConstant.AUTH_TOKEN_PREFIX}${user.uid}`,
      ),
      this.prisma.sysUser.findUnique({
        where: { id: user.uid },
        select: { province: true },
      }),
      this.prisma.sysUserProvince.findMany({
        where: { userId: user.uid },
        select: { province: true },
      }),
    ]);

    // 1) 以 sys_user_province 为主；没分配时降级到 sys_user.province；最后兜底 henan
    let provinces: string[] = [];
    if (Array.isArray(provinceRows) && provinceRows.length > 0) {
      provinces = Array.from(new Set(provinceRows.map(r => r.province)));
    }
    if (provinces.length === 0) {
      if (Array.isArray(user.provinces) && user.provinces.length > 0) {
        provinces = Array.from(new Set(user.provinces));
      } else if (dbUser?.province) {
        provinces = [dbUser.province];
      } else {
        provinces = [user.province || 'henan'];
      }
    }

    // 2) 激活省区合法性：优先「JWT 当前激活」，其次「sys_user.province」，但必须落在 provinces 内；否则落到权限第一项
    const rawActive = user.province || dbUser?.province || provinces[0];
    const activeProvince = provinces.includes(rawActive) ? rawActive : provinces[0];

    return ApiRes.success({
      userId: user.uid,
      userName: user.username,
      domain: user.domain,
      roles: userRoles,
      buttons: [],
      activeProvince,
      province: activeProvince,
      provinces,
    });
  }

  @Post('switch-province/:province')
  @ApiOperation({ summary: '切换当前激活省区（需拥有目标省区权限），返回新 token / refreshToken' })
  async switchProvince(
    @Param('province') province: string,
    @Request() req: any,
  ): Promise<ApiRes<any>> {
    const user: IAuthentication = req.user;
    const tokens = await this.authenticationService.switchProvince(user.uid, province);

    // 切换完成后顺带返回最新权限：用同一份 DB 查询，省得前端再 getUserInfo 才能知道自己现在有几个省区
    const rows = await this.prisma.sysUserProvince.findMany({
      where: { userId: user.uid },
      select: { province: true },
    });
    const provinces =
      Array.isArray(rows) && rows.length > 0
        ? Array.from(new Set(rows.map(r => r.province)))
        : Array.isArray(user.provinces) && user.provinces.length > 0
          ? Array.from(new Set(user.provinces))
          : [province];

    return ApiRes.success({
      ...tokens,
      activeProvince: province,
      provinces,
    });
  }
}
