// apps/base-system/src/api/iam/rest/knowledge.controller.ts
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';

import { KnowledgeService } from '@app/base-system/lib/bounded-contexts/iam/knowledge/knowledge.service';

import { BypassTransform } from '@lib/infra/decorators/bypass-transform.decorator';
import { ApiRes } from '@lib/infra/rest/res.response';


@Controller('knowledge-chunks')
@BypassTransform()
export class KnowledgeController {
  constructor(private readonly knowledgeService: KnowledgeService) {}

  @Get()
  async findAll(
    @Query('page', ParseIntPipe) page: number = 1,
    @Query('pageSize', ParseIntPipe) pageSize: number = 10,
    @Query('search') search?: string,
  ) {
    const result = await this.knowledgeService.findAll(page, pageSize, search);
    return ApiRes.success(result);
  }

  @Post()
  async create(@Body('content') content: string) {
    if (!content?.trim()) throw new Error('内容不能为空');
    const result = await this.knowledgeService.create(content.trim());
    return ApiRes.success(result);
  }

  @Delete(':id')
  async remove(@Param('id', ParseIntPipe) id: number) {
    await this.knowledgeService.remove(id);
    return ApiRes.ok();
  }
}
