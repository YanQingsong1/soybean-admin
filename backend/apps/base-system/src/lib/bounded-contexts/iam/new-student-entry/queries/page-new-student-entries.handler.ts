import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { NewStudentEntryProperties } from '../domain/new-student-entry.read.model';

import { PageNewStudentEntriesQuery } from './page-new-student-entries.query';

@QueryHandler(PageNewStudentEntriesQuery)
export class PageNewStudentEntriesHandler
  implements
    IQueryHandler<
      PageNewStudentEntriesQuery,
      PaginationResult<NewStudentEntryProperties>
    >
{
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: PageNewStudentEntriesQuery,
  ): Promise<PaginationResult<NewStudentEntryProperties>> {
    const {
      current,
      size,
      employeeId,
      name,
      center,
      selectionTag,
      entryDateStart,
      entryDateEnd,
    } = query.params;

    const where: any = {};

    if (employeeId) {
      where.employeeId = { contains: employeeId };
    }
    if (name) {
      where.name = { contains: name };
    }
    if (center) {
      where.center = { contains: center };
    }
    if (selectionTag) {
      where.selectionTag = { contains: selectionTag };
    }
    if (entryDateStart || entryDateEnd) {
      where.entryDate = {};
      if (entryDateStart) {
        where.entryDate.gte = new Date(entryDateStart);
      }
      if (entryDateEnd) {
        where.entryDate.lte = new Date(entryDateEnd);
      }
    }

    const [records, total] = await Promise.all([
      this.prisma.newStudentEntry.findMany({
        where,
        skip: (current - 1) * size,
        take: size,
        orderBy: { entryDate: 'desc' },
      }),
      this.prisma.newStudentEntry.count({ where }),
    ]);

    return { records, total, current, size };
  }
}
