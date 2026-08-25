import { Injectable } from '@nestjs/common';

import { ApiQuerySkill } from '../skills/api-query.skill';
import { AskUserSkill } from '../skills/ask-user.skill';
import { CallApiSkill } from '../skills/call-api.skill';
import { ExportInteractiveSkill } from '../skills/export-interactive.skill';
import { RagSearchSkill } from '../skills/rag-search.skill';
import { SqlInteractiveSkill } from '../skills/sql-interactive.skill';
import { SqlQuerySkill } from '../skills/sql-query.skill';

import { ISkill } from './skill.interface';

@Injectable()
export class SkillRegistry {
  private skills = new Map<string, ISkill>();

  constructor(
    private readonly askUserSkill: AskUserSkill,
    private readonly callApiSkill: CallApiSkill,
    private readonly sqlQuerySkill: SqlQuerySkill,
    private readonly ragSearchSkill: RagSearchSkill,
    private readonly apiQuerySkill: ApiQuerySkill,
    private readonly sqlSkill: SqlInteractiveSkill,
    private readonly exportSkill: ExportInteractiveSkill,
  ) {
    this.skills.set(askUserSkill.name, askUserSkill);
    this.skills.set(callApiSkill.name, callApiSkill);
    this.skills.set(sqlQuerySkill.name, sqlQuerySkill);
    this.skills.set(ragSearchSkill.name, ragSearchSkill);
    this.skills.set(apiQuerySkill.name, apiQuerySkill);
    this.skills.set(sqlSkill.name, sqlSkill);
    this.skills.set(exportSkill.name, exportSkill);
  }

  getSkill(name: string): ISkill | undefined {
    return this.skills.get(name);
  }

  getAllSkills(): ISkill[] {
    return Array.from(this.skills.values());
  }

  getToolDefinitions(): any[] {
    return Array.from(this.skills.values()).map(skill => ({
      type: 'function' as const,
      function: {
        name: skill.name,
        description: skill.description,
        parameters: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
    }));
  }
}
