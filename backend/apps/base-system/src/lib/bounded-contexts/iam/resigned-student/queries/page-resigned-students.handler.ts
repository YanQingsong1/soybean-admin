import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { ResignedStudentProperties } from '../domain/resigned-student.read.model';

import { PageResignedStudentsQuery } from './page-resigned-students.query';

@QueryHandler(PageResignedStudentsQuery)
export class PageResignedStudentsHandler implements IQueryHandler<
  PageResignedStudentsQuery,
  PaginationResult<ResignedStudentProperties>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: PageResignedStudentsQuery,
  ): Promise<PaginationResult<ResignedStudentProperties>> {
    const {
      current,
      size,
      name,
      center,
      selectionTag,
      entryDateStart,
      entryDateEnd,
      leaveDateStart,
      leaveDateEnd,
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

    if (leaveDateStart || leaveDateEnd) {
      where.leaveDate = {};
      if (leaveDateStart) where.leaveDate.gte = new Date(leaveDateStart);
      if (leaveDateEnd) where.leaveDate.lte = new Date(leaveDateEnd);
    }

    const [records, total] = await Promise.all([
      this.prisma.resignedStudent.findMany({
        where,
        skip: (current - 1) * size,
        take: size,
        orderBy: { leaveDate: 'desc' },
      }),
      this.prisma.resignedStudent.count({ where }),
    ]);

    return { records, total, current, size };
  }
}
