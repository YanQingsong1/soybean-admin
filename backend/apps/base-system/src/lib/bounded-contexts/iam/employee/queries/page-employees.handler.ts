import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { pinyin } from 'pinyin-pro';

import { PaginationResult } from '@lib/shared/prisma/pagination';
import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { EmployeeProperties } from '../domain/employee.read.model';

import { PageEmployeesQuery } from './page-employees.query';


@QueryHandler(PageEmployeesQuery)
export class PageEmployeesHandler implements IQueryHandler<
  PageEmployeesQuery,
  PaginationResult<EmployeeProperties>
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(
    query: PageEmployeesQuery,
  ): Promise<PaginationResult<EmployeeProperties>> {
    const {
      current,
      size,
      name,
      center,
      position,
      jobLevel,
      entryDateStart,
      entryDateEnd,
      educationExclude,
      educationInclude,
      selectionTag,
      pinyin: pinyinStr, // 新增：拼音搜索参数
    } = query.params as any;

    const where: any = {};

    // ===== 拼音搜索独立分支 =====
    if (pinyinStr) {
      // 拼音搜索时忽略其他文本筛选，只使用拼音匹配姓名
      const allEmployees = await this.prisma.employee.findMany({
        select: { id: true, name: true },
      });

      const input = pinyinStr.toLowerCase().replace(/\s/g, '');
      const matchedIds: number[] = [];

      for (const emp of allEmployees) {
        if (!emp.name) continue;
        const fullPy = pinyin(emp.name, { toneType: 'none', type: 'array' })
          .join('')
          .toLowerCase();
        const firstPy = pinyin(emp.name, {
          pattern: 'first',
          toneType: 'none',
          type: 'array',
        })
          .join('')
          .toLowerCase();
        if (fullPy.includes(input) || firstPy.includes(input)) {
          matchedIds.push(emp.id);
        }
      }

      console.log(`拼音搜索：输入 ${input}，匹配到 ${matchedIds.length} 人`);

      if (matchedIds.length === 0) {
        return { records: [], total: 0, current, size };
      }

      // 只通过 id 列表查询，忽略其他条件
      const [records, total] = await Promise.all([
        this.prisma.employee.findMany({
          where: { id: { in: matchedIds } },
          skip: (current - 1) * size,
          take: size,
          orderBy: { entryDate: 'desc' },
        }),
        this.prisma.employee.count({ where: { id: { in: matchedIds } } }),
      ]);

      return { records, total, current, size };
    }

    // ===== 原有筛选逻辑（拼音搜索未启用时） =====
    if (name) where.name = { contains: name };
    if (center) where.center = { contains: center };

    // 岗位多值 OR
    if (position) {
      const positions = position
        .split(',')
        .map((p: string) => p.trim())
        .filter(Boolean);
      if (positions.length === 1) {
        where.position = { contains: positions[0] };
      } else if (positions.length > 1) {
        where.OR = positions.map((p: string) => ({
          position: { contains: p },
        }));
      }
    }

    // 职级多值 OR
    if (jobLevel) {
      const levels = jobLevel
        .split(',')
        .map((l: string) => l.trim())
        .filter(Boolean);
      if (levels.length > 0) {
        const jobOr = levels.map((l: string) => ({
          jobLevel: { contains: l },
        }));
        if (where.OR) {
          // 已有岗位 OR，需要合并为 AND
          const positionOr = where.OR;
          delete where.OR;
          where.AND = [{ OR: positionOr }, { OR: jobOr }];
        } else {
          where.OR = jobOr;
        }
      }
    }

    // 日期范围
    if (entryDateStart || entryDateEnd) {
      where.entryDate = {};
      if (entryDateStart) where.entryDate.gte = new Date(entryDateStart);
      if (entryDateEnd) where.entryDate.lte = new Date(entryDateEnd);
    }

    // 学历排除（可包含 NULL）
    if (educationExclude) {
      const tags: string[] = educationExclude
        .split(',')
        .map((s: string) => s.trim());
      const excludeConditions: any[] = [];
      const nullExclude = tags.some((t) => t.toUpperCase() === 'NULL');
      const normalTags = tags.filter((t) => t.toUpperCase() !== 'NULL');

      if (normalTags.length > 0) {
        excludeConditions.push({
          OR: normalTags.map((tag) => ({ educationTag: { contains: tag } })),
        });
      }
      if (nullExclude) {
        excludeConditions.push({ educationTag: null });
        excludeConditions.push({ educationTag: '' });
      }

      if (excludeConditions.length > 0) {
        where.AND = [
          ...(where.AND || []),
          {
            NOT:
              excludeConditions.length === 1
                ? excludeConditions[0]
                : { OR: excludeConditions },
          },
        ];
      }
    }

    // 学历包含（可包含 NULL）
    if (educationInclude) {
      const tags: string[] = educationInclude
        .split(',')
        .map((s: string) => s.trim());
      const includeConditions: any[] = [];
      const nullInclude = tags.some((t) => t.toUpperCase() === 'NULL');
      const normalTags = tags.filter((t) => t.toUpperCase() !== 'NULL');

      if (normalTags.length > 0) {
        includeConditions.push({
          OR: normalTags.map((tag) => ({ educationTag: { contains: tag } })),
        });
      }
      if (nullInclude) {
        includeConditions.push({ educationTag: null });
        includeConditions.push({ educationTag: '' });
      }

      if (includeConditions.length > 0) {
        where.AND = [
          ...(where.AND || []),
          includeConditions.length === 1
            ? includeConditions[0]
            : { OR: includeConditions },
        ];
      }
    }

    // 选拔标签
    if (selectionTag) {
      where.selectionTag = { contains: selectionTag };
    }

    console.log('最终查询条件：', JSON.stringify(where, null, 2));

    const [records, total] = await Promise.all([
      this.prisma.employee.findMany({
        where,
        skip: (current - 1) * size,
        take: size,
        orderBy: { entryDate: 'desc' },
      }),
      this.prisma.employee.count({ where }),
    ]);

    return { records, total, current, size };
  }
}
