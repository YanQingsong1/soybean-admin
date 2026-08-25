import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { lastValueFrom } from 'rxjs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';


@Injectable()
export class RagService {
  private readonly logger = new Logger(RagService.name);
  private readonly embeddingModel: string;
  private readonly apiUrl: string;
  private readonly apiKey: string;
  private targetDimension = 1024; // 期望的向量维度（与数据库一致）

  constructor(
    private config: ConfigService,
    private prisma: PrismaService,
    private httpService: HttpService,
  ) {
    this.apiUrl = this.config.get('VOLCANO_API_URL')!;
    this.apiKey = this.config.get('VOLCANO_API_KEY')!;
    this.embeddingModel =
      this.config.get('VOLCANO_EMBEDDING_MODEL') ||
      'doubao-embedding-vision-250615';
  }

  async search(
    query: string,
    topK = 3,
  ): Promise<{ content: string; similarity: number }[]> {
    const vector = await this.embedText(query);
    this.logger.log(
      `向量维度: ${vector.length}，数据库期望: ${this.targetDimension}`,
    );

    const result: any[] = await this.prisma.$queryRaw`
      SELECT content, 1 - (embedding <=> ${vector}::vector) AS similarity
      FROM knowledge_chunks
      ORDER BY embedding <=> ${vector}::vector
      LIMIT ${topK}
    `;

    return result.map((row) => ({
      content: row.content,
      similarity: parseFloat(row.similarity),
    }));
  }

  private async embedText(text: string): Promise<number[]> {
    const url = `${this.apiUrl}/embeddings/multimodal`;

    // 先尝试带 dimensions 参数的请求
    try {
      const vector = await this.requestEmbedding(
        url,
        text,
        this.targetDimension,
      );
      return vector;
    } catch (error) {
      this.logger.warn(
        `指定维度 ${this.targetDimension} 失败，尝试默认维度: ${error.message}`,
      );
    }

    // 回退：不传 dimensions，使用模型默认维度
    const vector = await this.requestEmbedding(url, text);
    const actualDim = vector.length;
    if (actualDim !== this.targetDimension) {
      this.logger.warn(
        `实际向量维度 ${actualDim} 与数据库维度 ${this.targetDimension} 不匹配！` +
          `请修改 schema.prisma 中 knowledge_chunks.embedding 为 vector(${actualDim})，并重建表。`,
      );
    }
    return vector;
  }

  private async requestEmbedding(
    url: string,
    text: string,
    dimensions?: number,
  ): Promise<number[]> {
    const payload: any = {
      model: this.embeddingModel,
      input: [{ type: 'text', text }],
    };
    if (dimensions) {
      payload.dimensions = dimensions;
    }

    const response = await lastValueFrom(
      this.httpService.post(url, payload, {
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.apiKey}`,
        },
      }),
    );

    // 根据实际响应结构提取向量：data.data.embedding
    const embedding = response.data?.data?.embedding;
    if (!embedding || !Array.isArray(embedding)) {
      throw new Error(`无效的响应结构: ${JSON.stringify(response.data)}`);
    }
    return embedding;
  }
}
