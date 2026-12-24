import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { CourseWorkspaceModule } from '../course-workspace/course-workspace.module.js';
import { CurriculumModule } from '../curriculum/curriculum.module.js';
import { GradebookModule } from '../gradebook/gradebook.module.js';
import { QuizzesModule } from '../quizzes/quizzes.module.js';
import { TuitionModule } from '../tuition/tuition.module.js';
import { AiAgentService } from './ai-agent.service.js';
import { AiController } from './ai.controller.js';
import { AiInstructorCopilotService } from './ai-instructor-copilot.service.js';
import { AiLangGraphOrchestrator } from './ai-langgraph.orchestrator.js';
import { AiRagService } from './ai-rag.service.js';
import { AiTelemetryService } from './ai-telemetry.service.js';
import { AiToolsExecutor } from './ai-tools.executor.js';

@Module({
  imports: [
    AuthModule,
    CourseWorkspaceModule,
    QuizzesModule,
    GradebookModule,
    CurriculumModule,
    TuitionModule,
  ],
  controllers: [AiController],
  providers: [
    AiTelemetryService,
    AiRagService,
    AiToolsExecutor,
    AiLangGraphOrchestrator,
    AiInstructorCopilotService,
    AiAgentService,
  ],
})
export class AiModule {}
