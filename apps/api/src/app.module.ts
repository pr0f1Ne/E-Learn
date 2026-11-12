import { Module } from '@nestjs/common';
import { HealthModule } from './health/health.module.js';
import { AuthModule } from './auth/auth.module.js';
import { CoursesModule } from './courses/courses.module.js';
import { LearningModule } from './learning/learning.module.js';
import { QuizzesModule } from './quizzes/quizzes.module.js';
import { AssignmentsModule } from './assignments/assignments.module.js';
import { DashboardModule } from './dashboard/dashboard.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AnnouncementsModule } from './announcements/announcements.module.js';
import { AcademicModule } from './academic/academic.module.js';
import { GradebookModule } from './gradebook/gradebook.module.js';

@Module({
  imports: [
    AuthModule,
    HealthModule,
    CoursesModule,
    LearningModule,
    QuizzesModule,
    AssignmentsModule,
    DashboardModule,
    NotificationsModule,
    AnnouncementsModule,
    AcademicModule,
    GradebookModule,
  ],
})
export class AppModule {}

