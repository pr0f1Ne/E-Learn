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
  {
    email: 'student3@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020003',
    fullName: 'Nguyễn Đức Minh',
    cohort: 'QH-2023-I/CQ-KHMT1',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student4@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020004',
    fullName: 'Trần Thu Phương',
    cohort: 'QH-2023-I/CQ-KHMT1',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student5@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020005',
    fullName: 'Vũ Quang Huy',
    cohort: 'QH-2023-I/CQ-CNTT1',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student6@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020006',
    fullName: 'Đỗ Thị Mai Linh',
    cohort: 'QH-2023-I/CQ-CNTT2',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student7@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020007',
    fullName: 'Bùi Tuấn Kiệt',
    cohort: 'QH-2023-I/CQ-KHMT2',
    department: 'Khoa Hệ thống Thông tin',
  },
  {
    email: 'student8@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020008',
    fullName: 'Hoàng Gia Bảo',
    cohort: 'QH-2024-I/CQ-CNTT1',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student9@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020009',
    fullName: 'Ngô Khánh Huyền',
    cohort: 'QH-2024-I/CQ-KHMT1',
    department: 'Khoa Công nghệ Thông tin',
  },
  {
    email: 'student10@example.test',
    password: demoPassword,
    role: 'STUDENT',
    studentCode: '23020010',
    fullName: 'Đặng Thành Đạt',
    cohort: 'QH-2024-I/CQ-CNTT2',
    department: 'Khoa Hệ thống Thông tin',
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
  console.log(`Đã seed ${accounts.length} tài khoản học vụ U2 (Admin, GV001/GV002, 10 sinh viên 23020001..23020010).`);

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

  const semester2 = await prisma.semester.upsert({
    where: { code: '2025_2' },
    create: {
      code: '2025_2',
      name: 'Học kỳ II - Năm học 2025-2026',
      isCurrent: false,
      registrationOpen: false,
      creditUnitPrice: 520000,
      startDate: new Date('2026-01-15T00:00:00Z'),
      endDate: new Date('2026-06-15T23:59:59Z'),
    },
    update: {
      name: 'Học kỳ II - Năm học 2025-2026',
      isCurrent: false,
      registrationOpen: false,
      creditUnitPrice: 520000,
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
      {
        slug: 'tri-tue-nhan-tao-int3401',
        title: 'Trí tuệ nhân tạo',
        description:
          'Tìm kiếm heuristic, biểu diễn tri thức, suy diễn logic, xác suất và các thuật toán nền tảng của Trí tuệ nhân tạo (CN8).',
        courseCode: 'INT3401_1',
        credits: 3,
        maxStudents: 60,
        dayOfWeek: 3,
        startPeriod: 1,
        endPeriod: 3,
        room: '301-G2',
        ownerId: instructor1.id,
        semesterId: semester1.id,
        status: 'PUBLISHED' as const,
      },
      {
        slug: 'hoc-may-machine-learning-int3405',
        title: 'Học máy (Machine Learning)',
        description:
          'Học có giám sát, học không giám sát, hồi quy, SVM, cây quyết định, mạng nơ-ron và đánh giá mô hình học máy chuyên sâu CN8.',
        courseCode: 'INT3405_1',
        credits: 3,
        maxStudents: 50,
        dayOfWeek: 5,
        startPeriod: 7,
        endPeriod: 9,
        room: '204-GĐ2',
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
    console.log('Đã seed Học kỳ 2026_1 và 5 Lớp học phần mẫu (U2/U6).');

    // Seed các học phần nền tảng CN8 đã hoàn thành ở kỳ cũ 2025_2 cho student1 (làm cơ sở kiểm tra tiên quyết)
    const student1 = await prisma.user.findUnique({ where: { email: 'student1@example.test' } });
    if (student1) {
      const completedFoundationCourses = [
        { slug: 'nhap-mon-lap-trinh-int1008-20252', title: 'Nhập môn lập trình', courseCode: 'INT1008_1', credits: 3 },
        { slug: 'dai-so-mat1093-20252', title: 'Đại số', courseCode: 'MAT1093_1', credits: 4 },
        { slug: 'giai-tich-1-mat1041-20252', title: 'Giải tích 1', courseCode: 'MAT1041_1', credits: 4 },
        { slug: 'giai-tich-2-mat1042-20252', title: 'Giải tích 2', courseCode: 'MAT1042_1', credits: 4 },
        { slug: 'toan-hoc-roi-rac-int1050-20252', title: 'Toán học rời rạc', courseCode: 'INT1050_1', credits: 4 },
        { slug: 'xac-suat-thong-ke-mat1101-20252', title: 'Xác suất thống kê', courseCode: 'MAT1101_1', credits: 3 },
        { slug: 'lap-trinh-huong-doi-tuong-int2204-20252', title: 'Lập trình hướng đối tượng', courseCode: 'INT2204_1', credits: 3 },
        { slug: 'cau-truc-du-lieu-va-giai-thuat-int2210-20252', title: 'Cấu trúc dữ liệu và giải thuật', courseCode: 'INT2210_1', credits: 4 },
      ];

      for (const fc of completedFoundationCourses) {
        const course = await prisma.course.upsert({
          where: { slug: fc.slug },
          create: {
            slug: fc.slug,
            title: fc.title,
            description: `Học phần nền tảng CN8 (${fc.courseCode}) đã hoàn thành trong Học kỳ II 2025-2026.`,
            courseCode: fc.courseCode,
            credits: fc.credits,
            maxStudents: 80,
            ownerId: instructor1.id,
            semesterId: semester2.id,
            status: 'ARCHIVED',
          },
          update: {
            courseCode: fc.courseCode,
            credits: fc.credits,
            semesterId: semester2.id,
            status: 'ARCHIVED',
          },
        });

        await prisma.enrollment.upsert({
          where: { userId_courseId: { userId: student1.id, courseId: course.id } },
          create: {
            userId: student1.id,
            courseId: course.id,
            status: 'ACTIVE',
            structureVersion: 1,
            requiredLessonIds: [],
          },
          update: { status: 'ACTIVE' },
        });
      }
      console.log('Đã seed 8 học phần nền tảng CN8 đã tích lũy cho Sinh viên 1 (23020001).');
    }
  }

  // Seed Khung Chương trình Đào tạo CN8 - Khoa học Máy tính (UET - ĐHQGHN)
  const cn8Program = await prisma.curriculumProgram.upsert({
    where: { code: 'CN8' },
    create: {
      code: 'CN8',
      majorCode: '7480101',
      name: 'Cử nhân Khoa học máy tính (CN8 - UET ĐHQGHN)',
      totalCreditsRequired: 135,
      description:
        'Chương trình đào tạo Cử nhân ngành Khoa học máy tính (Mã xét tuyển CN8, Mã ngành 7480101) - Trường Đại học Công nghệ, ĐHQGHN. Đào tạo chuyên sâu về nền tảng thuật toán, hệ thống máy tính, trí tuệ nhân tạo, học máy và khoa học dữ liệu.',
    },
    update: {
      majorCode: '7480101',
      name: 'Cử nhân Khoa học máy tính (CN8 - UET ĐHQGHN)',
      totalCreditsRequired: 135,
    },
  });

  const cn8Courses: Array<{
    subjectCode: string;
    title: string;
    credits: number;
    recommendedSemester: number;
    knowledgeBlock: 'GENERAL_EDUCATION' | 'FOUNDATION' | 'CORE_MAJOR' | 'ELECTIVE_MAJOR' | 'GRADUATION';
    isMandatory: boolean;
    prerequisiteCodes: string[];
  }> = [
    // Học kỳ 1
    { subjectCode: 'PHI1006', title: 'Triết học Mác - Lênin', credits: 3, recommendedSemester: 1, knowledgeBlock: 'GENERAL_EDUCATION', isMandatory: true, prerequisiteCodes: [] },
    { subjectCode: 'MAT1093', title: 'Đại số', credits: 4, recommendedSemester: 1, knowledgeBlock: 'GENERAL_EDUCATION', isMandatory: true, prerequisiteCodes: [] },
    { subjectCode: 'MAT1041', title: 'Giải tích 1', credits: 4, recommendedSemester: 1, knowledgeBlock: 'GENERAL_EDUCATION', isMandatory: true, prerequisiteCodes: [] },
    { subjectCode: 'INT1008', title: 'Nhập môn lập trình', credits: 3, recommendedSemester: 1, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: [] },
    // Học kỳ 2
    { subjectCode: 'MAT1042', title: 'Giải tích 2', credits: 4, recommendedSemester: 2, knowledgeBlock: 'GENERAL_EDUCATION', isMandatory: true, prerequisiteCodes: ['MAT1041'] },
    { subjectCode: 'INT1050', title: 'Toán học rời rạc', credits: 4, recommendedSemester: 2, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: ['MAT1093'] },
    { subjectCode: 'INT2215', title: 'Lập trình nâng cao', credits: 4, recommendedSemester: 2, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: ['INT1008'] },
    { subjectCode: 'ELT2035', title: 'Tín hiệu và hệ thống', credits: 3, recommendedSemester: 2, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: ['MAT1041'] },
    // Học kỳ 3
    { subjectCode: 'MAT1101', title: 'Xác suất thống kê', credits: 3, recommendedSemester: 3, knowledgeBlock: 'GENERAL_EDUCATION', isMandatory: true, prerequisiteCodes: ['MAT1042'] },
    { subjectCode: 'INT2204', title: 'Lập trình hướng đối tượng', credits: 3, recommendedSemester: 3, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: ['INT1008'] },
    { subjectCode: 'INT2210', title: 'Cấu trúc dữ liệu và giải thuật', credits: 4, recommendedSemester: 3, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: ['INT1008', 'INT1050'] },
    { subjectCode: 'INT2212', title: 'Kiến trúc máy tính', credits: 4, recommendedSemester: 3, knowledgeBlock: 'FOUNDATION', isMandatory: true, prerequisiteCodes: ['INT1008'] },
    // Học kỳ 4
    { subjectCode: 'INT2211', title: 'Cơ sở dữ liệu', credits: 4, recommendedSemester: 4, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT1008'] },
    { subjectCode: 'INT2213', title: 'Mạng máy tính', credits: 4, recommendedSemester: 4, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT2212'] },
    { subjectCode: 'INT2214', title: 'Nguyên lý hệ điều hành', credits: 4, recommendedSemester: 4, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT2212'] },
    { subjectCode: 'INT2208', title: 'Công nghệ phần mềm', credits: 3, recommendedSemester: 4, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT2204'] },
    // Học kỳ 5
    { subjectCode: 'INT3103', title: 'Tối ưu hóa', credits: 3, recommendedSemester: 5, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['MAT1093', 'INT2210'] },
    { subjectCode: 'INT3401', title: 'Trí tuệ nhân tạo', credits: 3, recommendedSemester: 5, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT2210', 'MAT1101'] },
    { subjectCode: 'INT3306', title: 'Phát triển ứng dụng Web', credits: 3, recommendedSemester: 5, knowledgeBlock: 'ELECTIVE_MAJOR', isMandatory: false, prerequisiteCodes: ['INT2204'] },
    { subjectCode: 'INT3307', title: 'An toàn và Bảo mật thông tin', credits: 3, recommendedSemester: 5, knowledgeBlock: 'ELECTIVE_MAJOR', isMandatory: false, prerequisiteCodes: ['INT2213'] },
    // Học kỳ 6
    { subjectCode: 'INT3110', title: 'Phân tích và thiết kế thuật toán', credits: 3, recommendedSemester: 6, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT2210'] },
    { subjectCode: 'INT3405', title: 'Học máy (Machine Learning)', credits: 3, recommendedSemester: 6, knowledgeBlock: 'CORE_MAJOR', isMandatory: true, prerequisiteCodes: ['INT3401', 'MAT1101'] },
    { subjectCode: 'INT3406', title: 'Xử lý ngôn ngữ tự nhiên', credits: 3, recommendedSemester: 6, knowledgeBlock: 'ELECTIVE_MAJOR', isMandatory: false, prerequisiteCodes: ['INT3401'] },
    { subjectCode: 'INT3412', title: 'Thị giác máy tính', credits: 3, recommendedSemester: 6, knowledgeBlock: 'ELECTIVE_MAJOR', isMandatory: false, prerequisiteCodes: ['INT2210', 'MAT1093'] },
    // Học kỳ 7 & 8
    { subjectCode: 'INT3415', title: 'Học sâu và Ứng dụng (Deep Learning)', credits: 3, recommendedSemester: 7, knowledgeBlock: 'ELECTIVE_MAJOR', isMandatory: false, prerequisiteCodes: ['INT3405'] },
    { subjectCode: 'INT3507', title: 'Điện toán đám mây và Dữ liệu lớn', credits: 3, recommendedSemester: 7, knowledgeBlock: 'ELECTIVE_MAJOR', isMandatory: false, prerequisiteCodes: ['INT2211', 'INT2213'] },
    { subjectCode: 'INT4050', title: 'Thực tập doanh nghiệp CNTT', credits: 3, recommendedSemester: 7, knowledgeBlock: 'GRADUATION', isMandatory: true, prerequisiteCodes: ['INT2208'] },
    { subjectCode: 'INT4090', title: 'Khóa luận tốt nghiệp Khoa học máy tính', credits: 7, recommendedSemester: 8, knowledgeBlock: 'GRADUATION', isMandatory: true, prerequisiteCodes: ['INT4050'] },
  ];

  for (const item of cn8Courses) {
    await prisma.curriculumCourse.upsert({
      where: {
        programId_subjectCode: {
          programId: cn8Program.id,
          subjectCode: item.subjectCode,
        },
      },
      create: {
        programId: cn8Program.id,
        subjectCode: item.subjectCode,
        title: item.title,
        credits: item.credits,
        recommendedSemester: item.recommendedSemester,
        knowledgeBlock: item.knowledgeBlock,
        isMandatory: item.isMandatory,
        prerequisiteCodes: item.prerequisiteCodes,
      },
      update: {
        title: item.title,
        credits: item.credits,
        recommendedSemester: item.recommendedSemester,
        knowledgeBlock: item.knowledgeBlock,
        isMandatory: item.isMandatory,
        prerequisiteCodes: item.prerequisiteCodes,
      },
    });
  }
  console.log(`Đã seed Khung CTĐT CN8 - UET (${cn8Courses.length} học phần chuẩn & đồ thị tiên quyết).`);

  // Seed Đề thi Giám sát Chống gian lận mẫu và Điểm danh mẫu cho INT3306_1
  const webCourse = await prisma.course.findUnique({
    where: { slug: 'phat-trien-ung-dung-web-int3306' },
  });

  // Tạo sẵn Chương & Phòng thi Quiz Giám sát Chống gian lận cho lớp INT3306_1 và ghi danh student1
  const student1ForDemo = await prisma.user.findUnique({ where: { email: 'student1@example.test' } });
  if (webCourse && student1ForDemo) {
    let mod1 = await prisma.courseModule.findFirst({
      where: { courseId: webCourse.id, position: 1 },
    });
    if (!mod1) {
      mod1 = await prisma.courseModule.create({
        data: {
          courseId: webCourse.id,
          title: 'Chương 1: Kiến trúc Web Hiện đại & Bảo mật Phiên (Session/CSRF)',
          position: 1,
        },
      });
    }

    let quizLesson = await prisma.lesson.findFirst({
      where: { moduleId: mod1.id, type: 'QUIZ' },
    });
    if (!quizLesson) {
      quizLesson = await prisma.lesson.create({
        data: {
          moduleId: mod1.id,
          title: 'Kiểm tra Giữa kỳ: Bảo mật Ứng dụng Web & REST API (Phòng thi Giám sát)',
          type: 'QUIZ',
          position: 1,
          required: false,
        },
      });
    }

    const existingQuiz = await prisma.quiz.findUnique({ where: { lessonId: quizLesson.id } });
    if (!existingQuiz) {
      const createdQuiz = await prisma.quiz.create({
        data: {
          lessonId: quizLesson.id,
          durationMinutes: 15,
          maxAttempts: 3,
          passScore: 70,
          shuffleQuestions: true,
          shuffleOptions: true,
          requireFullscreen: true,
          maxViolations: 3,
        },
      });

      const sampleQuestions = [
        {
          prompt: 'Đâu là cách lưu trữ Session Token an toàn nhất trên trình duyệt để chống đánh cắp qua lỗ hổng XSS?',
          position: 1,
          points: 10,
          options: [
            { content: 'Lưu trong Cookie với cờ HttpOnly và SameSite=Lax', isCorrect: true, position: 1 },
            { content: 'Lưu trực tiếp chuỗi token trong window.localStorage', isCorrect: false, position: 2 },
            { content: 'Đính kèm session token trên thanh URL query string', isCorrect: false, position: 3 },
            { content: 'Lưu trong biến toàn cục của thẻ script ngoài', isCorrect: false, position: 4 },
          ],
        },
        {
          prompt: 'Trong cơ chế phòng chống CSRF Double-Submit của LearnFlow, máy chủ kiểm tra điều kiện gì trên các request POST/PUT/DELETE?',
          position: 2,
          points: 10,
          options: [
            { content: 'Mã băm SHA-256 của header X-CSRF-Token khớp với csrf_hash của phiên trong DB', isCorrect: true, position: 1 },
            { content: 'Chỉ kiểm tra địa chỉ IP của trình duyệt gửi lên', isCorrect: false, position: 2 },
            { content: 'Kiểm tra tên miền trong User-Agent header', isCorrect: false, position: 3 },
            { content: 'Không cần kiểm tra nếu đã gửi kèm Cookie', isCorrect: false, position: 4 },
          ],
        },
        {
          prompt: 'Mã trạng thái HTTP nào phù hợp nhất khi sinh viên đăng ký lớp học phần bị trùng thời khóa biểu hoặc thiếu môn tiên quyết?',
          position: 3,
          points: 10,
          options: [
            { content: '409 Conflict', isCorrect: true, position: 1 },
            { content: '200 OK', isCorrect: false, position: 2 },
            { content: '500 Internal Server Error', isCorrect: false, position: 3 },
            { content: '301 Moved Permanently', isCorrect: false, position: 4 },
          ],
        },
      ];

      for (const sq of sampleQuestions) {
        const qRecord = await prisma.quizQuestion.create({
          data: {
            quizId: createdQuiz.id,
            prompt: sq.prompt,
            position: sq.position,
            points: sq.points,
          },
        });
        for (const opt of sq.options) {
          await prisma.quizOption.create({
            data: {
              questionId: qRecord.id,
              content: opt.content,
              isCorrect: opt.isCorrect,
              position: opt.position,
            },
          });
        }
      }
    }

    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: student1ForDemo.id, courseId: webCourse.id } },
      create: {
        userId: student1ForDemo.id,
        courseId: webCourse.id,
        status: 'ACTIVE',
        structureVersion: 1,
        requiredLessonIds: [],
      },
      update: { status: 'ACTIVE' },
    });
  }
  console.log('Đã seed Phòng thi Chống gian lận mẫu cho INT3306_1.');

  // Seed dữ liệu Không gian Môn học chuẩn UET Courses (U8): Recent Announcements, 3 Nội dung Accordion, Links, Outcomes & Discussions
  if (webCourse && instructor1) {
    await prisma.course.update({
      where: { id: webCourse.id },
      data: {
        outcomes: [
          {
            code: 'CLO1',
            title: 'Thiết kế kiến trúc ứng dụng Web Full-stack',
            description: 'Phân tích và xây dựng được ứng dụng web theo mô hình Client-Server, RESTful API chuẩn HTTP và cơ sở dữ liệu quan hệ.',
            bloomLevel: 'Áp dụng (Apply)',
          },
          {
            code: 'CLO2',
            title: 'Đảm bảo an toàn bảo mật phiên và dữ liệu',
            description: 'Triển khai được cơ chế xác thực HttpOnly Cookie, chống tấn công CSRF Double-Submit, XSS và phân quyền RBAC.',
            bloomLevel: 'Phân tích (Analyze)',
          },
          {
            code: 'CLO3',
            title: 'Kiểm thử, đóng gói và vận hành hệ thống',
            description: 'Viết kiểm thử tự động (Unit/Integration), đóng gói Docker và trình bày báo cáo khoa học nhóm.',
            bloomLevel: 'Đánh giá (Evaluate)',
          },
        ],
      },
    });

    const existingCourseAnns = await prisma.courseAnnouncement.count({
      where: { courseId: webCourse.id },
    });
    if (existingCourseAnns === 0) {
      await prisma.courseAnnouncement.create({
        data: {
          courseId: webCourse.id,
          authorId: instructor1.id,
          title: 'Báo cáo Bài tập lớn số 2 - Bắt đầu từ ngày 01.12.2026 (Thứ 3, Ca 2)',
          content:
            'Các nhóm xem thứ tự trình bày của nhóm mình tại link "Link đăng ký nhóm Bài tập lớn số 2" để chuẩn bị bài trình bày theo thứ tự đã phân công. Mỗi nhóm trình bày 15 - 20 phút, chuẩn bị demo trực tiếp trên môi trường Docker và slide báo cáo.',
        },
      });
    }

    // Đồng bộ 3 khối Nội dung chuẩn UET Courses
    const mod1U8 = await prisma.courseModule.upsert({
      where: { courseId_position: { courseId: webCourse.id, position: 1 } },
      create: {
        courseId: webCourse.id,
        title: 'Nội dung 1: Giới thiệu tổng quan',
        position: 1,
      },
      update: { title: 'Nội dung 1: Giới thiệu tổng quan' },
    });

    const mod2U8 = await prisma.courseModule.upsert({
      where: { courseId_position: { courseId: webCourse.id, position: 2 } },
      create: {
        courseId: webCourse.id,
        title: 'Nội dung 2: SV tìm hiểu và triển khai Kiến trúc Web & Bảo mật Phiên',
        position: 2,
      },
      update: { title: 'Nội dung 2: SV tìm hiểu và triển khai Kiến trúc Web & Bảo mật Phiên' },
    });

    const mod3U8 = await prisma.courseModule.upsert({
      where: { courseId_position: { courseId: webCourse.id, position: 3 } },
      create: {
        courseId: webCourse.id,
        title: 'Nội dung 3: Khung giao tiếp khoa học & Đánh giá',
        position: 3,
      },
      update: { title: 'Nội dung 3: Khung giao tiếp khoa học & Đánh giá' },
    });

    const mod1LinksCount = await prisma.courseModuleLink.count({ where: { moduleId: mod1U8.id } });
    if (mod1LinksCount === 0) {
      await prisma.courseModuleLink.createMany({
        data: [
          {
            moduleId: mod1U8.id,
            title: 'Module 0 - Introduction.pdf',
            url: 'https://uet.vnu.edu.vn',
            category: 'EXTERNAL_LINK',
            position: 1,
          },
          {
            moduleId: mod1U8.id,
            title: 'Web Engineering & Security Handbook.pdf',
            url: 'https://developer.mozilla.org/en-US/docs/Web/Security',
            category: 'EXTERNAL_LINK',
            position: 2,
          },
          {
            moduleId: mod1U8.id,
            title: 'Link đăng ký nhóm Bài tập lớn số 2',
            url: 'https://docs.google.com/spreadsheets',
            category: 'COLLABORATION',
            position: 3,
          },
        ],
      });
    }

    const mod2LinksCount = await prisma.courseModuleLink.count({ where: { moduleId: mod2U8.id } });
    if (mod2LinksCount === 0) {
      await prisma.courseModuleLink.createMany({
        data: [
          {
            moduleId: mod2U8.id,
            title: 'OWASP Cheat Sheet: Cross-Site Request Forgery Prevention',
            url: 'https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html',
            category: 'EXTERNAL_LINK',
            position: 1,
          },
          {
            moduleId: mod2U8.id,
            title: 'Link GitHub mã nguồn mẫu LearnFlow University Portal',
            url: 'https://github.com/pr0f1Ne/E-Learn',
            category: 'COLLABORATION',
            position: 2,
          },
          {
            moduleId: mod2U8.id,
            title: 'Tài liệu hướng dẫn sử dụng NestJS & Prisma ORM',
            url: 'https://docs.nestjs.com',
            category: 'EXTERNAL_LINK',
            position: 3,
          },
        ],
      });
    }

    const mod3LinksCount = await prisma.courseModuleLink.count({ where: { moduleId: mod3U8.id } });
    if (mod3LinksCount === 0) {
      await prisma.courseModuleLink.createMany({
        data: [
          {
            moduleId: mod3U8.id,
            title: 'ResearchMethodology.pdf',
            url: 'https://uet.vnu.edu.vn',
            category: 'EXTERNAL_LINK',
            position: 1,
          },
        ],
      });
    }

    const existingDiscussions = await prisma.courseDiscussion.count({
      where: { courseId: webCourse.id },
    });
    if (existingDiscussions === 0) {
      await prisma.courseDiscussion.create({
        data: {
          courseId: webCourse.id,
          authorId: instructor1.id,
          title: 'Trao đổi & Giải đáp thắc mắc Bài tập lớn số 2',
          content:
            'Các nhóm có vướng mắc về kiến trúc API, Docker Compose hoặc kiểm thử tự động có thể đặt câu hỏi trực tiếp tại chủ đề này để giảng viên và các bạn cùng hỗ trợ.',
          pinned: true,
        },
      });
    }
    const existingAttendance = await prisma.attendanceSession.count({
      where: { courseId: webCourse.id },
    });
    if (existingAttendance === 0 && student1ForDemo) {
      const attSession = await prisma.attendanceSession.create({
        data: {
          courseId: webCourse.id,
          createdById: instructor1.id,
          title: 'Buổi 1 - Lý thuyết Kiến trúc Web & Bảo mật Phiên',
          sessionDate: new Date('2026-11-20T08:00:00Z'),
        },
      });
      await prisma.attendanceRecord.create({
        data: {
          sessionId: attSession.id,
          studentId: student1ForDemo.id,
          status: 'PRESENT',
          note: 'Tham gia đầy đủ và phát biểu xây dựng bài',
        },
      });
    }
    console.log('Đã seed Không gian lớp học phần chuẩn UET Courses (U8/U9) và Điểm danh mẫu cho INT3306_1.');
  }

  // Seed mock đầy đủ sinh viên, Quiz, Assignment, Submissions, Điểm danh & Thảo luận cho tất cả 5 lớp học phần hiện hành
  const allStudents = await prisma.user.findMany({
    where: { role: 'STUDENT', email: { startsWith: 'student' } },
    orderBy: { studentCode: 'asc' },
  });
  const studentByEmail = new Map(allStudents.map((s) => [s.email, s]));

  interface MockClassBlueprint {
    slug: string;
    moduleTitle: string;
    studentEmails: string[];
    quizTitle: string;
    quizQuestions: Array<{
      prompt: string;
      options: Array<{ content: string; isCorrect: boolean }>;
    }>;
    assignmentTitle: string;
    assignmentDescription: string;
    sampleSubmissions: Array<{
      email: string;
      comment: string;
      score: number | null;
      feedback: string | null;
    }>;
    announcementTitle: string;
    announcementContent: string;
    discussionTitle: string;
    discussionContent: string;
    discussionPosts: Array<{ email: string; content: string }>;
    attendanceTitles: [string, string];
  }

  const dueDateTwoWeeks = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  const classBlueprints: MockClassBlueprint[] = [
    {
      slug: 'phat-trien-ung-dung-web-int3306',
      moduleTitle: 'Nội dung 1: Giới thiệu tổng quan',
      studentEmails: [
        'student1@example.test',
        'student2@example.test',
        'student3@example.test',
        'student4@example.test',
        'student5@example.test',
        'student6@example.test',
        'student7@example.test',
        'student8@example.test',
        'student9@example.test',
        'student10@example.test',
      ],
      quizTitle: 'Kiểm tra Giữa kỳ: Bảo mật Ứng dụng Web & REST API (Phòng thi Giám sát)',
      quizQuestions: [
        {
          prompt: 'Đâu là cách lưu trữ Session Token an toàn nhất trên trình duyệt để chống đánh cắp qua XSS?',
          options: [
            { content: 'Lưu trong Cookie với cờ HttpOnly và SameSite=Lax', isCorrect: true },
            { content: 'Lưu trực tiếp chuỗi token trong window.localStorage', isCorrect: false },
            { content: 'Đính kèm session token trên thanh URL query string', isCorrect: false },
            { content: 'Lưu trong biến toàn cục của thẻ script ngoài', isCorrect: false },
          ],
        },
        {
          prompt: 'Trong cơ chế chống CSRF Double-Submit, máy chủ đối chiếu yếu tố nào trên request POST/PUT/DELETE?',
          options: [
            { content: 'Mã băm SHA-256 của header X-CSRF-Token khớp với csrf_hash trong DB', isCorrect: true },
            { content: 'Chỉ kiểm tra địa chỉ IP nguồn', isCorrect: false },
            { content: 'Kiểm tra chuỗi User-Agent', isCorrect: false },
            { content: 'Không cần kiểm tra khi đã có Cookie', isCorrect: false },
          ],
        },
        {
          prompt: 'Mã HTTP nào phù hợp nhất khi sinh viên đăng ký lớp học phần bị trùng lịch học?',
          options: [
            { content: '409 Conflict', isCorrect: true },
            { content: '200 OK', isCorrect: false },
            { content: '500 Internal Server Error', isCorrect: false },
            { content: '301 Moved Permanently', isCorrect: false },
          ],
        },
      ],
      assignmentTitle: 'Bài tập lớn số 1: Thiết kế RESTful API & Phân quyền RBAC',
      assignmentDescription:
        'Xây dựng tài liệu thiết kế OpenAPI 3.0 cho hệ thống quản lý lớp học phần, cài đặt đầy đủ xác thực Session Cookie HttpOnly, chống CSRF và viết tối thiểu 5 unit test RBAC. Nộp link GitHub + báo cáo giải thích kiến trúc.',
      sampleSubmissions: [
        {
          email: 'student3@example.test',
          comment:
            'Em đã hoàn thành thiết kế OpenAPI 3.0 cho 12 endpoints, cài đặt HttpOnly Cookie + CSRF Double-Submit và 8 unit test Vitest đạt 100% pass. Repo: https://github.com/demo/int3306-nhom3',
          score: 92,
          feedback: 'Kiến trúc rõ ràng, kiểm thử RBAC đầy đủ. Cần bổ sung thêm sơ đồ sequence cho luồng refresh session.',
        },
        {
          email: 'student4@example.test',
          comment:
            'Em đã triển khai đầy đủ REST API với NestJS + Prisma, sử dụng Zod validate dữ liệu đầu vào và trả về mã lỗi 403/409 đúng chuẩn HTTP.',
          score: 86,
          feedback: 'Cài đặt chuẩn REST và validation tốt. Nên tách riêng tầng PolicyService để dễ tái sử dụng.',
        },
        {
          email: 'student5@example.test',
          comment:
            'Nhóm em hoàn thiện phần Backend auth, middleware kiểm tra quyền ADMIN/INSTRUCTOR/STUDENT và Dockerfile multi-stage. Mong thầy góp ý phần rate-limit Redis.',
          score: 80,
          feedback: 'Triển khai Docker gọn nhẹ. Lưu ý đặt TTL rõ ràng cho key rate-limit trên Redis.',
        },
        {
          email: 'student6@example.test',
          comment:
            'Em nộp bài tập lớn số 1: đã hoàn thành API đăng ký môn học, kiểm tra trùng tiết học và viết tài liệu phân tích lỗ hổng XSS/CSRF kèm cách phòng chống.',
          score: null,
          feedback: null,
        },
        {
          email: 'student7@example.test',
          comment:
            'Em đã triển khai cơ chế Cache-Aside bằng Redis cho danh mục khóa học và vô hiệu hóa cache khi cập nhật, kèm benchmark độ trễ trước/sau cache.',
          score: null,
          feedback: null,
        },
      ],
      announcementTitle: 'Thông báo mở Bài tập lớn số 1 & Lịch kiểm tra giữa kỳ INT3306_1',
      announcementContent:
        'Các bạn sinh viên lưu ý hoàn thành bài kiểm tra giữa kỳ trên tab Quizzes và nộp Bài tập lớn số 1 đúng hạn trong tab Assignments.',
      discussionTitle: 'Trao đổi & Giải đáp thắc mắc Bài tập lớn số 2',
      discussionContent:
        'Các nhóm có vướng mắc về kiến trúc API, Docker Compose hoặc kiểm thử tự động có thể đặt câu hỏi trực tiếp tại đây.',
      discussionPosts: [
        {
          email: 'student3@example.test',
          content: 'Thầy cho em hỏi khi deploy Frontend lên Vercel và Backend lên Render khác domain thì cấu hình Cookie SameSite nên để Lax hay None ạ?',
        },
        {
          email: 'student5@example.test',
          content: 'Nhóm mình dùng Vercel Rewrite proxy /api/* sang Render nên trình duyệt coi là same-origin, giữ nguyên SameSite=Lax và HttpOnly vẫn hoạt động rất ổn định!',
        },
        {
          email: 'student8@example.test',
          content: 'Thầy ơi phần Bài tập lớn có bắt buộc phải viết Integration test với PostgreSQL thật hay chỉ cần Unit test với mock DB ạ?',
        },
      ],
      attendanceTitles: [
        'Buổi 1 - Lý thuyết Kiến trúc Web & Bảo mật Phiên',
        'Buổi 2 - Thực hành RESTful API, Zod & Caching Redis',
      ],
    },
    {
      slug: 'he-quan-tri-co-so-du-lieu-int2211',
      moduleTitle: 'Chương 1: Chuẩn hóa dữ liệu & Giao dịch ACID trong PostgreSQL',
      studentEmails: [
        'student1@example.test',
        'student2@example.test',
        'student3@example.test',
        'student4@example.test',
        'student5@example.test',
        'student6@example.test',
        'student7@example.test',
        'student8@example.test',
      ],
      quizTitle: 'Quiz 1: B-Tree Index, EXPLAIN ANALYZE & Isolation Levels',
      quizQuestions: [
        {
          prompt: 'Mức cô lập giao dịch (Isolation Level) mặc định trong PostgreSQL là gì?',
          options: [
            { content: 'Read Committed', isCorrect: true },
            { content: 'Read Uncommitted', isCorrect: false },
            { content: 'Serializable', isCorrect: false },
            { content: 'Dirty Read', isCorrect: false },
          ],
        },
        {
          prompt: 'Lệnh SQL nào dùng để khóa bi quan (Pessimistic Lock) một dòng dữ liệu trong giao dịch để chống ghi đè đồng thời?',
          options: [
            { content: 'SELECT ... FOR UPDATE', isCorrect: true },
            { content: 'SELECT ... NO LOCK', isCorrect: false },
            { content: 'UPDATE ... SKIP CHECK', isCorrect: false },
            { content: 'INSERT ... READ ONLY', isCorrect: false },
          ],
        },
        {
          prompt: 'Dạng chuẩn BCNF yêu cầu điều kiện gì với mọi phụ thuộc hàm không tầm thường X -> Y?',
          options: [
            { content: 'X phải là một siêu khóa (Superkey) của quan hệ', isCorrect: true },
            { content: 'Y phải là khóa ngoại', isCorrect: false },
            { content: 'Bảng không được có quá 3 cột', isCorrect: false },
            { content: 'Không cho phép giá trị NULL', isCorrect: false },
          ],
        },
      ],
      assignmentTitle: 'Lab 01: Tối ưu truy vấn SQL & Thiết kế chỉ mục B-Tree / Composite Index',
      assignmentDescription:
        'Cho bảng enrollments (1 triệu bản ghi) và courses. Thực hiện phân tích kế hoạch thực thi bằng EXPLAIN (ANALYZE, BUFFERS), đề xuất chỉ mục phù hợp để giảm thời gian truy vấn từ >300ms xuống <10ms và giải thích vì sao.',
      sampleSubmissions: [
        {
          email: 'student3@example.test',
          comment:
            'Em đã tạo Composite Index (course_id, status) trên bảng enrollments. EXPLAIN ANALYZE chuyển từ Seq Scan (342ms) sang Index Only Scan (1.8ms), giảm 99% buffer reads.',
          score: 95,
          feedback: 'Phân tích EXPLAIN ANALYZE rất sắc nét, có đối chiếu shared hit/read buffers đầy đủ.',
        },
        {
          email: 'student4@example.test',
          comment:
            'Em nộp báo cáo Lab 01 gồm 4 câu truy vấn join nhiều bảng, thêm Partial Index WHERE status = ACTIVE và chứng minh kích thước index giảm 40%.',
          score: 88,
          feedback: 'Ý tưởng dùng Partial Index rất thực tế! Cần chú ý thêm trade-off về tốc độ INSERT/UPDATE.',
        },
        {
          email: 'student5@example.test',
          comment:
            'Em đã hoàn thành so sánh Hash Index và B-Tree Index cho truy vấn khoảng thời gian created_at BETWEEN, kèm script benchmark bằng pgbench.',
          score: null,
          feedback: null,
        },
        {
          email: 'student6@example.test',
          comment:
            'Em gửi bài làm tối ưu truy vấn bảng điểm và khắc phục deadlock khi 20 sinh viên đăng ký cùng lúc bằng SELECT FOR UPDATE.',
          score: null,
          feedback: null,
        },
      ],
      announcementTitle: 'Hướng dẫn cài đặt PostgreSQL 17 & pgvector cho bài Lab tuần 4',
      announcementContent:
        'Sinh viên tải bộ dữ liệu mẫu và hoàn thành Quiz 1 + Lab 01 trước thứ Sáu tuần sau. Mọi câu hỏi về EXPLAIN ANALYZE đăng tại mục Discussions.',
      discussionTitle: 'Thảo luận về Deadlock & Connection Pooler trên PostgreSQL Cloud',
      discussionContent:
        'Khi chạy tải đồng thời lớn trên Supabase Session Pooler, làm thế nào để tránh lỗi MaxClientsInSessionMode và timeout transaction?',
      discussionPosts: [
        {
          email: 'student4@example.test',
          content: 'Thầy ơi tại sao khi em tăng pool size lên 20 trên Supabase Free tier thì lại bị lỗi MaxClientsInSessionMode ạ?',
        },
        {
          email: 'student3@example.test',
          content: 'Do Session Pooler trên gói free giới hạn tổng kết nối đồng thời khoảng 15 kết nối cho toàn bộ instance (API + Worker + Prisma), nên giữ DB_POOL_MAX khoảng 5-6 và tăng maxWait cho transaction sẽ hết lỗi.',
        },
        {
          email: 'student7@example.test',
          content: 'Em có nên dùng pgvector HNSW index cho bảng chunk tài liệu không hay IVFFlat tốt hơn khi dữ liệu dưới 10.000 dòng ạ?',
        },
      ],
      attendanceTitles: [
        'Buổi 1 - Mô hình quan hệ & Chuẩn hóa 3NF/BCNF',
        'Buổi 2 - Cơ chế MVCC, Locking & Tối ưu Index PostgreSQL',
      ],
    },
    {
      slug: 'tri-tue-nhan-tao-int3401',
      moduleTitle: 'Chương 1: Tìm kiếm Heuristic (A*) & Tác tử thông minh (AI Agents)',
      studentEmails: [
        'student1@example.test',
        'student2@example.test',
        'student3@example.test',
        'student5@example.test',
        'student6@example.test',
        'student8@example.test',
        'student9@example.test',
        'student10@example.test',
      ],
      quizTitle: 'Quiz 1: Giải thuật A*, Minimax Alpha-Beta & RAG Architecture',
      quizQuestions: [
        {
          prompt: 'Hàm heuristic h(n) trong thuật toán tìm kiếm A* được gọi là chấp nhận được (admissible) khi nào?',
          options: [
            { content: 'h(n) không bao giờ đánh giá cao hơn chi phí thực tế nhỏ nhất từ n tới đích', isCorrect: true },
            { content: 'h(n) luôn lớn hơn chi phí thực tế gấp đôi', isCorrect: false },
            { content: 'h(n) luôn bằng hằng số âm', isCorrect: false },
            { content: 'h(n) chỉ áp dụng cho đồ thị không trọng số', isCorrect: false },
          ],
        },
        {
          prompt: 'Cắt tỉa Alpha-Beta trong thuật toán Minimax mang lại lợi ích chính nào?',
          options: [
            { content: 'Loại bỏ các nhánh không ảnh hưởng đến quyết định cuối cùng mà vẫn giữ kết quả tối ưu', isCorrect: true },
            { content: 'Thay đổi giá trị tối ưu của trò chơi', isCorrect: false },
            { content: 'Chỉ chạy được cho trò chơi 1 người', isCorrect: false },
            { content: 'Không cần hàm đánh giá trạng thái', isCorrect: false },
          ],
        },
        {
          prompt: 'Trong hệ thống RAG (Retrieval-Augmented Generation), bước Abstention Gate giúp giải quyết vấn đề gì?',
          options: [
            { content: 'Từ chối bịa đặt (hallucination) khi độ tương đồng ngữ nghĩa thấp hơn ngưỡng an toàn', isCorrect: true },
            { content: 'Tăng kích thước context window lên vô hạn', isCorrect: false },
            { content: 'Xóa bỏ hoàn toàn cơ sở dữ liệu vector', isCorrect: false },
            { content: 'Huấn luyện lại toàn bộ trọng số LLM', isCorrect: false },
          ],
        },
      ],
      assignmentTitle: 'Bài tập Thực hành 1: Cài đặt Thuật toán A* giải bài toán 8-Puzzle & So sánh Heuristic',
      assignmentDescription:
        'Cài đặt giải thuật A* với 2 hàm heuristic: (1) Số ô sai vị trí (Misplaced Tiles) và (2) Khoảng cách Manhattan. Chạy thực nghiệm trên 50 trạng thái khởi tạo ngẫu nhiên, so sánh số nút mở rộng và thời gian chạy.',
      sampleSubmissions: [
        {
          email: 'student3@example.test',
          comment:
            'Em đã cài đặt A* bằng Python + TypeScript, chạy 50 test case cho thấy Manhattan heuristic giảm trung bình 78% số nút mở rộng so với Misplaced Tiles và đều đảm bảo tối ưu.',
          score: 94,
          feedback: 'Thực nghiệm khoa học, bảng biểu so sánh trực quan và chứng minh được tính nhất quán (consistency) của Manhattan.',
        },
        {
          email: 'student5@example.test',
          comment:
            'Em hoàn thiện cài đặt A* và thử nghiệm thêm Linear Conflict heuristic, thời gian giải bài toán 15-puzzle giảm mạnh.',
          score: 90,
          feedback: 'Phần mở rộng Linear Conflict rất đáng khen!',
        },
        {
          email: 'student8@example.test',
          comment:
            'Em nộp bài thực hành A* 8-puzzle kèm kiểm tra điều kiện trạng thái có nghiệm (số nghịch thế chẵn) trước khi tìm kiếm.',
          score: null,
          feedback: null,
        },
        {
          email: 'student9@example.test',
          comment:
            'Em đã hoàn thành cài đặt so sánh BFS, Greedy Best-First Search và A* trên tập 50 bản đồ lưới có vật cản.',
          score: null,
          feedback: null,
        },
      ],
      announcementTitle: 'Kế hoạch thực hành Trí tuệ nhân tạo & Bài tập lớn AI Agent (CN8)',
      announcementContent:
        'Sinh viên làm Quiz 1 để kiểm tra kiến thức chương 1 và nộp bài thực hành A* trong mục Assignments. Giảng viên sẽ mở thêm chủ đề về LangGraph và RAG vào tuần tới.',
      discussionTitle: 'Hỏi đáp về thiết kế Multi-Agent Router & Đánh giá hệ thống RAG',
      discussionContent:
        'Các bạn cùng thảo luận về cách phân tuyến giữa RAG Tutor và Tool-calling Agent, cũng như cách chọn ngưỡng similarity tối ưu.',
      discussionPosts: [
        {
          email: 'student6@example.test',
          content: 'Thầy ơi giữa việc dùng 1 prompt lớn cho mọi nhiệm vụ với việc dùng StateGraph phân tách 3 nhánh Agent thì ưu điểm lớn nhất của Multi-Agent là gì ạ?',
        },
        {
          email: 'student9@example.test',
          content: 'Em thấy tách nhánh giúp kiểm soát tool permission chặt hơn (ví dụ nhánh học thuật không bị gọi nhầm tool đăng ký môn) và tiết kiệm token system prompt ạ!',
        },
        {
          email: 'student10@example.test',
          content: 'Cho em hỏi khi embedding tìm không đủ chunk liên quan thì nên đặt ngưỡng cosine similarity bao nhiêu để tránh từ chối nhầm câu hỏi đúng môn học ạ?',
        },
      ],
      attendanceTitles: [
        'Buổi 1 - Tác tử thông minh & Tìm kiếm không có thông tin',
        'Buổi 2 - Tìm kiếm Heuristic A*, Trò chơi đối kháng & Suy diễn',
      ],
    },
    {
      slug: 'an-toan-va-bao-mat-thong-tin-int3307',
      moduleTitle: 'Chương 1: Mật mã học ứng dụng, Kiểm soát truy cập RBAC & Phòng thủ Web',
      studentEmails: [
        'student1@example.test',
        'student2@example.test',
        'student4@example.test',
        'student5@example.test',
        'student7@example.test',
        'student8@example.test',
        'student9@example.test',
        'student10@example.test',
      ],
      quizTitle: 'Quiz 1: OWASP Top 10, Scrypt Hashing & Prompt Injection Defense',
      quizQuestions: [
        {
          prompt: 'Vì sao nên sử dụng thuật toán băm mật khẩu như scrypt/Argon2 kèm salt ngẫu nhiên thay vì SHA-256 thuần?',
          options: [
            { content: 'Chống tấn công Rainbow Table và làm chậm vét cạn (brute-force) trên GPU nhờ yêu cầu bộ nhớ cao', isCorrect: true },
            { content: 'Vì scrypt có thể giải mã ngược lại mật khẩu gốc cho Admin xem', isCorrect: false },
            { content: 'Vì SHA-256 không chạy được trên Node.js', isCorrect: false },
            { content: 'Vì scrypt luôn tạo chuỗi hash ngắn hơn 8 ký tự', isCorrect: false },
          ],
        },
        {
          prompt: 'Lỗ hổng IDOR (Insecure Direct Object Reference) xảy ra khi nào?',
          options: [
            { content: 'API cho phép người dùng thay đổi ID tài nguyên trên URL mà không kiểm tra quyền sở hữu (ownerId)', isCorrect: true },
            { content: 'Trang web sử dụng HTTPS với chứng chỉ TLS 1.3', isCorrect: false },
            { content: 'Mật khẩu dài hơn 12 ký tự', isCorrect: false },
            { content: 'Sử dụng Prepared Statement trong SQL', isCorrect: false },
          ],
        },
        {
          prompt: 'Biện pháp nào hiệu quả để giảm thiểu tấn công Indirect Prompt Injection trong hệ thống AI đọc tài liệu PDF?',
          options: [
            { content: 'Cô lập dữ liệu không tin cậy trong thẻ XML dữ liệu, lọc pattern injection và xác nhận thủ công (HITL) trước hành động ghi', isCorrect: true },
            { content: 'Tắt hoàn toàn xác thực người dùng', isCorrect: false },
            { content: 'Cho phép AI tự chạy lệnh shell không cần duyệt', isCorrect: false },
            { content: 'Lưu API Key trong mã nguồn Frontend', isCorrect: false },
          ],
        },
      ],
      assignmentTitle: 'Bài tập 1: Kiểm thử xâm nhập & Vá lỗ hổng RBAC / IDOR trên ứng dụng Web',
      assignmentDescription:
        'Thực hiện đánh giá bảo mật theo danh mục OWASP ASVS cho mô-đun quản lý lớp học phần: kiểm chứng các kịch bản leo thang đặc quyền (Student gọi API Admin, Instructor xem/sửa lớp của giảng viên khác), viết báo cáo lỗ hổng và đề xuất bản vá kèm test tự động.',
      sampleSubmissions: [
        {
          email: 'student4@example.test',
          comment:
            'Em đã kiểm thử 6 kịch bản leo thang đặc quyền (Horizontal & Vertical Privilege Escalation), phát hiện và đề xuất kiểm tra ownerId ở cả catalog và detail cho vai trò INSTRUCTOR.',
          score: 96,
          feedback: 'Báo cáo rất bài bản theo chuẩn OWASP ASVS, phân tích rõ tác động và mã vá chuẩn xác.',
        },
        {
          email: 'student7@example.test',
          comment:
            'Em hoàn thành kiểm thử tải lên file giả mạo MIME-type (đổi đuôi .exe thành .pdf) và kiểm tra lớp xác thực magic bytes + quét ClamAV.',
          score: 89,
          feedback: 'Minh họa tấn công polyglot/MIME spoofing thuyết phục.',
        },
        {
          email: 'student8@example.test',
          comment:
            'Em nộp báo cáo kiểm thử Prompt Injection trên chatbot học thuật gồm 10 payload tấn công trực tiếp và gián tiếp, kèm kết quả chặn của guardrail.',
          score: null,
          feedback: null,
        },
        {
          email: 'student10@example.test',
          comment:
            'Em đã viết bộ kịch bản kiểm thử rate-limiting đăng nhập bằng Redis và xác nhận trả về HTTP 429 sau 5 lần sai mật khẩu liên tiếp.',
          score: null,
          feedback: null,
        },
      ],
      announcementTitle: 'Thông báo mở đề kiểm tra OWASP Top 10 & Bài tập kiểm thử bảo mật (INT3307_2)',
      announcementContent:
        'Cô đã mở bài Quiz 1 và Bài tập 1 kiểm thử bảo mật RBAC/IDOR. Các em đọc kỹ yêu cầu về báo cáo bằng chứng (PoC) trước khi nộp bài.',
      discussionTitle: 'Thảo luận về phòng chống tấn công CSRF, XSS và Prompt Injection',
      discussionContent:
        'Các em đặt câu hỏi liên quan đến cơ chế xác thực phiên, phân quyền RBAC hoặc bảo mật cho ứng dụng tích hợp LLM tại đây.',
      discussionPosts: [
        {
          email: 'student4@example.test',
          content: 'Cô cho em hỏi nếu hệ thống đã dùng HttpOnly Cookie rồi thì có còn nguy cơ bị tấn công CSRF không ạ?',
        },
        {
          email: 'student7@example.test',
          content: 'Vẫn có nguy cơ nếu trình duyệt tự động gửi kèm Cookie trên cross-site request, nên phải kết hợp thêm SameSite=Lax và CSRF Token ở header X-CSRF-Token!',
        },
        {
          email: 'student9@example.test',
          content: 'Cô ơi trong bài tập kiểm thử IDOR, em có cần mô phỏng kịch bản Giảng viên A cố truy cập lớp của Giảng viên B bằng courseId lấy từ API không ạ?',
        },
      ],
      attendanceTitles: [
        'Buổi 1 - Nguyên lý CIA Triad & Mật mã đối xứng/bất đối xứng',
        'Buổi 2 - Bảo mật ứng dụng Web (OWASP Top 10) & RBAC',
      ],
    },
    {
      slug: 'hoc-may-machine-learning-int3405',
      moduleTitle: 'Chương 1: Hồi quy, Phân loại (SVM / Decision Tree) & Đánh giá mô hình',
      studentEmails: [
        'student2@example.test',
        'student3@example.test',
        'student4@example.test',
        'student6@example.test',
        'student7@example.test',
        'student9@example.test',
        'student10@example.test',
      ],
      quizTitle: 'Quiz 1: Bias-Variance Tradeoff, Regularization & Cross-Validation',
      quizQuestions: [
        {
          prompt: 'Hiện tượng Overfitting xảy ra khi mô hình có đặc điểm nào sau đây?',
          options: [
            { content: 'Lỗi trên tập huấn luyện rất thấp nhưng lỗi trên tập kiểm thử (validation/test) cao', isCorrect: true },
            { content: 'Lỗi trên cả tập huấn luyện và tập kiểm thử đều cao', isCorrect: false },
            { content: 'Độ chính xác trên tập test đạt 100%', isCorrect: false },
            { content: 'Số lượng tham số của mô hình bằng 0', isCorrect: false },
          ],
        },
        {
          prompt: 'Kỹ thuật Regularization L1 (Lasso) có đặc điểm nổi bật nào so với L2 (Ridge)?',
          options: [
            { content: 'Có xu hướng đưa nhiều trọng số về đúng 0, giúp chọn lọc đặc trưng (Feature Selection)', isCorrect: true },
            { content: 'Luôn tăng độ phức tạp của mô hình', isCorrect: false },
            { content: 'Không cần chuẩn hóa dữ liệu đầu vào', isCorrect: false },
            { content: 'Chỉ áp dụng cho bài toán phân cụm K-Means', isCorrect: false },
          ],
        },
        {
          prompt: 'Trong bài toán phân loại dữ liệu mất cân bằng (ví dụ 99% lớp âm, 1% lớp dương), thước đo nào phù hợp hơn Accuracy?',
          options: [
            { content: 'Precision, Recall, F1-Score và PR-AUC', isCorrect: true },
            { content: 'Chỉ dùng Accuracy là đủ', isCorrect: false },
            { content: 'Mean Squared Error (MSE)', isCorrect: false },
            { content: 'Số dòng của tập dữ liệu', isCorrect: false },
          ],
        },
      ],
      assignmentTitle: 'Bài tập 1: Huấn luyện & Đánh giá mô hình dự đoán kết quả học tập sinh viên',
      assignmentDescription:
        'Sử dụng tập dữ liệu học vụ mẫu, thực hiện tiền xử lý dữ liệu, chia tập Train/Validation/Test bằng Stratified K-Fold, so sánh hiệu năng giữa Logistic Regression, Random Forest và XGBoost theo chỉ số F1-Score và ROC-AUC.',
      sampleSubmissions: [
        {
          email: 'student3@example.test',
          comment:
            'Em đã xây dựng pipeline tiền xử lý + Stratified 5-Fold CV. Kết quả F1-Score: Logistic Regression 0.81, Random Forest 0.88, XGBoost 0.91. Đã vẽ Confusion Matrix và SHAP feature importance.',
          score: 94,
          feedback: 'Pipeline chuẩn mực, tránh được data leakage khi chuẩn hóa trong từng fold. Phần giải thích SHAP rất tốt.',
        },
        {
          email: 'student6@example.test',
          comment:
            'Em nộp bài tập so sánh 3 mô hình phân loại và thử nghiệm SMOTE để xử lý mất cân bằng lớp, giúp Recall nhóm sinh viên cần cảnh báo tăng từ 0.62 lên 0.84.',
          score: 88,
          feedback: 'Xử lý mất cân bằng lớp hợp lý. Lưu ý chỉ áp dụng SMOTE trên tập Train trong từng fold CV.',
        },
        {
          email: 'student9@example.test',
          comment:
            'Em hoàn thành tinh chỉnh siêu tham số bằng GridSearchCV cho SVM (kernel RBF) và Random Forest, gửi kèm notebook và bảng tổng hợp kết quả.',
          score: null,
          feedback: null,
        },
        {
          email: 'student10@example.test',
          comment:
            'Em nộp báo cáo thực nghiệm Logistic Regression với L1/L2 regularization và phân tích đường cong học tập (Learning Curve) để chẩn đoán Bias/Variance.',
          score: null,
          feedback: null,
        },
      ],
      announcementTitle: 'Chào mừng đến lớp Học máy (INT3405_1) - Tài liệu & Bài tập tuần 1-4',
      announcementContent:
        'Cô đã cập nhật Quiz 1 về Bias-Variance và Bài tập 1 so sánh mô hình phân loại. Sinh viên vào mục Quizzes và Assignments để thực hiện.',
      discussionTitle: 'Thảo luận về Data Leakage, Cross-Validation và chọn Metric đánh giá',
      discussionContent:
        'Các bạn trao đổi các lỗi thường gặp khi tiền xử lý dữ liệu trước lúc chia tập Train/Test và cách chọn mô hình phù hợp.',
      discussionPosts: [
        {
          email: 'student6@example.test',
          content: 'Cô ơi nếu em fit StandardScaler trên toàn bộ dataset trước khi chạy train_test_split thì có bị coi là Data Leakage không ạ?',
        },
        {
          email: 'student3@example.test',
          content: 'Có đó bạn ơi, vì mean và std của tập Test đã rò rỉ vào quá trình biến đổi tập Train. Nên bọc StandardScaler trong sklearn Pipeline để fit riêng trên từng fold Train nhé!',
        },
        {
          email: 'student10@example.test',
          content: 'Cô cho em hỏi khi vẽ đường Learning Curve mà khoảng cách giữa train score và validation score rất lớn thì nên tăng thêm dữ liệu hay giảm regularization ạ?',
        },
      ],
      attendanceTitles: [
        'Buổi 1 - Tổng quan Học có giám sát & Hồi quy tuyến tính',
        'Buổi 2 - Phân loại, Cây quyết định, SVM & Đánh giá mô hình',
      ],
    },
  ];

  const attendanceStatuses: Array<'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'> = [
    'PRESENT',
    'PRESENT',
    'PRESENT',
    'PRESENT',
    'LATE',
    'PRESENT',
    'PRESENT',
    'EXCUSED',
    'PRESENT',
    'ABSENT',
  ];

  for (const bp of classBlueprints) {
    const course = await prisma.course.findUnique({ where: { slug: bp.slug } });
    if (!course) continue;

    // 1. Đảm bảo Module 1 tồn tại
    const mod1 = await prisma.courseModule.upsert({
      where: { courseId_position: { courseId: course.id, position: 1 } },
      create: { courseId: course.id, title: bp.moduleTitle, position: 1 },
      update: {},
    });

    // 2. Ghi danh đầy đủ sinh viên vào lớp học phần
    const enrolledUsers: Array<{ id: string; email: string }> = [];
    for (const email of bp.studentEmails) {
      const stu = studentByEmail.get(email);
      if (!stu) continue;
      await prisma.enrollment.upsert({
        where: { userId_courseId: { userId: stu.id, courseId: course.id } },
        create: {
          userId: stu.id,
          courseId: course.id,
          status: 'ACTIVE',
          structureVersion: course.structureVersion,
          requiredLessonIds: [],
        },
        update: { status: 'ACTIVE' },
      });
      enrolledUsers.push({ id: stu.id, email: stu.email });
    }

    // 3. Đảm bảo có bài Quiz + cấu hình câu hỏi + lượt làm mẫu (giữ student1 & student2 còn đủ lượt thi)
    let quizLesson = await prisma.lesson.findFirst({
      where: { module: { courseId: course.id }, type: 'QUIZ' },
    });
    if (!quizLesson) {
      const maxPos = await prisma.lesson.aggregate({
        where: { moduleId: mod1.id },
        _max: { position: true },
      });
      quizLesson = await prisma.lesson.create({
        data: {
          moduleId: mod1.id,
          title: bp.quizTitle,
          type: 'QUIZ',
          position: (maxPos._max.position ?? 0) + 1,
          required: false,
        },
      });
    }

    let quiz = await prisma.quiz.findUnique({
      where: { lessonId: quizLesson.id },
      include: { questions: { include: { options: true }, orderBy: { position: 'asc' } } },
    });
    if (!quiz) {
      const createdQuiz = await prisma.quiz.create({
        data: {
          lessonId: quizLesson.id,
          durationMinutes: 15,
          maxAttempts: 3,
          passScore: 70,
          shuffleQuestions: true,
          shuffleOptions: true,
          requireFullscreen: true,
          maxViolations: 3,
        },
      });
      for (let qi = 0; qi < bp.quizQuestions.length; qi++) {
        const qDef = bp.quizQuestions[qi]!;
        const qRec = await prisma.quizQuestion.create({
          data: {
            quizId: createdQuiz.id,
            prompt: qDef.prompt,
            position: qi + 1,
            points: 10,
          },
        });
        for (let oi = 0; oi < qDef.options.length; oi++) {
          const opt = qDef.options[oi]!;
          await prisma.quizOption.create({
            data: {
              questionId: qRec.id,
              content: opt.content,
              isCorrect: opt.isCorrect,
              position: oi + 1,
            },
          });
        }
      }
      quiz = await prisma.quiz.findUnique({
        where: { lessonId: quizLesson.id },
        include: { questions: { include: { options: true }, orderBy: { position: 'asc' } } },
      });
    }

    if (quiz && quiz.questions.length > 0) {
      const mockAttemptEmails = enrolledUsers
        .map((u) => u.email)
        .filter((e) => e !== 'student1@example.test' && e !== 'student2@example.test')
        .slice(0, 5);
      const mockScores = [100, 100, 67, 100, 67];
      for (let i = 0; i < mockAttemptEmails.length; i++) {
        const email = mockAttemptEmails[i]!;
        const stu = studentByEmail.get(email);
        if (!stu) continue;
        const existingAttempt = await prisma.quizAttempt.findUnique({
          where: { quizId_userId_attemptNo: { quizId: quiz.id, userId: stu.id, attemptNo: 1 } },
        });
        if (!existingAttempt) {
          const score = mockScores[i % mockScores.length] ?? 100;
          const startedAt = new Date(Date.now() - (i + 2) * 3600 * 1000);
          const submittedAt = new Date(startedAt.getTime() + 9 * 60 * 1000);
          const attempt = await prisma.quizAttempt.create({
            data: {
              quizId: quiz.id,
              userId: stu.id,
              attemptNo: 1,
              status: 'SUBMITTED',
              score,
              passed: score >= quiz.passScore,
              violationCount: i === 2 ? 1 : 0,
              startedAt,
              deadlineAt: new Date(startedAt.getTime() + 15 * 60 * 1000),
              submittedAt,
            },
          });
          for (let qi = 0; qi < quiz.questions.length; qi++) {
            const q = quiz.questions[qi]!;
            const pickCorrect = score === 100 || qi < quiz.questions.length - 1;
            const chosen =
              q.options.find((o) => o.isCorrect === pickCorrect) ?? q.options[0];
            if (chosen) {
              await prisma.quizAttemptAnswer.create({
                data: {
                  attemptId: attempt.id,
                  questionId: q.id,
                  optionId: chosen.id,
                },
              });
            }
          }
        }
      }
    }

    // 4. Đảm bảo có bài tập Assignment + cấu hình đề + bài nộp (có bài đã chấm & chưa chấm)
    let assignmentLesson = await prisma.lesson.findFirst({
      where: { module: { courseId: course.id }, type: 'ASSIGNMENT' },
    });
    if (!assignmentLesson) {
      const maxPos = await prisma.lesson.aggregate({
        where: { moduleId: mod1.id },
        _max: { position: true },
      });
      assignmentLesson = await prisma.lesson.create({
        data: {
          moduleId: mod1.id,
          title: bp.assignmentTitle,
          type: 'ASSIGNMENT',
          position: (maxPos._max.position ?? 0) + 1,
          required: false,
        },
      });
    }

    const assignment = await prisma.assignment.upsert({
      where: { lessonId: assignmentLesson.id },
      create: {
        lessonId: assignmentLesson.id,
        description: bp.assignmentDescription,
        dueDate: dueDateTwoWeeks,
        maxScore: 100,
        passScore: 50,
      },
      update: {},
    });

    for (const sub of bp.sampleSubmissions) {
      const stu = studentByEmail.get(sub.email);
      if (!stu) continue;
      const exists = await prisma.assignmentSubmission.findUnique({
        where: {
          assignmentId_userId_revision: {
            assignmentId: assignment.id,
            userId: stu.id,
            revision: 1,
          },
        },
      });
      if (!exists) {
        await prisma.assignmentSubmission.create({
          data: {
            assignmentId: assignment.id,
            userId: stu.id,
            revision: 1,
            comment: sub.comment,
            score: sub.score,
            feedback: sub.feedback,
            gradedAt: sub.score !== null ? new Date() : null,
            graderId: sub.score !== null ? course.ownerId : null,
          },
        });
      }
    }

    // 5. Thông báo lớp học phần
    const annCount = await prisma.courseAnnouncement.count({ where: { courseId: course.id } });
    if (annCount === 0) {
      await prisma.courseAnnouncement.create({
        data: {
          courseId: course.id,
          authorId: course.ownerId,
          title: bp.announcementTitle,
          content: bp.announcementContent,
        },
      });
    }

    // 6. Chủ đề thảo luận + các bình luận sinh viên (phục vụ AI tóm tắt thảo luận)
    let discussion = await prisma.courseDiscussion.findFirst({
      where: { courseId: course.id },
      orderBy: { createdAt: 'asc' },
    });
    if (!discussion) {
      discussion = await prisma.courseDiscussion.create({
        data: {
          courseId: course.id,
          authorId: course.ownerId,
          title: bp.discussionTitle,
          content: bp.discussionContent,
          pinned: true,
        },
      });
    }
    const postCount = await prisma.courseDiscussionPost.count({
      where: { discussionId: discussion.id },
    });
    if (postCount === 0) {
      for (const post of bp.discussionPosts) {
        const stu = studentByEmail.get(post.email);
        if (!stu) continue;
        await prisma.courseDiscussionPost.create({
          data: {
            discussionId: discussion.id,
            authorId: stu.id,
            content: post.content,
          },
        });
      }
    }

    // 7. 2 buổi điểm danh đầy đủ cho toàn bộ sinh viên trong lớp
    const existingSessions = await prisma.attendanceSession.findMany({
      where: { courseId: course.id },
      orderBy: { sessionDate: 'asc' },
    });
    const sessionsToPopulate = [...existingSessions];
    for (let si = existingSessions.length; si < 2; si++) {
      const createdSession = await prisma.attendanceSession.create({
        data: {
          courseId: course.id,
          createdById: course.ownerId,
          title: bp.attendanceTitles[si] ?? `Buổi ${si + 1}`,
          sessionDate: new Date(Date.now() - (7 - si * 3) * 24 * 60 * 60 * 1000),
        },
      });
      sessionsToPopulate.push(createdSession);
    }

    for (let si = 0; si < sessionsToPopulate.length; si++) {
      const attSession = sessionsToPopulate[si]!;
      for (let ui = 0; ui < enrolledUsers.length; ui++) {
        const stu = enrolledUsers[ui]!;
        const status = attendanceStatuses[(ui + si * 3) % attendanceStatuses.length] ?? 'PRESENT';
        await prisma.attendanceRecord.upsert({
          where: { sessionId_studentId: { sessionId: attSession.id, studentId: stu.id } },
          create: {
            sessionId: attSession.id,
            studentId: stu.id,
            status,
            note:
              status === 'PRESENT'
                ? 'Tham gia đầy đủ'
                : status === 'LATE'
                  ? 'Vào lớp muộn 10 phút'
                  : status === 'EXCUSED'
                    ? 'Có đơn xin phép'
                    : 'Vắng không phép',
          },
          update: {},
        });
      }
    }
  }
  console.log(
    `Đã seed đầy đủ dữ liệu mock (sinh viên, Quiz/Attempt, Assignment/Submission, Điểm danh, Thảo luận) cho ${classBlueprints.length} lớp học phần.`,
  );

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
