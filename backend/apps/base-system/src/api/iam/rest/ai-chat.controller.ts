import { Controller, Post, Body, Res, Req, Get, Param, Query, Delete } from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';

import { AiChatService } from '@app/base-system/lib/bounded-contexts/iam/ai-chat/ai-chat.service';
import { DataExportService } from '@app/base-system/lib/bounded-contexts/iam/ai-chat/data-export.service';
import { LlmClientFactory } from '@app/base-system/lib/bounded-contexts/iam/ai-chat/llm/llm-client.factory';

@Controller('ai-chat')
export class AiChatController {
  constructor(
    private readonly aiChatService: AiChatService,
    private readonly dataExportService: DataExportService,
    private readonly llmClientFactory: LlmClientFactory,
  ) {}

  @Post('completions')
  async chat(
    @Body() body: { messages: { role: string; content: string }[]; model?: string; conversationId?: string },
    @Res() reply: FastifyReply,
    @Req() request: FastifyRequest,
  ) {
    reply.header('Content-Type', 'text/event-stream; charset=utf-8');
    reply.header('Cache-Control', 'no-cache');
    reply.header('Connection', 'keep-alive');
    reply.header('X-Accel-Buffering', 'no');
    reply.header('Transfer-Encoding', 'chunked');
    (reply as any)._compress = false;
    reply.raw.flushHeaders();
    const token = request.headers.authorization;
    const userId = (request as any).user?.id || 'system';
    try {
      await this.aiChatService.streamChat(
        body.messages,
        (chunk) => {
          if (!reply.raw.destroyed) reply.raw.write(`data: ${JSON.stringify(chunk)}\n\n`);
        },
        token,
        body.conversationId,
        body.model || 'cloud',
        false,
        userId,
      );
      if (!reply.raw.destroyed) reply.raw.write('data: [DONE]\n\n');
    } catch (err: any) {
      if (!reply.raw.destroyed) reply.raw.write(`data: ${JSON.stringify({ type: 'error', error: err.message })}\n\n`);
    } finally {
      if (!reply.raw.destroyed) reply.raw.end();
    }
  }

  @Get('models')
  async listModels() {
    const { providers, localModels } = this.llmClientFactory.listProviders();
    const configuredCloudModels = this.llmClientFactory.getCloudClient().getConfiguredModels();

    const providerModels: { provider: string; label: string; models: { name: string; displayName: string }[] }[] = [];

    for (const configured of configuredCloudModels) {
      const models: { name: string; displayName: string }[] = configured.models.map(m => ({
        name: m.name,
        displayName: m.displayName + (m.isDefault ? ' (默认)' : ''),
      }));
      providerModels.push({
        provider: configured.provider,
        label: configured.label,
        models,
      });
    }

    if (localModels.length > 0) {
      providerModels.push({
        provider: 'local',
        label: '本地模型',
        models: localModels.map((m) => ({ name: m.name, displayName: m.displayName + (m.isDefault ? ' (默认)' : '') })),
      });
    }

    return { providers: providerModels };
  }

  @Post('confirm')
  async confirm(@Body() body: { conversationId: string; confirmed: boolean }, @Res() reply: FastifyReply, @Req() request: FastifyRequest) {
    reply.raw.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    reply.raw.flushHeaders();
  }

  @Post('user-input')
  async userInput(@Body() body: { conversationId: string; userInput: string }, @Res() reply: FastifyReply, @Req() request: FastifyRequest) {
    reply.header('Content-Type', 'text/event-stream; charset=utf-8');
    reply.header('Cache-Control', 'no-cache');
    reply.header('Connection', 'keep-alive');
    reply.header('X-Accel-Buffering', 'no');
    reply.header('Transfer-Encoding', 'chunked');
    (reply as any)._compress = false;
    reply.raw.flushHeaders();
    const token = request.headers.authorization;
    try {
      await this.aiChatService.handleUserInput(body.conversationId, body.userInput, (chunk) => {
        if (!reply.raw.destroyed) reply.raw.write(`data: ${JSON.stringify(chunk)}\n\n`);
      }, token);
      if (!reply.raw.destroyed) reply.raw.write('data: [DONE]\n\n');
    } catch (err: any) {
      if (!reply.raw.destroyed) reply.raw.write(`data: ${JSON.stringify({ type: 'error', error: err.message })}\n\n`);
    } finally {
      if (!reply.raw.destroyed) reply.raw.end();
    }
  }

  @Get('conversations')
  async listConversations(
    @Req() request: FastifyRequest,
    @Query('page') page = '1',
    @Query('pageSize') pageSize = '50',
    @Query('keyword') keyword?: string,
  ) {
    const userId = (request as any).user?.id || 'system';
    return this.aiChatService.listConversations(
      userId,
      parseInt(page, 10) || 1,
      parseInt(pageSize, 10) || 50,
      keyword,
    );
  }

  @Get('conversations/:id')
  async getConversationDetail(@Param('id') id: string) {
    return this.aiChatService.getConversationDetail(id);
  }

  @Get('conversations/:id/messages')
  async getConversationMessages(@Param('id') id: string) {
    return this.aiChatService.getConversationMessages(id);
  }

  @Delete('conversations/:id')
  async deleteConversation(@Param('id') id: string) {
    await this.aiChatService.deleteConversation(id);
    return { success: true };
  }

  @Get('export-history')
  async getExportHistory(@Req() request: FastifyRequest, @Query('page') page = '1', @Query('pageSize') pageSize = '20') {
    const userId = (request as any).user?.id || 'system';
    return this.dataExportService.getHistory(userId, parseInt(page, 10) || 1, parseInt(pageSize, 10) || 20);
  }

  @Post('export-history/:id/delete')
  async deleteExportHistory(@Param('id') id: string) {
    await this.dataExportService.deleteHistory(parseInt(id, 10));
    return { success: true };
  }
}
