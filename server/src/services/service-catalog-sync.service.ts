import { Injectable, OnModuleInit } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ServiceCatalog } from './catalog/service-catalog.js';

/** Ensure that every code-declared service has a row for subscriptions and admin state. */
@Injectable()
export class ServiceCatalogSync implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ServiceCatalog,
  ) {}

  async onModuleInit(): Promise<void> {
    for (const service of this.catalog.describe()) {
      await this.prisma.service.upsert({
        where: { id: service.id },
        create: { id: service.id },
        update: {},
      });
    }
  }
}
