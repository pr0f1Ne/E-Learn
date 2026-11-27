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
