import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { GetTestPaperDetailQuery, PageTestPapersQuery } from './test-paper.query';

@QueryHandler(PageTestPapersQuery)
export class PageTestPapersHandler implements IQueryHandler<
  PageTestPapersQuery,
  PaginationResult<any>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: PageTestPapersQuery): Promise<PaginationResult<any>> {
    const { current, size, name, status } = query;
    const where: any = {};
    if (name) where.name = { contains: name, mode: 'insensitive' };
    if (status) where.status = status;

    const [total, records] = await Promise.all([
      this.prisma.testPaper.count({ where }),
      this.prisma.testPaper.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (current - 1) * size,
        take: size,
        include: { _count: { select: { questions: true } } },
      }),
    ]);
    return { records, total, current, size };
  }
}

@QueryHandler(GetTestPaperDetailQuery)
export class GetTestPaperDetailHandler implements IQueryHandler<
  GetTestPaperDetailQuery,
  any
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: GetTestPaperDetailQuery): Promise<any> {
    const paper = await this.prisma.testPaper.findUnique({
      where: { id: query.id },
      include: {
        questions: {
          orderBy: { sortOrder: 'asc' },
          include: { question: true },
        },
      },
    });
    if (!paper) return null;
    return paper;
  }
}
