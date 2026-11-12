import { randomBytes, scrypt as nodeScrypt } from 'node:crypto';
import { promisify } from 'node:util';
import { config } from 'dotenv';
import { resolve } from 'node:path';
import { createPrismaClient, type UserRole } from '../src/index.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

if (process.env.NODE_ENV === 'production') {
  throw new Error('Seed demo bị vô hiệu trong production.');
}

const demoPassword = process.env.SEED_DEMO_PASSWORD;
const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? demoPassword;
if (!demoPassword || !adminPassword) {
  console.log(
    'Bỏ qua seed: cần SEED_DEMO_PASSWORD và SEED_ADMIN_PASSWORD trong môi trường local/test.',
  );
  process.exit(0);
}

const accounts: Array<{
  email: string;
  password: string;
  role: UserRole;
  studentCode: string;
  fullName: string;
  cohort: string;
  department: string;
}> = [
  {
    email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test',
    password: adminPassword,
    role: 'ADMIN',
    studentCode: 'PDT001',
    fullName: 'Phòng Đào tạo Đại học',
    cohort: 'Cán bộ Quản lý Học vụ',
    department: 'Phòng Đào tạo',
  },
  {
    email: 'instructor1@example.test',
    password: demoPassword,
    role: 'INSTRUCTOR',
    studentCode: 'GV001',
    fullName: 'PGS.TS. Nguyễn Minh Hoàng',
    cohort: 'Giảng viên cao cấp',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'instructor2@example.test',
    password: demoPassword,
    role: 'INSTRUCTOR',
    studentCode: 'GV002',
    fullName: 'TS. Trần Thị Thu Hà',
    cohort: 'Giảng viên chính',
    department: 'Khoa Hệ thống Thông tin',
  },
  {
    email: 'student1@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020001',
    fullName: 'Lê Hoàng Nam',
    cohort: 'QH-2023-I/CQ-CNTT1',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student2@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020002',
    fullName: 'Phạm Ngọc Ánh',
    cohort: 'QH-2023-I/CQ-CNTT2',
    department: 'Khoa Công nghệ Thông tin',
  },
];

const scrypt = promisify(nodeScrypt);
const prisma = createPrismaClient(process.env.DATABASE_URL ?? '');

try {
  for (const account of accounts) {
    const passwordHash = await hashPassword(account.password);
    await prisma.user.upsert({
      where: { email: account.email },
      create: {
        email: account.email,
        passwordHash,
        role: account.role,
        studentCode: account.studentCode,
        fullName: account.fullName,
        cohort: account.cohort,
        department: account.department,
      },
      update: {
        passwordHash,
        role: account.role,
        status: 'ACTIVE',
        studentCode: account.studentCode,
        fullName: account.fullName,
        cohort: account.cohort,
        department: account.department,
      },
    });
  }
  console.log(`Đã seed ${accounts.length} tài khoản học vụ U2 (Admin, GV001/GV002, MSSV 23020001/23020002).`);

  // Seed Học kỳ (Semesters)
  const semester1 = await prisma.semester.upsert({
    where: { code: '2026_1' },
    create: {
      code: '2026_1',
      name: 'Học kỳ I - Năm học 2026-2027',
      isCurrent: true,
      registrationOpen: true,
      startDate: new Date('2026-09-01T00:00:00Z'),
      endDate: new Date('2027-01-15T23:59:59Z'),
    },
    update: {
      name: 'Học kỳ I - Năm học 2026-2027',
      isCurrent: true,
      registrationOpen: true,
    },
  });

  await prisma.semester.upsert({
    where: { code: '2025_2' },
    create: {
      code: '2025_2',
      name: 'Học kỳ II - Năm học 2025-2026',
      isCurrent: false,
      registrationOpen: false,
      startDate: new Date('2026-01-15T00:00:00Z'),
      endDate: new Date('2026-06-15T23:59:59Z'),
    },
    update: {
      name: 'Học kỳ II - Năm học 2025-2026',
      isCurrent: false,
      registrationOpen: false,
    },
  });

  const instructor1 = await prisma.user.findUnique({
    where: { email: 'instructor1@example.test' },
  });
  const instructor2 = await prisma.user.findUnique({
    where: { email: 'instructor2@example.test' },
  });

  if (instructor1 && instructor2) {
    const sampleCourses = [
      {
        slug: 'phat-trien-ung-dung-web-int3306',
        title: 'Phát triển ứng dụng Web',
        description:
          'Học phần trang bị kiến thức về kiến trúc Client-Server, RESTful API, bảo mật phiên làm việc (Session/CSRF), React và NestJS.',
        courseCode: 'INT3306_1',
        credits: 3,
        maxStudents: 60,
        dayOfWeek: 2,
        startPeriod: 1,
        endPeriod: 3,
        room: '302-G2',
        ownerId: instructor1.id,
        semesterId: semester1.id,
        status: 'PUBLISHED' as const,
      },
      {
        slug: 'he-quan-tri-co-so-du-lieu-int2211',
        title: 'Hệ quản trị Cơ sở dữ liệu',
        description:
          'Thiết kế lược đồ quan hệ chuẩn hóa, tối ưu truy vấn SQL, giao dịch ACID và kiểm soát đồng thời trong PostgreSQL.',
        courseCode: 'INT2211_1',
        credits: 4,
        maxStudents: 50,
        dayOfWeek: 4,
        startPeriod: 4,
        endPeriod: 6,
        room: '201-G3',
        ownerId: instructor1.id,
        semesterId: semester1.id,
        status: 'PUBLISHED' as const,
      },
      {
        slug: 'an-toan-va-bao-mat-thong-tin-int3307',
        title: 'An toàn và Bảo mật Thông tin',
        description:
          'Nguyên lý mật mã học, kiểm soát truy cập RBAC, phòng chống tấn công XSS/CSRF và kiểm định an toàn tập tin tải lên.',
        courseCode: 'INT3307_2',
        credits: 3,
        maxStudents: 45,
        dayOfWeek: 6,
        startPeriod: 7,
        endPeriod: 9,
        room: '405-E3',
        ownerId: instructor2.id,
        semesterId: semester1.id,
        status: 'PUBLISHED' as const,
      },
    ];

    for (const sc of sampleCourses) {
      await prisma.course.upsert({
        where: { slug: sc.slug },
        create: sc,
        update: {
          courseCode: sc.courseCode,
          credits: sc.credits,
          maxStudents: sc.maxStudents,
          dayOfWeek: sc.dayOfWeek,
          startPeriod: sc.startPeriod,
          endPeriod: sc.endPeriod,
          room: sc.room,
          semesterId: sc.semesterId,
        },
      });
    }
    console.log('Đã seed Học kỳ 2026_1 và 3 Lớp học phần mẫu (U2).');
  }

  const adminUser = await prisma.user.findUnique({
    where: { email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.test' },
  });

  const existingAnnouncements = await prisma.academicAnnouncement.count();
  if (existingAnnouncements === 0) {
    await prisma.academicAnnouncement.createMany({
      data: [
        {
          title: 'Thông báo kế hoạch đăng ký học phần Học kỳ I năm học 2026 - 2027',
          summary:
            'Phòng Đào tạo thông báo lịch mở cổng đăng ký tín chỉ và điều chỉnh lớp học phần cho sinh viên chính quy.',
          content:
            'Sinh viên thực hiện đăng ký học phần trực tuyến trên Cổng thông tin Đào tạo theo đúng khung giờ của từng khóa. Lưu ý kiểm tra kỹ điều kiện tiên quyết, giới hạn tín chỉ tối đa (24 tín chỉ/học kỳ) và tránh trùng lịch học trước khi xác nhận.',
          category: 'DANG_KY_HOC',
          pinned: true,
          authorId: adminUser?.id ?? null,
        },
        {
          title: 'Lịch thi kết thúc học phần và quy định làm bài đánh giá trực tuyến',
          summary:
            'Hướng dẫn quy chế làm bài kiểm tra trắc nghiệm (Quiz) và nộp bài tập lớn (Assignment) trên hệ thống.',
          content:
            'Đối với các học phần có bài kiểm tra trực tuyến hoặc bài tập lớn, sinh viên bắt buộc hoàn thành trước thời hạn đóng đề (Deadline UTC). Hệ thống tự động lưu đáp án (Autosave) và ghi nhận lịch sử các phiên bản nộp bài (Revisions).',
          category: 'LICH_THI',
          pinned: true,
          authorId: adminUser?.id ?? null,
        },
        {
          title: 'Quy định về chuẩn đầu ra Ngoại ngữ và Công nghệ thông tin khóa QH-2023..2026',
          summary:
            'Cập nhật danh mục chứng chỉ quốc tế tương đương và thời hạn nộp minh chứng xét chuẩn đầu ra.',
          content:
            'Sinh viên các chương trình đào tạo chuẩn và chất lượng cao cần hoàn thành chứng chỉ chuẩn đầu ra trước khi xét tốt nghiệp. Chi tiết bảng quy đổi điểm và quy trình nộp hồ sơ trực tuyến được cập nhật tại mục Học vụ.',
          category: 'HOC_VU',
          pinned: false,
          authorId: adminUser?.id ?? null,
        },
        {
          title: 'Hướng dẫn sử dụng Cổng thông tin Đào tạo & Học tập trực tuyến LearnFlow',
          summary:
            'Tài liệu hướng dẫn sinh viên và giảng viên truy cập học liệu, theo dõi tiến độ và nhận thông báo học vụ.',
          content:
            'LearnFlow University Portal tích hợp đồng bộ giữa quản lý đào tạo và học tập trực tuyến (LMS). Sinh viên sử dụng tài khoản được cấp để truy cập lớp học phần, xem bài giảng Video/PDF, làm bài kiểm tra và theo dõi bảng điểm.',
          category: 'THONG_BAO_CHUNG',
          pinned: false,
          authorId: adminUser?.id ?? null,
        },
      ],
    });
    console.log('Đã seed 4 thông báo học vụ mẫu (U1).');
  }
} finally {
  await prisma.$disconnect();
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString('base64url')}$${derived.toString('base64url')}`;
}
