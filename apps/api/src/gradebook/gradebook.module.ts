import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseService } from '../database/database.service.js';
import { GradebookController } from './gradebook.controller.js';
import { GradebookService } from './gradebook.service.js';

@Module({
  imports: [AuthModule],
  controllers: [GradebookController],
  providers: [DatabaseService, GradebookService],
  exports: [GradebookService],
})
export class GradebookModule {}

