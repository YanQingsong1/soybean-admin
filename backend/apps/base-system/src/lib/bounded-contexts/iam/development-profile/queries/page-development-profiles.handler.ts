import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { DevelopmentProfileProperties } from '../domain/development-profile.read.model';

import { PageDevelopmentProfilesQuery } from './page-development-profiles.query';

@QueryHandler(PageDevelopmentProfilesQuery)
export class PageDevelopmentProfilesHandler implements IQueryHandler<
  PageDevelopmentProfilesQuery,
  PaginationResult<DevelopmentProfileProperties>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: PageDevelopmentProfilesQuery,
  ): Promise<PaginationResult<DevelopmentProfileProperties>> {
    const {
      current,
      size,
      name,
      center,
      selectionTag,
      trainingDirection,
      entryDateStart,
      entryDateEnd,
    } = query.params;
    const where: any = {};

    if (name) where.name = { contains: name };
    if (center) where.center = { contains: center };
    if (selectionTag) where.selectionTag = { contains: selectionTag };
    if (trainingDirection) where.trainingDirection = { contains: trainingDirection };

    if (entryDateStart || entryDateEnd) {
      where.entryDate = {};
      if (entryDateStart) where.entryDate.gte = new Date(entryDateStart);
      if (entryDateEnd) where.entryDate.lte = new Date(entryDateEnd);
    }

    const [records, total] = await Promise.all([
      this.prisma.developmentProfile.findMany({
        where,
        skip: (current - 1) * size,
        take: size,
        orderBy: { entryDate: 'desc' },
      }),
      this.prisma.developmentProfile.count({ where }),
    ]);

    return { records, total, current, size };
  }
}
