import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { createPrismaClient } from '@learnflow/db';
import { requireEnvironment } from '../config/environment.js';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  readonly client = createPrismaClient(requireEnvironment('DATABASE_URL'));

  async onModuleDestroy(): Promise<void> {
    await this.client.$disconnect();
  }
}
