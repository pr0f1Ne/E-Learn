import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CoursesController } from './courses.controller.js';
import { MediaService } from './media.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CoursesController],
  providers: [MediaService],
  exports: [MediaService],
})
export class CoursesModule {}
