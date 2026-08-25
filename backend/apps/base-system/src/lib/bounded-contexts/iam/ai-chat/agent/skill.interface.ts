export interface SkillContext {
  userId: string;
  userToken?: string;
  conversationId?: string;
  onChunk: (chunk: any) => void;
  // 可用于中断等待确认
  signal?: AbortSignal;
}

export interface SkillResult {
  success: boolean;
  data?: any;
  error?: string;
  // 是否需要暂停Agent等待用户确认
  pendingConfirmation?: {
    type: 'confirm_required';
    confirmationId: string;
    operation: any;
    message: string;
  };
}

export interface ISkill {
  name: string;
  description: string;
  execute(context: SkillContext, args: any): Promise<SkillResult>;
}
