import { Injectable } from '@nestjs/common';

import { SkillRegistry } from './skill-registry';
import { ISkill, SkillContext } from './skill.interface';

@Injectable()
export class AgentService {
  constructor(private readonly skillRegistry: SkillRegistry) {}

  async run(
    skillName: string,
    skillArgs: any,
    context: SkillContext,
  ): Promise<any> {
    const skill = this.skillRegistry.getSkill(skillName);
    if (!skill) {
      throw new Error(`未知技能: ${skillName}`);
    }
    return await skill.execute(context, skillArgs);
  }
}
