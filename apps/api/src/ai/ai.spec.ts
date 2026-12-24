import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AiStreamEvent, AuthUser } from '@learnflow/contracts';
import { AiAgentService, inferLocalToolCall } from './ai-agent.service.js';
import { getToolsForRole } from './ai-tools.declarations.js';
import { AiToolsExecutor } from './ai-tools.executor.js';

const studentUser: AuthUser = {
  id: 'stu-1',
  email: 'student1@example.test',
  role: 'STUDENT',
  status: 'ACTIVE',
};

const adminUser: AuthUser = {
  id: 'adm-1',
  email: 'admin@example.test',
  role: 'ADMIN',
  status: 'ACTIVE',
};

describe('AI Agent Chatbot — Function Calling, RBAC & Vietnamese Intent Router (U10)', () => {
  it('chỉ cấp danh sách Tool đúng vai trò (Sinh viên không thấy tool quản trị)', () => {
    const studentTools = getToolsForRole('STUDENT').map((t) => t.name);
    const adminTools = getToolsForRole('ADMIN').map((t) => t.name);

    expect(studentTools).toContain('open_course_lesson');
    expect(studentTools).toContain('get_my_transcript');
    expect(studentTools).not.toContain('reset_student_quiz_attempts');
    expect(studentTools).not.toContain('add_student_to_course_by_email');

    expect(adminTools).toContain('reset_student_quiz_attempts');
    expect(adminTools).toContain('add_student_to_course_by_email');
    expect(adminTools).toContain('create_attendance_session');
  });

  it('chặn cứng Sinh viên thực thi tool của Admin/Giảng viên ở tầng Executor (Zero-Trust)', async () => {
    const executor = new AiToolsExecutor(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    await expect(
      executor.execute(
        'reset_student_quiz_attempts',
        { courseQuery: 'INT3306', studentIdentifier: 'ALL' },
        studentUser,
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('phân tích chính xác câu lệnh tiếng Việt tự nhiên thành Function Call JSON chuẩn', () => {
    expect(inferLocalToolCall('Cho tôi vào làm quiz môn Web', 'STUDENT')).toEqual({
      toolName: 'open_course_lesson',
      args: { courseQuery: 'web', lessonType: 'QUIZ' },
    });

    expect(inferLocalToolCall('Mở thời khóa biểu của tôi', 'STUDENT')).toEqual({
      toolName: 'navigate_portal_section',
      args: { section: 'timetable' },
    });

    expect(
      inferLocalToolCall('Reset lượt thi quiz môn INT3306 cho 23020001', 'ADMIN'),
    ).toEqual({
      toolName: 'reset_student_quiz_attempts',
      args: { courseQuery: 'INT3306', studentIdentifier: '23020001' },
    });

    expect(
      inferLocalToolCall('Thêm sinh viên nguyenvana@gmail.com vào lớp INT3306', 'INSTRUCTOR'),
    ).toEqual({
      toolName: 'add_student_to_course_by_email',
      args: { courseQuery: 'INT3306', email: 'nguyenvana@gmail.com' },
    });
  });

  it('tự động chặn hỏi đáp án khi sinh viên đang có lượt thi Quiz IN_PROGRESS', async () => {
    const mockDb = {
      client: {
        quizAttempt: {
          findFirst: vi.fn().mockResolvedValue({ id: 'active-attempt-1' }),
        },
      },
    };
    const executor = new AiToolsExecutor(
      mockDb as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const agent = new AiAgentService(mockDb as never, executor);

    const res = await agent.chat(studentUser, {
      message: 'Giải giúp câu này đáp án nào đúng?',
      history: [],
    });

    expect(res.toolCalls).toHaveLength(0);
    expect(res.uiAction).toBeNull();
    expect(res.reply).toContain('liêm chính học thuật');
  });

  it('trả về uiAction OPEN_LESSON khi mở Quiz thành công cho Admin', async () => {
    const mockDb = {
      client: {
        course: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'course-web-1',
              courseCode: 'INT3306_1',
              slug: 'phat-trien-ung-dung-web-int3306',
              title: 'Phát triển ứng dụng Web',
              modules: [
                {
                  lessons: [
                    { id: 'lesson-quiz-1', title: 'Kiểm tra Giữa kỳ Web', type: 'QUIZ' },
                  ],
                },
              ],
            },
          ]),
        },
      },
    };
    const executor = new AiToolsExecutor(
      mockDb as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const result = await executor.execute(
      'open_course_lesson',
      { courseQuery: 'Web', lessonType: 'QUIZ' },
      adminUser,
    );

    expect(result.ok).toBe(true);
    expect(result.uiAction).toEqual({
      type: 'OPEN_LESSON',
      courseId: 'course-web-1',
      lessonId: 'lesson-quiz-1',
      label: 'INT3306_1 › Kiểm tra Giữa kỳ Web',
    });
  });

  it('lưu hội thoại, tin nhắn và phát sự kiện SSE stream (meta -> status -> tool -> delta -> done)', async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    try {
      const mockDb = {
        client: {
          aiConversation: {
            create: vi.fn().mockResolvedValue({ id: 'conv-1' }),
            update: vi.fn().mockResolvedValue({ id: 'conv-1' }),
          },
          aiMessage: {
            create: vi
              .fn()
              .mockResolvedValueOnce({ id: 'msg-user-1' })
              .mockResolvedValueOnce({ id: 'msg-ai-1' }),
          },
          aiPendingAction: {
            create: vi.fn(),
          },
          quizAttempt: {
            findFirst: vi.fn().mockResolvedValue(null),
          },
        },
      };

      const executor = new AiToolsExecutor(
        mockDb as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
        {} as never,
      );
      const agent = new AiAgentService(mockDb as never, executor);

      const events: AiStreamEvent[] = [];
      const res = await agent.chatStream(
        studentUser,
        { message: 'Mở thời khóa biểu của tôi', history: [] },
        (ev) => events.push(ev),
      );

      expect(res.conversationId).toBe('conv-1');
      expect(res.messageId).toBe('msg-ai-1');
      expect(res.uiAction).toEqual({
        type: 'NAVIGATE_SECTION',
        section: 'timetable',
        label: 'Thời khóa biểu Tuần',
      });
      expect(events.map((e) => e.type)).toEqual(['meta', 'status', 'tool', 'delta', 'done']);
      expect(mockDb.client.aiConversation.create).toHaveBeenCalledTimes(1);
      expect(mockDb.client.aiMessage.create).toHaveBeenCalledTimes(2);
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it('bảo mật xác nhận HITL bằng confirmationId phía server (chặn hết hạn, hỗ trợ CANCEL và CONFIRM)', async () => {
    const updateMock = vi.fn().mockResolvedValue({});
    const findFirstMock = vi.fn();
    const mockDb = {
      client: {
        aiConversation: { update: vi.fn().mockResolvedValue({}) },
        aiMessage: { create: vi.fn().mockResolvedValue({ id: 'msg-confirm-1' }) },
        aiPendingAction: {
          findFirst: findFirstMock,
          update: updateMock,
        },
      },
    };

    const executor = new AiToolsExecutor(
      mockDb as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const executeSpy = vi.spyOn(executor, 'execute').mockResolvedValue({
      ok: true,
      summary: 'Đã reset 1 lượt làm bài của 23020001 (INT3306)',
      data: { deletedCount: 1 },
    });

    const agent = new AiAgentService(mockDb as never, executor);

    // 1. Không tìm thấy confirmationId
    findFirstMock.mockResolvedValueOnce(null);
    await expect(
      agent.confirmAction(adminUser, {
        confirmationId: '00000000-0000-4000-8000-000000000001',
        decision: 'CONFIRM',
      }),
    ).rejects.toThrow(NotFoundException);

    // 2. Hết hạn TTL
    findFirstMock.mockResolvedValueOnce({
      id: '00000000-0000-4000-8000-000000000002',
      userId: adminUser.id,
      conversationId: 'conv-1',
      toolName: 'reset_student_quiz_attempts',
      args: { courseQuery: 'INT3306', studentIdentifier: '23020001' },
      status: 'PENDING',
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(
      agent.confirmAction(adminUser, {
        confirmationId: '00000000-0000-4000-8000-000000000002',
        decision: 'CONFIRM',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(updateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: 'EXPIRED' }),
      }),
    );

    // 3. Hủy thao tác (CANCEL) -> không chạy executor
    findFirstMock.mockResolvedValueOnce({
      id: '00000000-0000-4000-8000-000000000003',
      userId: adminUser.id,
      conversationId: 'conv-1',
      toolName: 'reset_student_quiz_attempts',
      args: { courseQuery: 'INT3306', studentIdentifier: '23020001' },
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60_000),
    });
    const cancelRes = await agent.confirmAction(adminUser, {
      confirmationId: '00000000-0000-4000-8000-000000000003',
      decision: 'CANCEL',
    });
    expect(cancelRes.reply).toContain('Đã hủy');
    expect(executeSpy).not.toHaveBeenCalled();

    // 4. Xác nhận hợp lệ (CONFIRM) -> thực thi đúng args lưu ở server với confirmed: true
    findFirstMock.mockResolvedValueOnce({
      id: '00000000-0000-4000-8000-000000000004',
      userId: adminUser.id,
      conversationId: 'conv-1',
      toolName: 'reset_student_quiz_attempts',
      args: { courseQuery: 'INT3306', studentIdentifier: '23020001' },
      status: 'PENDING',
      expiresAt: new Date(Date.now() + 60_000),
    });
    const confirmRes = await agent.confirmAction(adminUser, {
      confirmationId: '00000000-0000-4000-8000-000000000004',
      decision: 'CONFIRM',
    });
    expect(executeSpy).toHaveBeenCalledWith(
      'reset_student_quiz_attempts',
      { courseQuery: 'INT3306', studentIdentifier: '23020001' },
      adminUser,
      { confirmed: true },
    );
    expect(confirmRes.reply).toContain('Đã xác nhận và thực thi thành công');
  });
});
