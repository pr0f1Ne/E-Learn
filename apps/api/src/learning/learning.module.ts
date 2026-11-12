import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CoursesModule } from '../courses/courses.module.js';
import { LearningController } from './learning.controller.js';

@Module({ imports: [AuthModule, CoursesModule], controllers: [LearningController] })
export class LearningModule {}
