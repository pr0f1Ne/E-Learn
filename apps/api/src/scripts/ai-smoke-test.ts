import 'dotenv/config';
import type { AuthUser } from '@learnflow/contracts';
import { AiAgentService } from '../ai/ai-agent.service.js';
import { AiInstructorCopilotService } from '../ai/ai-instructor-copilot.service.js';
import { AiLangGraphOrchestrator } from '../ai/ai-langgraph.orchestrator.js';
import { AiRagService } from '../ai/ai-rag.service.js';
import { AiToolsExecutor } from '../ai/ai-tools.executor.js';

async function main() {
  const student: AuthUser = {
    id: 'stu-smoke-1',
    email: 'student1@example.test',
    role: 'STUDENT',
    status: 'ACTIVE',
  };
  const instructor: AuthUser = {
    id: 'inst-smoke-1',
    email: 'instructor1@example.test',
    role: 'INSTRUCTOR',
    status: 'ACTIVE',
  };

  const mockDb = {
    client: {
      quizAttempt: { findFirst: async () => null },
      course: {
        findMany: async () => [
          {
            id: 'c1',
            courseCode: 'INT3306_1',
            slug: 'web',
            title: 'Phát triển ứng dụng Web',
            description: 'RESTful API, React, NestJS và bảo mật web',
            modules: [{ title: 'Chương 1', lessons: [{ id: 'l1', title: 'Quiz Web', type: 'QUIZ' }] }],
          },
        ],
        findUnique: async () => ({
          id: 'c1',
          courseCode: 'INT3306_1',
          title: 'Phát triển ứng dụng Web',
          description: 'RESTful API, React, NestJS và bảo mật web',
          ownerId: instructor.id,
          modules: [{ title: 'Chương 1', lessons: [{ title: 'HTTP & RESTful API' }] }],
        }),
      },
      aiDocumentChunk: {
        findMany: async () => [
          {
            id: 'ch1',
            courseId: 'c1',
            mediaAssetId: 'pdf1',
            title: 'Giao_trinh_Web_INT3306.pdf',
            pageNumber: 14,
            chunkIndex: 0,
            content:
              'RESTful API sử dụng các phương thức HTTP chuẩn GET, POST, PUT, DELETE và tuân theo kiến trúc phi trạng thái (stateless).',
          },
        ],
      },
    },
  };

  const mockCurriculum = {
    checkPrerequisitesForCourse: async () => null,
  };

  const rag = new AiRagService(mockDb as never);
  const executor = new AiToolsExecutor(
    mockDb as never,
    {} as never,
    {} as never,
    {} as never,
    mockCurriculum as never,
    {} as never,
    rag,
  );
  const langGraph = new AiLangGraphOrchestrator(executor);
  const agent = new AiAgentService(mockDb as never, executor, langGraph);
  const copilot = new AiInstructorCopilotService(mockDb as never);

  const status = agent.getStatus(student);
  console.log(`[1/4] AI Status: provider=${status.provider}, model=${status.model}, tools=${status.availableTools.length}`);

  const events: string[] = [];
  const streamRes = await agent.chatStream(
    student,
    { message: 'Mở trang thời khóa biểu của tôi', history: [] },
    (ev) => events.push(ev.type),
  );
  console.log(
    `[2/4] SSE Stream + Function Calling: provider=${streamRes.provider}, uiAction=${streamRes.uiAction?.type ?? 'none'}, events=[${[...new Set(events)].join(',')}]`,
  );

  const multiRes = await agent.chat(student, {
    message: 'Giải thích khái niệm RESTful môn Web và kiểm tra tiên quyết INT3405',
    history: [],
  });
  console.log(
    `[3/4] LangGraph Multi-Agent (RAG + Advisor): provider=${multiRes.provider}, model=${multiRes.model}, tools=[${multiRes.toolCalls.map((t) => t.toolName).join('+')}], citations=${multiRes.citations?.length ?? 0}`,
  );

  const giftRes = await copilot.generateGiftQuiz('c1', instructor, {
    questionCount: 2,
    topic: 'RESTful API',
  });
  console.log(
    `[4/4] Instructor Copilot GIFT: provider=${giftRes.provider}, validGift=${giftRes.giftText.includes('{') && giftRes.giftText.includes('=')}`,
  );
}

void main();
