import { Injectable } from '@nestjs/common';

import { ISkill, SkillContext, SkillResult } from '../agent/skill.interface';

@Injectable()
export class AskUserSkill implements ISkill {
  name = 'ask_user';
  description = '当需要用户确认、选择或提供信息时调用';

  async execute(context: SkillContext, args: any): Promise<SkillResult> {
    return {
      success: true,
      data: {
        question: args.question,
        inputType: args.input_type || 'text',
      },
    };
  }
}
