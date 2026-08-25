import { Injectable } from '@nestjs/common';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';
import { RagService } from '../rag.service';

@Injectable()
export class RagSearchSkill implements ISkill {
  name = 'rag_search';
  description = '从知识库中检索相关文档片段';

  constructor(private readonly ragService: RagService) {}

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    const { question, topK = 3 } = args;

    if (!question) {
      return { success: false, error: '缺少 question 参数' };
    }

    try {
      const documents = await this.ragService.search(question, topK);
      return { success: true, data: { documents } };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }
}
