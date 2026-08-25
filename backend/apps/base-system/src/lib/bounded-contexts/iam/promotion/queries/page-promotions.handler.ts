import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { PromotionProperties } from '../domain/promotion.read.model';

import { PagePromotionsQuery } from './page-promotions.query';

@QueryHandler(PagePromotionsQuery)
export class PagePromotionsHandler implements IQueryHandler<
  PagePromotionsQuery,
  PaginationResult<PromotionProperties>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: PagePromotionsQuery,
  ): Promise<PaginationResult<PromotionProperties>> {
    const {
      current,
      size,
      transferDateStart,
      transferDateEnd,
      preLevel,
      prePosition,
      postLevel,
      postPosition,
    } = query.params;
    const where: any = {};

    if (preLevel) where.preLevel = { contains: preLevel };
    if (prePosition) where.prePosition = { contains: prePosition };
    if (postLevel) where.postLevel = { contains: postLevel };
    if (postPosition) where.postPosition = { contains: postPosition };

    if (transferDateStart || transferDateEnd) {
      where.transferDate = {};
      if (transferDateStart)
        where.transferDate.gte = new Date(transferDateStart);
      if (transferDateEnd) where.transferDate.lte = new Date(transferDateEnd);
    }

    const [records, total] = await Promise.all([
      this.prisma.promotion.findMany({
        where,
        skip: (current - 1) * size,
        take: size,
        orderBy: { transferDate: 'desc' },
      }),
      this.prisma.promotion.count({ where }),
    ]);

    return { records, total, current, size };
  }
}
