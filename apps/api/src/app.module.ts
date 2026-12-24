import { Module } from '@nestjs/common';
import { RedisModule } from './common/redis.service.js';
import { RealtimeModule } from './notifications/realtime.service.js';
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
import { TuitionModule } from './tuition/tuition.module.js';
import { CurriculumModule } from './curriculum/curriculum.module.js';
import { CourseWorkspaceModule } from './course-workspace/course-workspace.module.js';
import { AiModule } from './ai/ai.module.js';

@Module({
  imports: [
    RedisModule,
    RealtimeModule,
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
    TuitionModule,
    CurriculumModule,
    CourseWorkspaceModule,
    AiModule,
  ],
})
export class AppModule {}

