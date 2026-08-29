import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { PageQuestionsQuery } from './question.query';

@QueryHandler(PageQuestionsQuery)
export class PageQuestionsHandler implements IQueryHandler<
  PageQuestionsQuery,
  PaginationResult<any>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: PageQuestionsQuery): Promise<PaginationResult<any>> {
    const { current, size, type, category, difficulty, keyword } = query;
    const where: any = {};
    if (type) where.type = type;
    if (category) where.category = { contains: category };
    if (difficulty) where.difficulty = difficulty;
    if (keyword) where.content = { contains: keyword, mode: 'insensitive' };

    const [total, records] = await Promise.all([
      this.prisma.question.count({ where }),
      this.prisma.question.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (current - 1) * size,
        take: size,
      }),
    ]);
    return { records, total, current, size };
  }
}
