import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { lastValueFrom } from 'rxjs';
import { v4 as uuidv4 } from 'uuid';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { Dashboard1Service } from '@app/base-system/lib/bounded-contexts/iam/dashboard1/dashboard1.service';

import { SkillRegistry } from './agent/skill-registry';
import { LlmClientFactory } from './llm/llm-client.factory';
import { ToolDefinition } from './llm/llm-client.interface';
import { LocalModelProcessService } from './local-model-process.service';
import { RagService } from './rag.service';
import { SqlService } from './sql.service';


interface Session {
  messages: ChatCompletionMessageParam[];
  modelType: string;
  pendingConfirmation?: {
    toolCallId: string;
    functionName: string;
    functionArgs: any;
  };
  pendingUserInput?: {
    toolCallId: string;
    question: string;
    inputType: 'text' | 'confirm';
  };
  updatedAt: number;
}

@Injectable()
export class AiChatService {
  private readonly logger = new Logger(AiChatService.name);
  private sessions = new Map<string, Session>();
  private readonly MAX_HISTORY = 20;
  private readonly SESSION_TTL = 10 * 60 * 1000;

  // === Tier 1: 系统提示词分层 ===
  private readonly CORE_SYSTEM_PROMPT =
    '你是智能数据助手，可以调用工具完成数据任务。核心原则：诚实不确定不编造，修改数据需确认，交互优先不跳步，查询数据以API优先。';

  private readonly DETAILED_RULES_PROMPT = `【行为原则】
- 诚实：不确定的信息绝不编造，必须通过 rag_search 或 ask_user 确认。
- 安全：任何可能修改数据的操作（如更新、删除），必须用 ask_user 明确告知风险并获确认后才能执行。
- 交互优先：只要任务需要用户做选择、提供信息或确认中间结果，都必须调用 ask_user，不能跳步或臆测。
- 有据可查：查询数据优先用已有 API (call_api)，无合适接口才用 sql_query；表名、字段名必须来自知识库或用户确认。

【任务决策框架】
收到用户需求后，请按以下逻辑自行规划步骤：
1. 判断意图：用户是想查数据、做分析推算、导出文件、更新数据，还是混合任务？
2. 澄清需求：如有模糊点（指标公式、时间范围、组织范围等），立即用 ask_user 询问。涉及特定业务知识时先用 rag_search 检索。
3. 获取数据：确定所需表/字段后，选择合适的查询方式获取数据。如果用户没有指定字段，先用 ask_user 展示可用字段让用户选。
4. 处理与计算：如果涉及计算或推演（如"需淘汰多少人才能达标"），用获取到的数据按用户给定的公式推导，并将推导过程及中间结论用 ask_user 呈现，待确认。
5. 结果输出：最终答案用中文简洁呈现。如需导出，先基于用户确认的条件生成 SQL，展示并请求最终确认，然后执行并调用 export_data 导出。

【关键操作约束】
- 所有写操作（UPDATE/INSERT/DELETE）必须经过两次确认：先确认要修改的表和映射关系，再确认生成的 SQL，并明确提示"执行后不可撤回"。
- 导出文件前必须确认：表名、字段、筛选条件，以及最终的 SQL 语句，每一步都需用 ask_user 交互。
- 当用户信息不足以生成准确 SQL 时（例如只给了姓名和职位，但不知道对应字段名），一定要先查知识库或询问用户，不能猜测。

【工具调用参数规范】
- ask_user：question 为显示问题，input_type 为 "confirm"（确认卡片）或 "text"（文本输入）。
- sql_query：仅执行 SQL，不要输出额外解释。
- rag_search：用于检索项目知识库中的表结构、业务术语等。
- call_api：优先使用的数据查询接口。
- export_data：传入已查询到的数据，生成 Excel。

【响应风格】
始终用中文，保持简洁、专业。执行任务时，每次只聚焦当前需要用户参与的一步，不跨步骤处理。多轮对话时只响应用户的最新消息，不要重复之前的回答。`;

  // === Tier 2: 滑动窗口 ===
  private readonly KEEP_RECENT_ROUNDS = 3;

  // === Tier 3: 动态 RAG 注入 ===
  private readonly RAG_TRIGGER_KEYWORDS = [
    '查询', '数据', '表', '字段', 'SQL', '数据库',
    '统计', '指标', '报表', '筛选', '条件', '汇总',
    '计算', '导出', '哪些', '什么', '怎么',
  ];

  private tools: ToolDefinition[] = [
    {
      type: 'function',
      function: {
        name: 'ask_user',
        description: '当需要用户确认、选择或提供信息时调用。input_type="confirm"表示确认卡片，"text"表示文本输入。question为显示给用户的问题。',
        parameters: {
          type: 'object',
          properties: {
            question: { type: 'string', description: '要显示给用户的问题' },
            input_type: { type: 'string', enum: ['confirm', 'text'], description: '输入类型' },
          },
          required: ['question', 'input_type'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'call_api',
        description:
          '调用系统已有接口执行CRUD操作。增删改操作需要用户确认。仅支持已注册的路径: /v1/employee, /v1/new-student-entry, /v1/resigned-student, /v1/promotion, /v1/active-student, /v1/dashboard/summary, /v1/dashboard1/province, /v1/dashboard1/center, /v1/talent-workbench/*, /v1/knowledge-chunks, /v1/domain, /v1/indicator-settings, /v1/user。GET查询参数必须拼接在url上(例如 /v1/employee?current=1&size=10)，不要放到body里。',
        parameters: {
          type: 'object',
          properties: {
            method: { type: 'string', enum: ['GET', 'POST', 'PUT', 'DELETE'], description: 'HTTP方法' },
            url: { type: 'string', description: '以 /v1 开头的完整路径，查询参数必须通过url query传递' },
            body: { type: 'object', description: '请求体，仅POST/PUT需要' },
          },
          required: ['method', 'url'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'sql_query',
        description: '执行只读SELECT查询数据库。',
        parameters: {
          type: 'object',
          properties: { query: { type: 'string', description: 'SELECT查询语句' } },
          required: ['query'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'rag_search',
        description: '从知识库中检索相关文档片段。',
        parameters: {
          type: 'object',
          properties: {
            question: { type: 'string', description: '检索问题' },
            topK: { type: 'integer', description: '返回数量，默认3', default: 3 },
          },
          required: ['question'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_province_indicators',
        description: '获取省区指标看板数据。需要 period 参数（如 2025-06 或 2025-Q2）',
        parameters: {
          type: 'object',
          properties: { period: { type: 'string', description: '月份或季度' } },
          required: ['period'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'get_center_indicators',
        description: '获取中心指标看板数据。需要 period 参数',
        parameters: {
          type: 'object',
          properties: { period: { type: 'string', description: '月份或季度' } },
          required: ['period'],
        },
      },
    },
    {
      type: 'function',
      function: {
        name: 'export_interactive',
        description: '导出Excel文件。需要 columns（列名数组）、rows（数据行数组）、filename（文件名）参数。',
        parameters: {
          type: 'object',
          properties: {
            columns: { type: 'array', items: { type: 'string' }, description: '列名数组' },
            rows: { type: 'array', items: { type: 'object' }, description: '数据行数组' },
            filename: { type: 'string', description: '导出文件名' },
          },
          required: ['columns', 'rows', 'filename'],
        },
      },
    },
  ];

  private toolDisplayNames: Record<string, string> = {
    ask_user: '询问用户',
    call_api: '系统接口调用',
    sql_query: '数据库查询',
    rag_search: '知识库检索',
    get_province_indicators: '省区指标看板',
    get_center_indicators: '中心指标看板',
    export_interactive: '导出Excel',
  };

  constructor(
    private config: ConfigService,
    private dashboardService: Dashboard1Service,
    private httpService: HttpService,
    private ragService: RagService,
    private sqlService: SqlService,
    private localModelProcessService: LocalModelProcessService,
    private llmClientFactory: LlmClientFactory,
    private skillRegistry: SkillRegistry,
    private prisma: PrismaService,
  ) {
    setInterval(() => this.cleanExpiredSessions(), 60 * 1000);
  }

  async streamChat(
    messages: { role: string; content: string }[],
    onChunk: (chunk: any) => void,
    userToken?: string,
    conversationId?: string,
    model: string = 'cloud',
    skipModelStart = false,
    userId?: string,
  ) {
    const normalizedModel = this.normalizeModel(model);

    if (this.isLocalModel(normalizedModel) && !skipModelStart) {
      onChunk({ type: 'model_start', content: '正在启动本地模型...' });
      const startResult = await this.localModelProcessService.ensureModelRunning();
      if (!startResult.success) {
        onChunk({ type: 'error', error: `启动失败: ${startResult.message}` });
        return { conversationId: uuidv4(), status: 'completed' };
      }
      onChunk({ type: 'model_ready', content: '本地模型已就绪' });
    }

    return this.handleChat(messages, onChunk, userToken, conversationId, normalizedModel, userId);
  }

  private normalizeModel(model: string): string {
    if (model === 'cloud') return 'cloud:';
    if (model === 'local') return 'local:';
    if (model === 'siliconflow') return 'siliconflow:';
    return model;
  }

  private isLocalModel(model: string): boolean {
    return model.startsWith('local:');
  }

  private getModelType(model: string): string {
    if (model.startsWith('cloud:')) return 'cloud';
    if (model.startsWith('local:')) return 'local';
    if (model.startsWith('siliconflow:')) return 'siliconflow';
    return 'cloud';
  }

  private async handleChat(
    messages: { role: string; content: string }[],
    onChunk: (chunk: any) => void,
    userToken?: string,
    conversationId?: string,
    model: string = 'cloud:',
    userId?: string,
  ) {
    const coreSystemMsg: ChatCompletionMessageParam = {
      role: 'system',
      content: this.CORE_SYSTEM_PROMPT,
    };

    let rawMessages: ChatCompletionMessageParam[];
    let pendingConfirmation: Session['pendingConfirmation'] | undefined;
    let pendingUserInput: Session['pendingUserInput'] | undefined;
    let currentConvId: string;
    const modelType = this.getModelType(model);

    if (conversationId && this.sessions.has(conversationId)) {
      const session = this.sessions.get(conversationId)!;
      rawMessages = session.messages;
      pendingConfirmation = session.pendingConfirmation;
      pendingUserInput = session.pendingUserInput;
      session.pendingConfirmation = undefined;
      session.pendingUserInput = undefined;
      currentConvId = conversationId;
      model = session.modelType;
    } else {
      const historyMessages: ChatCompletionMessageParam[] = messages
        .map((msg) => ({ role: msg.role as 'user' | 'assistant', content: msg.content }))
        .slice(-this.MAX_HISTORY);
      rawMessages = [coreSystemMsg, ...historyMessages];
      currentConvId = uuidv4();
      this.sessions.set(currentConvId, { messages: rawMessages, modelType: model, updatedAt: Date.now() });

      const title = (messages.find(m => m.role === 'user')?.content || '新对话').substring(0, 100);
      this.persistNewConversation(currentConvId, userId, title, modelType, messages).catch(err => {
        this.logger.error(`[AiChatService] 持久化会话失败: ${err.message}`);
      });
    }

    if (pendingConfirmation) {
      onChunk({ type: 'tool_call', toolName: '执行确认操作' });
      const execResult = await this.executeApiCall(pendingConfirmation.functionName, pendingConfirmation.functionArgs, userToken);
      rawMessages.push({ role: 'tool', tool_call_id: pendingConfirmation.toolCallId, content: JSON.stringify(execResult) });
    }

    if (pendingUserInput) {
      const userMsg = messages[messages.length - 1]?.content || '';
      rawMessages.push({ role: 'tool', tool_call_id: pendingUserInput.toolCallId, content: userMsg });
    }

    const latestUserMsg = messages[messages.length - 1];
    if (latestUserMsg && latestUserMsg.role === 'user') {
      const lastRaw = rawMessages[rawMessages.length - 1];
      if (!lastRaw || lastRaw.role !== 'user' || lastRaw.content !== latestUserMsg.content) {
        rawMessages.push({ role: 'user', content: latestUserMsg.content });
      }
    }

    onChunk({ conversation_id: currentConvId });

    const userQuery = [...messages].reverse().find(m => m.role === 'user')?.content || '';
    const workingConversation = await this.buildCompressedMessages(rawMessages, modelType, userQuery);

    const { client: llmClient } = this.llmClientFactory.getClientForModel(model);
    let loop = 0;
    const maxLoops = 15;
    let hasToolExecuted = false;
    let messageSeq = 0;

    while (loop < maxLoops) {
      try {
        this.logger.debug(`[AiChatService] 第${loop + 1}轮循环开始，对话长度: ${workingConversation.length}, model: ${model}`);
        const response = await llmClient.chat(workingConversation, this.tools, true, model);

        let assistantContent = '';
        let thinkingContent = '';
        let hasToolCalls = false;
        const toolCalls: any[] = [];
        let hasReasoning = false;

        for await (const chunk of response as AsyncIterable<any>) {
          if (chunk.reasoningContent) {
            thinkingContent += chunk.reasoningContent;
            if (!hasReasoning) {
              hasReasoning = true;
              onChunk({ type: 'thinking_start' });
            }
            onChunk({ type: 'thinking', content: chunk.reasoningContent });
          }

          if (chunk.content) {
            if (hasReasoning) {
              hasReasoning = false;
              onChunk({ type: 'thinking_end' });
            }
            assistantContent += chunk.content;
            onChunk({ type: 'content', content: chunk.content });
          }

          if (chunk.toolCalls) {
            if (hasReasoning) {
              hasReasoning = false;
              onChunk({ type: 'thinking_end' });
            }
            if (!chunk.isPartial) {
              hasToolCalls = true;
              toolCalls.push(...chunk.toolCalls);
            }
            for (let i = 0; i < chunk.toolCalls.length; i++) {
              const tc = chunk.toolCalls[i];
              onChunk({ type: 'tool_call', toolName: this.toolDisplayNames[tc.function.name] || tc.function.name, toolCallId: tc.id, args: tc.function.arguments, isPartial: chunk.isPartial });
            }
          }

          if (chunk.isDone) {
            if (hasReasoning) {
              onChunk({ type: 'thinking_end' });
            }
            break;
          }
        }

        this.logger.debug(`[AiChatService] 第${loop + 1}轮循环结束，assistantContent: "${assistantContent.substring(0, 100)}..."，toolCalls数量: ${toolCalls.length}`);

        if (toolCalls.length === 0) {
          if (hasToolExecuted && !assistantContent) {
            this.logger.debug(`[AiChatService] 工具已执行但模型未返回总结内容，强制触发总结对话`);
            const summaryPrompt: ChatCompletionMessageParam = {
              role: 'user',
              content: '请根据以上工具执行结果，用自然友好的语言进行总结，包括关键数据和结论。',
            };
            workingConversation.push(summaryPrompt);
            rawMessages.push(summaryPrompt);
            const summaryResponse = await llmClient.chat(workingConversation, [], true, model);
            for await (const chunk of summaryResponse as AsyncIterable<any>) {
              if (chunk.content) {
                assistantContent += chunk.content;
                onChunk({ type: 'content', content: chunk.content });
              }
              if (chunk.isDone) break;
            }
          }
          if (assistantContent) {
            const finalThinking = thinkingContent || undefined;
            this.persistMessage(currentConvId, 'assistant', assistantContent, undefined, undefined, undefined, undefined, finalThinking, ++messageSeq).catch(err => {
              this.logger.error(`[AiChatService] 持久化总结消息失败: ${err.message}`);
            });
          }
          break;
        }

        const assistantMsg: ChatCompletionMessageParam = {
          role: 'assistant',
          content: assistantContent || null,
          tool_calls: toolCalls.map((tc) => ({
            id: tc.id,
            type: 'function' as const,
            function: { name: tc.function.name, arguments: tc.function.arguments },
          })),
        };
        workingConversation.push(assistantMsg);
        rawMessages.push(assistantMsg);

        if (assistantContent) {
          this.persistMessage(currentConvId, 'assistant', assistantContent, undefined, undefined, undefined, undefined, thinkingContent || undefined, ++messageSeq).catch(err => {
            this.logger.error(`[AiChatService] 持久化助手消息失败: ${err.message}`);
          });
        }

        for (const tc of toolCalls) {
          const fnName = tc.function.name;
          const fnArgs = JSON.parse(tc.function.arguments || '{}');

          if (fnName === 'ask_user') {
            const session = this.sessions.get(currentConvId)!;
            session.pendingUserInput = {
              toolCallId: tc.id,
              question: fnArgs.question,
              inputType: fnArgs.input_type || 'text',
            };
            session.updatedAt = Date.now();
            this.persistMessage(currentConvId, 'tool_call', undefined, this.toolDisplayNames[fnName] || fnName, fnArgs, undefined, undefined, undefined, ++messageSeq).catch(() => {});
            onChunk({
              type: fnArgs.input_type === 'confirm' ? 'confirm_required' : 'user_input_required',
              confirmationId: uuidv4(),
              operation: { question: fnArgs.question },
              content: fnArgs.question,
            });
            return { conversationId: currentConvId, status: 'pending_user_input' };
          }

          this.persistMessage(currentConvId, 'tool_call', undefined, this.toolDisplayNames[fnName] || fnName, fnArgs, undefined, undefined, undefined, ++messageSeq).catch(() => {});

          let result: any;
          try {
            const skill = this.skillRegistry.getSkill(fnName);
            if (skill) {
              const skillResult = await skill.execute({
                userId: 'system',
                userToken,
                conversationId: currentConvId,
                onChunk,
              }, fnArgs);

              if (skillResult.pendingConfirmation) {
                const session = this.sessions.get(currentConvId)!;
                session.pendingConfirmation = { toolCallId: tc.id, functionName: fnName, functionArgs: fnArgs };
                session.updatedAt = Date.now();
                onChunk({ type: 'confirm_required', confirmationId: skillResult.pendingConfirmation.confirmationId, operation: skillResult.pendingConfirmation.operation });
                return { conversationId: currentConvId, status: 'pending_confirmation' };
              }

              result = skillResult.success ? skillResult.data : { error: skillResult.error };
            } else if (fnName === 'get_province_indicators') {
              result = await this.dashboardService.getProvinceIndicators(fnArgs.period);
            } else if (fnName === 'get_center_indicators') {
              result = await this.dashboardService.getCenterIndicators(fnArgs.period);
            } else {
              result = { error: '未知工具' };
            }
          } catch (e) {
            result = { error: (e as Error).message };
          }

          const toolMsg: ChatCompletionMessageParam = {
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(result),
          };
          workingConversation.push(toolMsg);
          rawMessages.push(toolMsg);

          const resultStr = JSON.stringify(result);
          const displayContent = resultStr.length > 2000 ? resultStr.substring(0, 2000) + '...（已截断，完整结果请查看表格或导出）' : resultStr;
          onChunk({ type: 'tool_result', toolName: this.toolDisplayNames[fnName] || fnName, content: displayContent });

          this.persistMessage(currentConvId, 'tool_result', undefined, this.toolDisplayNames[fnName] || fnName, undefined, result, (result as any)?.error, undefined, ++messageSeq).catch(() => {});
        }

        hasToolExecuted = true;
        const session = this.sessions.get(currentConvId)!;
        session.messages = rawMessages;
        session.updatedAt = Date.now();
        loop++;
      } catch (error) {
        onChunk({ type: 'error', error: (error as Error).message || '模型响应异常' });
        break;
      }
    }

    if (loop >= maxLoops) onChunk({ type: 'warning', content: '已达到最大工具调用次数' });
    return { conversationId: currentConvId, status: 'completed' };
  }

  async handleUserInput(conversationId: string, userInput: string, onChunk: (chunk: any) => void, userToken?: string) {
    const session = this.sessions.get(conversationId);
    if (!session) throw new Error('会话不存在');
    if (!session.pendingUserInput && !session.pendingConfirmation) throw new Error('无待处理的用户输入');

    const messages = session.messages.map(m => ({ role: m.role as string, content: m.content as string }));
    messages.push({ role: 'user', content: userInput });

    return this.streamChat(messages, onChunk, userToken, conversationId, session.modelType, true);
  }

  private readonly ALLOWED_PATH_PREFIXES = [
    '/v1/employee', '/v1/new-student-entry', '/v1/resigned-student', '/v1/promotion', '/v1/active-student',
    '/v1/dashboard', '/v1/dashboard1', '/v1/talent-workbench', '/v1/knowledge-chunks', '/v1/domain',
    '/v1/indicator-settings', '/v1/user', '/v1/role', '/v1/route', '/v1/authorization',
  ];

  private isPathAllowed(path: string): boolean {
    const pathWithoutQuery = path.split('?')[0].replace(/\/+$/, '');
    return this.ALLOWED_PATH_PREFIXES.some(p => pathWithoutQuery === p || pathWithoutQuery.startsWith(p + '/'));
  }

  private async callInternalApi(method: string, url: string, body?: any, userToken?: string) {
    const baseUrl = this.config.get('INTERNAL_API_BASE') || 'http://localhost:1314';
    const path = this.normalizePath(url);
    if (!this.isPathAllowed(path)) throw new Error(`接口不在允许列表: ${path}`);
    const headers: any = { 'Content-Type': 'application/json' };
    if (userToken) headers.Authorization = userToken.startsWith('Bearer ') ? userToken : `Bearer ${userToken}`;
    const response = await lastValueFrom(this.httpService.request({
      method: method?.toUpperCase() || 'GET',
      url: `${baseUrl}${path}`,
      data: ['POST', 'PUT', 'PATCH'].includes(method) ? body : undefined,
      headers,
    }));
    return response.data;
  }

  private normalizePath(url: string): string {
    if (!url) return '/';
    if (url.startsWith('http')) {
      try { const u = new URL(url); return u.pathname + u.search; } catch {}
    }
    let path = url.startsWith('/') ? url : `/${url}`;
    const [pathPart, ...rest] = path.split('?');
    return rest.length ? `${pathPart.replace(/\/+/g, '/')}?${rest.join('?')}` : pathPart.replace(/\/+/g, '/');
  }

  private async executeApiCall(fnName: string, args: any, userToken?: string) {
    if (fnName === 'call_api') return await this.callInternalApi(args.method, args.url, args.body, userToken);
    throw new Error(`不支持的操作: ${fnName}`);
  }

  // ============ 三级上下文压缩 ============

  private async buildCompressedMessages(
    rawMessages: ChatCompletionMessageParam[],
    modelType: string,
    userQuery: string,
  ): Promise<ChatCompletionMessageParam[]> {
    const result: ChatCompletionMessageParam[] = [];
    const systemParts: string[] = [this.CORE_SYSTEM_PROMPT];

    const nonSystemMessages = rawMessages.filter(m => m.role !== 'system');
    const userMsgCount = nonSystemMessages.filter(m => m.role === 'user').length;

    if (userMsgCount <= 1) {
      systemParts.push(this.DETAILED_RULES_PROMPT);
    }

    if (userQuery && this.shouldInjectRag(userQuery)) {
      const ragContext = await this.buildRagContext(userQuery);
      if (ragContext) {
        systemParts.push(ragContext);
      }
    }

    const { oldMessages, recentMessages } = this.splitMessagesByRounds(nonSystemMessages);
    if (oldMessages.length > 0) {
      systemParts.push(`[历史摘要] 共${oldMessages.length}条历史消息，已省略`);
    }

    result.push({ role: 'system', content: systemParts.join('\n\n') });
    result.push(...recentMessages);
    return result;
  }

  private splitMessagesByRounds(
    messages: ChatCompletionMessageParam[],
  ): { oldMessages: ChatCompletionMessageParam[]; recentMessages: ChatCompletionMessageParam[] } {
    const userIndices: number[] = [];
    for (let i = 0; i < messages.length; i++) {
      if (messages[i].role === 'user') userIndices.push(i);
    }
    if (userIndices.length <= this.KEEP_RECENT_ROUNDS) {
      return { oldMessages: [], recentMessages: messages };
    }
    const splitIndex = userIndices[userIndices.length - this.KEEP_RECENT_ROUNDS];
    return {
      oldMessages: messages.slice(0, splitIndex),
      recentMessages: messages.slice(splitIndex),
    };
  }

  private shouldInjectRag(userQuery: string): boolean {
    if (!userQuery?.trim()) return false;
    return this.RAG_TRIGGER_KEYWORDS.some(kw => userQuery.includes(kw));
  }

  private async buildRagContext(userQuery: string): Promise<string | null> {
    try {
      const results = await this.ragService.search(userQuery, 3);
      if (results.length === 0) return null;
      return '[相关表结构]\n' + results
        .map((r, i) => `[${i + 1}] (相似度: ${r.similarity.toFixed(2)})\n${r.content}`)
        .join('\n\n');
    } catch (err) {
      this.logger.warn(`[AiChatService] RAG检索失败: ${(err as Error).message}`);
      return null;
    }
  }

  private cleanExpiredSessions() {
    const now = Date.now();
    for (const [id, session] of this.sessions) {
      if (now - session.updatedAt > this.SESSION_TTL) this.sessions.delete(id);
    }
  }

  // ============ 对话历史持久化 ============

  private async persistNewConversation(
    conversationId: string,
    userId: string | undefined,
    title: string,
    modelType: string,
    messages: { role: string; content: string }[],
  ) {
    await this.prisma.aiChatConversation.create({
      data: {
        id: conversationId,
        userId: userId || 'anonymous',
        title,
        modelType,
        messageCount: 0,
      },
    });
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i];
      if (m.role === 'user') {
        await this.persistMessage(conversationId, m.role, m.content, undefined, undefined, undefined, undefined, undefined, i + 1);
      }
    }
  }

  private async persistMessage(
    conversationId: string,
    role: string,
    content?: string | null,
    toolName?: string,
    toolArgs?: any,
    toolResult?: any,
    toolError?: string,
    thinking?: string,
    seq?: number,
  ) {
    if (!seq) return;
    await this.prisma.aiChatMessage.create({
      data: {
        conversationId,
        role,
        content: content || null,
        toolName: toolName || null,
        toolArgs: toolArgs ? (toolArgs as any) : undefined,
        toolResult: toolResult ? (toolResult as any) : undefined,
        toolError: toolError || null,
        thinking: thinking || null,
        seq,
      },
    });
    await this.prisma.aiChatConversation.update({
      where: { id: conversationId },
      data: { messageCount: { increment: 1 }, updatedAt: new Date() },
    }).catch(() => {});
  }

  // ============ 对话历史查询 ============

  async listConversations(userId: string, page = 1, pageSize = 50, keyword?: string) {
    const where: any = { userId };
    if (keyword && keyword.trim()) {
      where.title = { contains: keyword.trim() };
    }
    const [total, list] = await Promise.all([
      this.prisma.aiChatConversation.count({ where }),
      this.prisma.aiChatConversation.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          title: true,
          modelType: true,
          messageCount: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
    ]);
    return { total, page, pageSize, list };
  }

  async getConversationDetail(id: string) {
    const conversation = await this.prisma.aiChatConversation.findUnique({
      where: { id },
    });
    if (!conversation) return null;
    const messages = await this.prisma.aiChatMessage.findMany({
      where: { conversationId: id },
      orderBy: { seq: 'asc' },
    });
    return { ...conversation, messages };
  }

  async getConversationMessages(id: string) {
    return this.prisma.aiChatMessage.findMany({
      where: { conversationId: id },
      orderBy: { seq: 'asc' },
    });
  }

  async deleteConversation(id: string) {
    await this.prisma.aiChatConversation.delete({ where: { id } });
  }
}
