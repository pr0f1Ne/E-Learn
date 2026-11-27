import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TuitionController } from './tuition.controller.js';
import { TuitionService } from './tuition.service.js';

@Module({
  imports: [AuthModule],
  controllers: [TuitionController],
  providers: [TuitionService],
  exports: [TuitionService],
})
export class TuitionModule {}
