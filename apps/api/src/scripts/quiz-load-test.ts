import 'dotenv/config';
import { performance } from 'node:perf_hooks';
import { createPrismaClient } from '@learnflow/db';
import { hashPassword } from '../auth/password.js';

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]!);
}

function extractCookieHeader(res: Response): string {
  const raw = res.headers.getSetCookie?.() ?? [];
  if (raw.length > 0) {
    return raw.map((c) => c.split(';')[0]!).join('; ');
  }
  const single = res.headers.get('set-cookie');
  return single ? single.split(';')[0]! : '';
}

interface PhaseMetric {
  ok: boolean;
  ms: number;
  status: number;
  cacheHeader?: string | null;
  error?: string;
}

async function timedFetch(url: string, init?: RequestInit): Promise<{ res: Response; ms: number }> {
  const t0 = performance.now();
  const res = await fetch(url, init);
  const ms = performance.now() - t0;
  return { res, ms };
}

async function main() {
  const apiBase = (process.env.API_BASE_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
  const databaseUrl = process.env.DATABASE_URL;
  const userCount = Math.max(2, Number(process.env.LOAD_USERS || '30'));
  const keepData = process.env.LOAD_KEEP_DATA === 'true';
  const loadPassword = 'LoadTest-Quiz-2026!';

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to prepare load-test students.');
  }

  console.log(`\n=== LearnFlow Concurrent Quiz Load Test ===`);
  console.log(`Target API : ${apiBase}`);
  console.log(`Concurrency: ${userCount} sinh viên đồng thời\n`);

  // 1. Kiểm tra API sẵn sàng
  const healthRes = await fetch(`${apiBase}/health/ready`);
  if (!healthRes.ok) {
    throw new Error(`API chưa sẵn sàng (${healthRes.status}). Hãy chạy pnpm dev trước.`);
  }

  const prisma = createPrismaClient(databaseUrl);

  try {
    // 2. Tìm bài Quiz mẫu đang PUBLISHED
    const quiz = await prisma.quiz.findFirst({
      where: {
        lesson: {
          module: {
            course: { status: 'PUBLISHED' },
          },
        },
      },
      include: {
        questions: { include: { options: true }, orderBy: { position: 'asc' } },
        lesson: {
          include: {
            module: { include: { course: true } },
          },
        },
      },
    });

    if (!quiz || quiz.questions.length === 0) {
      throw new Error('Không tìm thấy bài Quiz mẫu. Hãy chạy pnpm db:seed trước.');
    }

    const course = quiz.lesson.module.course;
    console.log(
      `Quiz mục tiêu: "${quiz.lesson.title}" (${course.courseCode}) — ${quiz.questions.length} câu hỏi`,
    );

    // 3. Tạo hoặc tái sử dụng N tài khoản sinh viên giả lập & ghi danh
    const passwordHash = await hashPassword(loadPassword);
    const loadUsers: Array<{ id: string; email: string }> = [];

    for (let i = 1; i <= userCount; i++) {
      const email = `load.quiz.${i}@example.test`;
      const user = await prisma.user.upsert({
        where: { email },
        create: {
          email,
          passwordHash,
          role: 'STUDENT',
          status: 'ACTIVE',
          studentCode: `LT26${String(i).padStart(4, '0')}`,
          fullName: `Sinh viên LoadTest ${i}`,
          cohort: 'LOAD-TEST',
          department: 'Khoa CNTT',
        },
        update: { passwordHash, status: 'ACTIVE', role: 'STUDENT' },
        select: { id: true, email: true },
      });
      loadUsers.push(user);
    }

    const loadUserIds = loadUsers.map((u) => u.id);

    // Dọn lượt thi cũ của nhóm load-test để đo chính xác 100%
    await prisma.quizAttempt.deleteMany({
      where: { quizId: quiz.id, userId: { in: loadUserIds } },
    });

    for (const u of loadUsers) {
      await prisma.enrollment.upsert({
        where: { userId_courseId: { userId: u.id, courseId: course.id } },
        create: {
          userId: u.id,
          courseId: course.id,
          status: 'ACTIVE',
          structureVersion: course.structureVersion,
          requiredLessonIds: [quiz.lessonId],
        },
        update: { status: 'ACTIVE' },
      });
    }

    // 4. Đăng nhập trước cho toàn bộ sinh viên (thu session cookie + CSRF)
    console.log(`Đang tạo phiên đăng nhập cho ${userCount} sinh viên...`);
    const sessions = await Promise.all(
      loadUsers.map(async (u) => {
        const res = await fetch(`${apiBase}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: u.email, password: loadPassword }),
        });
        if (!res.ok) {
          throw new Error(`Login failed for ${u.email}: HTTP ${res.status}`);
        }
        const cookie = extractCookieHeader(res);
        const data = (await res.json()) as { csrfToken: string };
        return { ...u, cookie, csrfToken: data.csrfToken };
      }),
    );

    // Ngắt kết nối Prisma của script trước đợt cao tải để không tranh connection pool với API server trên Cloud
    await prisma.$disconnect();

    // Warm-up 1 request catalog để đánh giá tỷ lệ Redis X-Cache HIT trong đợt cao tải
    await fetch(`${apiBase}/courses`);

    // 5. Đợt cao tải đồng thời (Peak Concurrency Burst)
    console.log(`Bắt đầu mô phỏng ${userCount} sinh viên thi & nộp bài ĐỒNG THỜI...`);
    const burstStart = performance.now();

    const catalogMetrics: PhaseMetric[] = [];
    const startMetrics: PhaseMetric[] = [];
    const saveMetrics: PhaseMetric[] = [];
    const submitMetrics: PhaseMetric[] = [];

    await Promise.all(
      sessions.map(async (s) => {
        const commonHeaders = {
          Cookie: s.cookie,
          'X-CSRF-Token': s.csrfToken,
          'Content-Type': 'application/json',
        };

        // 5a. Đọc danh mục khóa học (Read-heavy + Redis Cache)
        const cat = await timedFetch(`${apiBase}/courses`, {
          headers: { Cookie: s.cookie },
        });
        catalogMetrics.push({
          ok: cat.res.ok,
          ms: cat.ms,
          status: cat.res.status,
          cacheHeader: cat.res.headers.get('x-cache'),
        });

        // 5b. Bắt đầu làm bài Quiz
        const started = await timedFetch(`${apiBase}/lessons/${quiz.lessonId}/quiz/attempts`, {
          method: 'POST',
          headers: commonHeaders,
        });
        if (!started.res.ok) {
          startMetrics.push({
            ok: false,
            ms: started.ms,
            status: started.res.status,
            error: await started.res.text(),
          });
          return;
        }
        const attempt = (await started.res.json()) as {
          id: string;
          questions: Array<{ id: string; options: Array<{ id: string }> }>;
        };
        startMetrics.push({ ok: true, ms: started.ms, status: started.res.status });

        // 5c. Autosave đáp án từng câu hỏi
        for (const q of attempt.questions) {
          const picked = q.options[0];
          if (!picked) continue;
          const saved = await timedFetch(
            `${apiBase}/quiz-attempts/${attempt.id}/answers/${q.id}`,
            {
              method: 'PUT',
              headers: commonHeaders,
              body: JSON.stringify({ optionId: picked.id }),
            },
          );
          saveMetrics.push({
            ok: saved.res.ok,
            ms: saved.ms,
            status: saved.res.status,
            ...(saved.res.ok ? {} : { error: await saved.res.text() }),
          });
        }

        // 5d. Nộp bài thi & chấm điểm
        const submitted = await timedFetch(`${apiBase}/quiz-attempts/${attempt.id}/submit`, {
          method: 'POST',
          headers: commonHeaders,
        });
        submitMetrics.push({
          ok: submitted.res.ok,
          ms: submitted.ms,
          status: submitted.res.status,
          ...(submitted.res.ok ? {} : { error: await submitted.res.text() }),
        });
      }),
    );

    const totalBurstMs = performance.now() - burstStart;
    const totalRequests =
      catalogMetrics.length + startMetrics.length + saveMetrics.length + submitMetrics.length;
    const rps = (totalRequests / (totalBurstMs / 1000)).toFixed(1);

    // 6. Kiểm tra tính toàn vẹn dữ liệu trong PostgreSQL
    const verifyPrisma = createPrismaClient(databaseUrl);
    try {
      const submittedCount = await verifyPrisma.quizAttempt.count({
        where: { quizId: quiz.id, userId: { in: loadUserIds }, status: 'SUBMITTED' },
      });

      const summarize = (name: string, list: PhaseMetric[]) => {
        const sorted = list.map((m) => m.ms).sort((a, b) => a - b);
        const passed = list.filter((m) => m.ok).length;
        const errRate = list.length > 0 ? (((list.length - passed) / list.length) * 100).toFixed(1) : '0.0';
        return {
          Phase: name,
          Requests: list.length,
          Success: `${passed}/${list.length}`,
          'Error%': `${errRate}%`,
          'p50(ms)': percentile(sorted, 50),
          'p95(ms)': percentile(sorted, 95),
          'max(ms)': percentile(sorted, 100),
        };
      };

      const cacheHits = catalogMetrics.filter((m) => m.cacheHeader === 'HIT').length;
      const cacheRatio =
        catalogMetrics.length > 0 ? ((cacheHits / catalogMetrics.length) * 100).toFixed(1) : '0.0';

      console.log('\n--- KẾT QUẢ LOAD TEST CAO TẢI QUIZ ---');
      console.table([
        summarize('1. Read Catalog (Cached)', catalogMetrics),
        summarize('2. Start Quiz Attempt', startMetrics),
        summarize('3. Autosave Answers', saveMetrics),
        summarize('4. Submit & Grade Quiz', submitMetrics),
      ]);

      console.log(`Tổng thời gian đợt tải : ${(totalBurstMs / 1000).toFixed(2)}s`);
      console.log(`Tổng số HTTP requests  : ${totalRequests} (~${rps} req/s)`);
      console.log(`Redis X-Cache HIT rate : ${cacheHits}/${catalogMetrics.length} (${cacheRatio}%)`);
      console.log(
        `Toàn vẹn DB (SUBMITTED): ${submittedCount}/${userCount} ${
          submittedCount === userCount ? '✓ PASS (0 duplicate / 0 lost write)' : '✗ MISMATCH'
        }`,
      );

      const sampleErr = [...startMetrics, ...saveMetrics, ...submitMetrics].find((m) => !m.ok);
      if (sampleErr) {
        console.log(`Mẫu lỗi gặp phải: HTTP ${sampleErr.status} — ${sampleErr.error ?? 'unknown'}`);
      }

      // 7. Dọn dữ liệu load-test (mặc định bật để giữ DB sạch)
      if (!keepData) {
        await verifyPrisma.quizAttempt.deleteMany({
          where: { quizId: quiz.id, userId: { in: loadUserIds } },
        });
        await verifyPrisma.enrollment.deleteMany({
          where: { courseId: course.id, userId: { in: loadUserIds } },
        });
        await verifyPrisma.user.deleteMany({
          where: { id: { in: loadUserIds } },
        });
        console.log(`Đã dọn sạch ${userCount} tài khoản load-test sau khi chạy.\n`);
      }

      if (submittedCount !== userCount) {
        process.exitCode = 1;
      }
    } finally {
      await verifyPrisma.$disconnect();
    }
  } finally {
    await prisma.$disconnect();
  }
}

void main();
