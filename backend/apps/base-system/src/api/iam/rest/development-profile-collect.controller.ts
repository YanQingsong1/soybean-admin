import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { Public } from '@lib/infra/decorators/public.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

/** 员工可自助编辑的节点类型：仅轮岗/定岗/代管 */
const ALLOWED_NODE_TYPES = ['job_rotation', 'job_fixation', 'agent'];

@ApiTags('新锐生发展档案-信息收集（员工自助）')
@Public()
@Controller('development-profile-collect')
export class DevelopmentProfileCollectController {
  constructor(private readonly prisma: PrismaService) {}

  /** 检查档案是否已提交（已提交则禁止员工自助修改） */
  private async assertNotSubmitted(profileId: number) {
    const profile = await this.prisma.developmentProfile.findUnique({
      where: { id: profileId },
      select: { extraInfo: true },
    });
    if (profile?.extraInfo && (profile.extraInfo as any).submittedAt) {
      return ApiRes.error(403, '档案已提交，不可修改');
    }
    return null;
  }

  /** 校验姓名 + 工号，确认身份后返回档案基本信息（不含敏感扩展数据） */
  @Get('verify')
  @ApiOperation({ summary: '员工自助：姓名+工号 校验身份' })
  async verify(
    @Query('name') name: string,
    @Query('employeeId') employeeId: string,
  ) {
    if (!name || !employeeId) {
      return ApiRes.error(400, '姓名和工号不能为空');
    }
    const profile = await this.prisma.developmentProfile.findFirst({
      where: { name, employeeId },
      select: {
        id: true,
        employeeId: true,
        name: true,
        gender: true,
        center: true,
        entryDate: true,
      },
    });
    if (!profile) {
      return ApiRes.error(404, '未找到匹配的档案，请确认姓名与工号');
    }
    return ApiRes.success(profile);
  }

  /** 获取档案详情：基本信息 + 成长/意向扩展信息 + 三类节点（轮岗/定岗/代管） */
  @Get(':profileId')
  @ApiOperation({ summary: '员工自助：获取档案详情' })
  async getDetail(@Param('profileId') profileId: number) {
    const profile = await this.prisma.developmentProfile.findUnique({
      where: { id: profileId },
    });
    if (!profile) {
      return ApiRes.error(404, '档案不存在');
    }
    const nodes = await this.prisma.developmentProfileNode.findMany({
      where: {
        profileId,
        nodeType: { in: ALLOWED_NODE_TYPES },
      },
      orderBy: { sortOrder: 'asc' },
    });
    return ApiRes.success({ profile, nodes });
  }

  /** 更新扩展信息（语言水平 + 意向信息） */
  @Put(':profileId/extra-info')
  @ApiOperation({ summary: '员工自助：更新扩展信息（语言水平/意向信息）' })
  async updateExtraInfo(
    @Param('profileId') profileId: number,
    @Body() body: { extraInfo: any },
  ) {
    const locked = await this.assertNotSubmitted(profileId);
    if (locked) return locked;
    const exists = await this.prisma.developmentProfile.findUnique({
      where: { id: profileId },
      select: { id: true, extraInfo: true },
    });
    if (!exists) {
      return ApiRes.error(404, '档案不存在');
    }
    // 合并：保留后台已有的成长信息字段，仅覆盖员工提交的字段
    const merged = { ...(exists.extraInfo as any) || {}, ...(body.extraInfo || {}) };
    const result = await this.prisma.developmentProfile.update({
      where: { id: profileId },
      data: { extraInfo: merged },
    });
    return ApiRes.success(result);
  }

  /** 提交档案信息（标记为已提交，锁定后续编辑） */
  @Put(':profileId/submit')
  @ApiOperation({ summary: '员工自助：提交档案信息' })
  async submitProfile(@Param('profileId') profileId: number) {
    const exists = await this.prisma.developmentProfile.findUnique({
      where: { id: profileId },
      select: { id: true, extraInfo: true },
    });
    if (!exists) {
      return ApiRes.error(404, '档案不存在');
    }
    const merged = { ...(exists.extraInfo as any) || {}, submittedAt: new Date().toISOString() };
    const result = await this.prisma.developmentProfile.update({
      where: { id: profileId },
      data: { extraInfo: merged },
    });
    return ApiRes.success(result);
  }

  /** 新增节点（仅允许轮岗/定岗/代管） */
  @Post('nodes')
  @ApiOperation({ summary: '员工自助：新增节点（轮岗/定岗/代管）' })
  async createNode(
    @Body() body: { profileId: number; nodeType: string; title?: string; sortOrder?: number; nodeData?: any },
  ) {
    if (!ALLOWED_NODE_TYPES.includes(body.nodeType)) {
      return ApiRes.error(400, '仅允许新增轮岗/定岗/代管节点');
    }
    const locked = await this.assertNotSubmitted(body.profileId);
    if (locked) return locked;
    const profile = await this.prisma.developmentProfile.findUnique({
      where: { id: body.profileId },
      select: { id: true },
    });
    if (!profile) {
      return ApiRes.error(404, '档案不存在');
    }
    const maxSort = await this.prisma.developmentProfileNode.aggregate({
      where: { profileId: body.profileId },
      _max: { sortOrder: true },
    });
    const sortOrder = body.sortOrder ?? (maxSort._max.sortOrder ?? -1) + 1;
    const titleMap: Record<string, string> = {
      job_rotation: '轮岗',
      job_fixation: '定岗',
      agent: '代管',
    };
    const created = await this.prisma.developmentProfileNode.create({
      data: {
        profileId: body.profileId,
        nodeType: body.nodeType,
        title: body.title || titleMap[body.nodeType] || '新节点',
        sortOrder,
        nodeData: body.nodeData ?? { position: '', mentor: '', startDate: null, endDate: null },
      },
    });
    return ApiRes.success(created);
  }

  /** 更新节点（仅允许轮岗/定岗/代管） */
  @Put('nodes/:id')
  @ApiOperation({ summary: '员工自助：更新节点' })
  async updateNode(@Param('id') id: number, @Body() body: { title?: string; nodeData?: any }) {
    const node = await this.prisma.developmentProfileNode.findUnique({ where: { id } });
    if (!node) {
      return ApiRes.error(404, '节点不存在');
    }
    if (!ALLOWED_NODE_TYPES.includes(node.nodeType)) {
      return ApiRes.error(400, '该节点不允许员工修改');
    }
    const locked = await this.assertNotSubmitted(node.profileId);
    if (locked) return locked;
    const updated = await this.prisma.developmentProfileNode.update({
      where: { id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.nodeData !== undefined ? { nodeData: body.nodeData } : {}),
      },
    });
    return ApiRes.success(updated);
  }

  /** 删除节点（仅允许轮岗/定岗/代管） */
  @Delete('nodes/:id')
  @ApiOperation({ summary: '员工自助：删除节点' })
  async deleteNode(@Param('id') id: number) {
    const node = await this.prisma.developmentProfileNode.findUnique({ where: { id } });
    if (!node) {
      return ApiRes.error(404, '节点不存在');
    }
    if (!ALLOWED_NODE_TYPES.includes(node.nodeType)) {
      return ApiRes.error(400, '该节点不允许员工删除');
    }
    const locked = await this.assertNotSubmitted(node.profileId);
    if (locked) return locked;
    await this.prisma.developmentProfileNode.delete({ where: { id } });
    return ApiRes.success({ id });
  }
}
