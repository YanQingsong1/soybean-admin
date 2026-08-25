import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ActiveStudentProperties } from '../domain/active-student.read.model';

import { PageActiveStudentsQuery } from './page-active-students.query';

@QueryHandler(PageActiveStudentsQuery)
export class PageActiveStudentsHandler implements IQueryHandler<
  PageActiveStudentsQuery,
  PaginationResult<ActiveStudentProperties>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: PageActiveStudentsQuery,
  ): Promise<PaginationResult<ActiveStudentProperties>> {
    const {
      current,
      size,
      name,
      center,
      selectionTag,
      entryDateStart,
      entryDateEnd,
    } = query.params;
    const where: any = {};

    if (name) where.name = { contains: name };
    if (center) where.center = { contains: center };
    if (selectionTag) where.selectionTag = { contains: selectionTag };

    if (entryDateStart || entryDateEnd) {
      where.entryDate = {};
      if (entryDateStart) where.entryDate.gte = new Date(entryDateStart);
      if (entryDateEnd) where.entryDate.lte = new Date(entryDateEnd);
    }

    const [records, total] = await Promise.all([
      this.prisma.activeStudent.findMany({
        where,
        skip: (current - 1) * size,
        take: size,
        orderBy: { entryDate: 'desc' },
      }),
      this.prisma.activeStudent.count({ where }),
    ]);

    return { records, total, current, size };
  }
}
