import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';

import { PrismaService } from '@lib/shared/prisma/prisma.service';

import { DevelopmentProfileNodeProperties } from '../domain/development-profile-node.read.model';

import { ListNodesByProfileQuery } from './list-nodes.query';

@QueryHandler(ListNodesByProfileQuery)
export class ListNodesByProfileHandler implements IQueryHandler<
  ListNodesByProfileQuery,
  DevelopmentProfileNodeProperties[]
> {
  constructor(private readonly prisma: PrismaService) {}

  async execute(query: ListNodesByProfileQuery) {
    return this.prisma.developmentProfileNode.findMany({
      where: { profileId: query.profileId },
      orderBy: { sortOrder: 'asc' },
    });
  }
}