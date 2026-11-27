import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CourseWorkspaceController } from './course-workspace.controller.js';
import { CourseWorkspaceService } from './course-workspace.service.js';

@Module({
  imports: [AuthModule],
  controllers: [CourseWorkspaceController],
  providers: [CourseWorkspaceService],
  exports: [CourseWorkspaceService],
})
export class CourseWorkspaceModule {}
