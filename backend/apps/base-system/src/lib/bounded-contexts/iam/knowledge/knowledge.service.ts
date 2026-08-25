import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';


@Injectable()
export class KnowledgeService {
  private readonly logger = new Logger(KnowledgeService.name);
  private readonly embeddingModel: string;
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private readonly targetDimension = 1024; // 数据库向量维度

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    private httpService: HttpService,
  ) {
    this.apiUrl = this.config.get<string>('VOLCANO_API_URL')!;
    this.apiKey = this.config.get<string>('VOLCANO_API_KEY')!;
    this.embeddingModel =
      this.config.get<string>('VOLCANO_EMBEDDING_MODEL') ||
      'ep-20260608141731-s86zg';
  }

  async findAll(page: number, pageSize: number, search?: string) {
    const where = search ? { content: { contains: search } } : {};
    const [list, total] = await Promise.all([
      this.prisma.knowledgeChunk.findMany({
        where,
        select: { id: true, content: true, createdAt: true, updatedAt: true },
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.knowledgeChunk.count({ where }),
    ]);
    return { list, total };
  }

  async create(content: string) {
    const vector = await this.embedText(content);
    this.logger.log(`向量维度: ${vector.length}`);
    await this.prisma.$executeRaw`
      INSERT INTO knowledge_chunks (content, embedding, created_at, updated_at)
      VALUES (${content}, ${vector}::vector, now(), now())
    `;
    return { success: true };
  }

  async remove(id: number) {
    await this.prisma.knowledgeChunk.delete({ where: { id } });
  }

  private async embedText(text: string): Promise<number[]> {
    const url = `${this.apiUrl}/embeddings/multimodal`;
    const payload: any = {
      model: this.embeddingModel,
      input: [{ type: 'text', text }],
    };
    if (this.targetDimension) payload.dimensions = this.targetDimension;

    try {
      const response = await lastValueFrom(
        this.httpService.post(url, payload, {
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${this.apiKey}`,
          },
        }),
      );
      return response.data?.data?.embedding;
    } catch (error) {
      if (error.response?.status === 400 && payload.dimensions != null) {
        delete payload.dimensions;
        const response = await lastValueFrom(
          this.httpService.post(url, payload, {
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${this.apiKey}`,
            },
          }),
        );
        return response.data?.data?.embedding;
      }
      throw error;
    }
  }
}
