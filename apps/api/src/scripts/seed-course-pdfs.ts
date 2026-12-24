import {
  CreateBucketCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { createPrismaClient } from '@learnflow/db';
import { loadRootEnvironment, requireEnvironment } from '../config/environment.js';

interface OpenPdfSource {
  lessonTitle: string;
  urls: string[];
  topics: string[];
}

function getSourcesForCourse(courseCode: string, courseTitle: string): [OpenPdfSource, OpenPdfSource] {
  const code = courseCode.toUpperCase();

  if (code.startsWith('INT3306')) {
    return [
      {
        lessonTitle: 'Giáo trình Giao thức HTTP, RESTful API & Quản lý Phiên Cookie (RFC 6265).pdf',
        urls: [
          'https://www.rfc-editor.org/rfc/pdfrfc/rfc6265.txt.pdf',
          'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
        ],
        topics: [
          'HTTP State Management Mechanism (HttpOnly, Secure, SameSite Cookies)',
          'RESTful Resource Modeling, Idempotency & Status Codes (200, 201, 401, 403, 409, 422)',
          'Double-Submit CSRF Token Verification & Session Hashing in PostgreSQL',
        ],
      },
      {
        lessonTitle: 'Tài liệu Bảo mật Web & Xác thực Phiên hiện đại (IETF HTTP Auth RFC 7235).pdf',
        urls: [
          'https://www.rfc-editor.org/rfc/pdfrfc/rfc7235.txt.pdf',
          'https://cs229.stanford.edu/section/cs229-prob.pdf',
        ],
        topics: [
          'Authentication Challenges, Credential Protection & Access Control Policies',
          'Cross-Site Scripting (XSS) Defense & Content Security Policy (CSP)',
          'Role-Based & Ownership-Based Authorization (ADMIN > INSTRUCTOR > STUDENT)',
        ],
      },
    ];
  }

  if (code.startsWith('INT3307')) {
    return [
      {
        lessonTitle: 'Giáo trình Giao thức Truyền vận TCP/IP (IETF RFC 793 - Open University Spec).pdf',
        urls: ['https://www.rfc-editor.org/rfc/pdfrfc/rfc793.txt.pdf'],
        topics: [
          'OSI & TCP/IP 5-Layer Reference Architecture',
          'Three-Way Handshake, Flow Control, Congestion Control (AIMD, Slow Start)',
          'Reliable Byte-Stream Transport & Segment Header Structure',
        ],
      },
      {
        lessonTitle: 'Bài giảng Hệ thống Phân giải Tên miền DNS (IETF RFC 1034).pdf',
        urls: ['https://www.rfc-editor.org/rfc/pdfrfc/rfc1034.txt.pdf'],
        topics: [
          'Hierarchical Namespace, Authoritative Name Servers & Recursive Resolvers',
          'Resource Records (A, AAAA, CNAME, MX, NS, TXT) & Caching TTL',
          'UDP/TCP Transport in Application Layer Protocols',
        ],
      },
    ];
  }

  if (code.startsWith('INT3405') || code.startsWith('INT3401')) {
    return [
      {
        lessonTitle: 'Stanford CS229 OpenCourseWare - Đại số Tuyến tính cho AI & Học máy.pdf',
        urls: [
          'https://cs229.stanford.edu/section/cs229-linalg.pdf',
          'https://arxiv.org/pdf/1706.03762.pdf',
        ],
        topics: [
          'Matrix Calculus, Gradients, Hessians & Spectral Decomposition',
          'State-Space Search (BFS, DFS, A* Admissible Heuristics) & Optimization',
          'Principal Component Analysis (PCA) & Least-Squares Formulation',
        ],
      },
      {
        lessonTitle: 'Stanford CS229 OpenCourseWare - Lý thuyết Xác suất & Thống kê Học máy.pdf',
        urls: [
          'https://cs229.stanford.edu/section/cs229-prob.pdf',
          'https://www.rfc-editor.org/rfc/pdfrfc/rfc4180.txt.pdf',
        ],
        topics: [
          'Random Variables, Conditional Distributions, Bayes Theorem & MLE',
          'Supervised vs. Unsupervised Learning, Cross-Entropy Loss & Regularization',
          'Bias-Variance Tradeoff & Generalization Bounds',
        ],
      },
    ];
  }

  if (code.startsWith('MAT1041') || code.startsWith('MAT1093')) {
    return [
      {
        lessonTitle: `Bài giảng Đại học Mở (Stanford Open Notes) - ${courseCode} Phần 1.pdf`,
        urls: ['https://cs229.stanford.edu/section/cs229-linalg.pdf'],
        topics: [
          'Vector Spaces, Linear Independence, Rank & Eigenvalue Problems',
          'Limits, Continuity, Multivariable Differentiation & Taylor Series',
          'Mathematical Foundations for Computer Science (CN8 Curriculum)',
        ],
      },
      {
        lessonTitle: `Tài liệu Bài tập & Xác suất Toán Tin - ${courseCode} Phần 2.pdf`,
        urls: ['https://cs229.stanford.edu/section/cs229-prob.pdf'],
        topics: [
          'Combinatorics, Discrete Structures & Recurrence Relations',
          'Worked University Problem Sets & Proof Techniques',
          'Applications to Algorithm Complexity Analysis',
        ],
      },
    ];
  }

  if (code.startsWith('INT2211')) {
    return [
      {
        lessonTitle: 'Giáo trình Hệ quản trị CSDL Quan hệ, Chuẩn hóa BCNF & Giao dịch ACID.pdf',
        urls: [
          'https://arxiv.org/pdf/1905.06420.pdf',
          'https://www.rfc-editor.org/rfc/pdfrfc/rfc4180.txt.pdf',
        ],
        topics: [
          'Relational Algebra, SQL Query Optimization & B+Tree Indexing',
          'Functional Dependencies, 3NF & Boyce-Codd Normal Form (BCNF)',
          'ACID Transactions, MVCC, Write-Ahead Logging (WAL) & Pessimistic Locking',
        ],
      },
      {
        lessonTitle: 'Đặc tả Định dạng Dữ liệu Bảng & Trao đổi Bản ghi (RFC 4180).pdf',
        urls: ['https://www.rfc-editor.org/rfc/pdfrfc/rfc4180.txt.pdf'],
        topics: [
          'Bulk Data Import/Export Pipelines & Schema Validation',
          'Concurrency Isolation Levels (Read Committed, Repeatable Read, Serializable)',
          'Deadlock Detection & Recovery in PostgreSQL',
        ],
      },
    ];
  }

  return [
    {
      lessonTitle: `Giáo trình & Bài giảng Học phần Mở (OpenCourseWare) - ${courseCode}.pdf`,
      urls: [
        'https://cs229.stanford.edu/section/cs229-linalg.pdf',
        'https://www.rfc-editor.org/rfc/pdfrfc/rfc2119.txt.pdf',
      ],
      topics: [
        `Core Academic Syllabus & Lecture Notes for ${courseTitle} (${courseCode})`,
        'Fundamental Data Models, Abstractions, Memory Management & Complexity',
        'Software Verification, Clean Architecture & Engineering Standards',
      ],
    },
    {
      lessonTitle: `Tài liệu Tham khảo Kỹ thuật & Chuẩn Đặc tả Phần mềm - ${courseCode}.pdf`,
      urls: ['https://www.rfc-editor.org/rfc/pdfrfc/rfc2119.txt.pdf'],
      topics: [
        'Formal Requirement Keywords (MUST, SHOULD, MAY) in Technical Specifications',
        'Structured Lab Exercises, Problem-Solving Walkthroughs & Rubrics',
        'Self-Study Reading Guide for CN8 Computer Science Students',
      ],
    },
  ];
}

function sanitizeAsciiPdfText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/([()\\])/g, '\\$1');
}

/**
 * Sinh tài liệu PDF chuẩn %PDF-1.4 nhiều mục với bảng xref chính xác từng byte
 * dùng làm nguồn dự phòng học thuật khi mạng ngoại tuyến hoặc máy chủ trường ngoài chặn tải.
 */
export function buildAcademicLecturePdf(params: {
  courseCode: string;
  courseTitle: string;
  lessonTitle: string;
  topics: string[];
}): Buffer {
  const lines: string[] = [
    'UNIVERSITY OPEN COURSEWARE - LECTURE NOTES & SYLLABUS',
    `Course Code: ${sanitizeAsciiPdfText(params.courseCode)}`,
    `Course Title: ${sanitizeAsciiPdfText(params.courseTitle)}`,
    `Document: ${sanitizeAsciiPdfText(params.lessonTitle)}`,
    '------------------------------------------------------------------------',
    '1. COURSE OVERVIEW & LEARNING OBJECTIVES',
    'This lecture document provides foundational theory, formal definitions,',
    'architectural diagrams in text form, and self-assessment exercises',
    'compiled for undergraduate Computer Science & Information Technology.',
    '',
    '2. KEY LECTURE TOPICS COVERED IN THIS MODULE',
    ...params.topics.map((t, idx) => `   2.${idx + 1}. ${sanitizeAsciiPdfText(t)}`),
    '',
    '3. TECHNICAL SUMMARY & FORMAL PRINCIPLES',
    '   - Correctness: Every algorithm and protocol state transition must',
    '     preserve system invariants under concurrent execution.',
    '   - Complexity: Analyze both worst-case time O(f(n)) and memory bounds.',
    '   - Reproducibility: Test edge cases deterministically with automated suites.',
    '',
    '4. SEMINAR & LAB PREPARATION QUESTIONS',
    '   Q1. Derive the primary invariants of the models introduced in Section 2.',
    '   Q2. Compare trade-offs between latency, throughput, and memory footprint.',
    '   Q3. Implement a clean reference solution and verify boundary inputs.',
    '------------------------------------------------------------------------',
    'LearnFlow University Digital Library - Verified READY PDF Asset',
  ];

  const streamOps: string[] = ['BT', '/F1 11 Tf', '50 760 Td', '16 TL'];
  for (const line of lines) {
    streamOps.push(`(${line}) Tj T*`);
  }
  streamOps.push('ET');
  const contentStream = streamOps.join('\n');
  const streamByteLen = Buffer.byteLength(contentStream, 'ascii');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${streamByteLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'ascii');
}

const urlCache = new Map<string, Buffer>();

async function downloadOrGeneratePdf(
  source: OpenPdfSource,
  courseCode: string,
  courseTitle: string,
): Promise<{ buffer: Buffer; origin: string }> {
  for (const url of source.urls) {
    const cached = urlCache.get(url);
    if (cached) {
      return { buffer: cached, origin: `cached:${url}` };
    }
    try {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(7000),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; LearnFlowUniversityLMS/1.0)',
          Accept: 'application/pdf,*/*',
        },
      });
      if (!response.ok) continue;
      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (
        buffer.length >= 512 &&
        buffer.length <= 15 * 1024 * 1024 &&
        buffer.subarray(0, 5).toString('ascii') === '%PDF-'
      ) {
        urlCache.set(url, buffer);
        return { buffer, origin: url };
      }
    } catch {
      // Chuyển sang URL học thuật tiếp theo hoặc trình sinh PDF dự phòng
    }
  }

  const fallback = buildAcademicLecturePdf({
    courseCode,
    courseTitle,
    lessonTitle: source.lessonTitle,
    topics: source.topics,
  });
  return { buffer: fallback, origin: 'generated-university-lecture-pdf' };
}

async function s3ObjectExists(client: S3Client, bucket: string, key: string): Promise<boolean> {
  try {
    await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  loadRootEnvironment();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Kịch bản seed PDF chỉ dùng cho môi trường phát triển / kiểm thử.');
  }

  const bucket = requireEnvironment('S3_BUCKET');
  const endpoint = process.env.S3_ENDPOINT?.trim();
  const s3 = new S3Client({
    ...(endpoint ? { endpoint } : {}),
    region: requireEnvironment('S3_REGION'),
    forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
    credentials: {
      accessKeyId: requireEnvironment('S3_ACCESS_KEY'),
      secretAccessKey: requireEnvironment('S3_SECRET_KEY'),
    },
  });

  const prisma = createPrismaClient(requireEnvironment('DATABASE_URL'));

  try {
    try {
      await s3.send(new HeadBucketCommand({ Bucket: bucket }));
    } catch {
      await s3.send(new CreateBucketCommand({ Bucket: bucket }));
      console.info(`Đã khởi tạo bucket MinIO ${bucket}.`);
    }

    const courses = await prisma.course.findMany({
      include: {
        modules: {
          orderBy: { position: 'asc' },
          include: {
            lessons: {
              orderBy: { position: 'asc' },
              include: {
                activeVersion: { include: { mediaAsset: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    let uploadedCount = 0;
    let repairedLessons = 0;

    for (const course of courses) {
      const [source1, source2] = getSourcesForCourse(course.courseCode, course.title);

      // 1. Đảm bảo lớp học phần có ít nhất 2 khối Nội dung chuẩn UET Courses
      let mod1 = course.modules.find((m) => m.position === 1);
      if (!mod1) {
        const created = await prisma.courseModule.create({
          data: {
            courseId: course.id,
            title: 'Nội dung 1: Đề cương & Giáo trình Học phần',
            position: 1,
          },
          include: {
            lessons: { include: { activeVersion: { include: { mediaAsset: true } } } },
          },
        });
        mod1 = created;
      }

      let mod2 = course.modules.find((m) => m.position === 2);
      if (!mod2) {
        const created = await prisma.courseModule.create({
          data: {
            courseId: course.id,
            title: 'Nội dung 2: Bài giảng Chuyên đề & Tài liệu Mở (OpenCourseWare)',
            position: 2,
          },
          include: {
            lessons: { include: { activeVersion: { include: { mediaAsset: true } } } },
          },
        });
        mod2 = created;
      }

      const mod3Exists = course.modules.some((m) => m.position === 3);
      if (!mod3Exists) {
        await prisma.courseModule.create({
          data: {
            courseId: course.id,
            title: 'Nội dung 3: Hướng dẫn Tự học & Bài tập Thực hành',
            position: 3,
          },
        });
      }

      // 2. Nếu chương 1 hoặc chương 2 chưa có bài học PDF nào -> tạo bài học PDF chuẩn
      const ensurePdfLessonInModule = async (
        modId: string,
        existingLessons: typeof mod1.lessons,
        source: OpenPdfSource,
      ) => {
        const existingPdf = existingLessons.find((l) => l.type === 'PDF');
        if (existingPdf) return existingPdf;
        const maxPos = existingLessons.reduce((max, l) => Math.max(max, l.position), 0);
        return prisma.lesson.create({
          data: {
            moduleId: modId,
            title: source.lessonTitle,
            type: 'PDF',
            required: true,
            position: maxPos + 1,
          },
          include: { activeVersion: { include: { mediaAsset: true } } },
        });
      };

      await ensurePdfLessonInModule(mod1.id, mod1.lessons, source1);
      await ensurePdfLessonInModule(mod2.id, mod2.lessons, source2);

      // 3. Quét TẤT CẢ bài học PDF của khóa học: nếu thiếu activeVersion/READY hoặc thiếu file trên S3 -> tải bù ngay!
      const allPdfLessons = await prisma.lesson.findMany({
        where: { module: { courseId: course.id }, type: 'PDF' },
        include: { activeVersion: { include: { mediaAsset: true } }, module: true },
        orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }],
      });

      for (let idx = 0; idx < allPdfLessons.length; idx++) {
        const lesson = allPdfLessons[idx]!;
        const activeAsset = lesson.activeVersion?.mediaAsset;
        if (
          activeAsset &&
          activeAsset.status === 'READY' &&
          (await s3ObjectExists(s3, bucket, activeAsset.objectKey))
        ) {
          continue;
        }

        const chosenSource = idx % 2 === 0 ? source1 : source2;
        const { buffer, origin } = await downloadOrGeneratePdf(
          { ...chosenSource, lessonTitle: lesson.title },
          course.courseCode,
          course.title,
        );

        const objectKey = `courses/${course.id}/pdfs/${lesson.id}.pdf`;
        await s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: objectKey,
            Body: buffer,
            ContentType: 'application/pdf',
            ContentDisposition: 'inline',
          }),
        );
        uploadedCount += 1;

        const asset = await prisma.mediaAsset.upsert({
          where: { objectKey },
          create: {
            ownerId: course.ownerId,
            courseId: course.id,
            kind: 'PDF',
            status: 'READY',
            objectKey,
            mimeType: 'application/pdf',
            sizeBytes: BigInt(buffer.length),
          },
          update: {
            status: 'READY',
            mimeType: 'application/pdf',
            sizeBytes: BigInt(buffer.length),
          },
        });

        const lastVer = await prisma.lessonVersion.aggregate({
          where: { lessonId: lesson.id },
          _max: { version: true },
        });
        const newVer = await prisma.lessonVersion.create({
          data: {
            lessonId: lesson.id,
            version: (lastVer._max.version ?? 0) + 1,
            mediaAssetId: asset.id,
          },
        });

        await prisma.lesson.update({
          where: { id: lesson.id },
          data: { activeVersionId: newVer.id },
        });

        repairedLessons += 1;
        console.info(
          `[PDF READY] ${course.courseCode} -> "${lesson.title}" (${Math.round(buffer.length / 1024)} KB, nguồn: ${origin})`,
        );
      }

      // 4. Bổ sung thông báo chào mừng & Outcomes mặc định nếu lớp học phần chưa có
      const annCount = await prisma.courseAnnouncement.count({ where: { courseId: course.id } });
      if (annCount === 0) {
        await prisma.courseAnnouncement.create({
          data: {
            courseId: course.id,
            authorId: course.ownerId,
            title: `Đề cương & Học liệu PDF chính thức môn ${course.title} (${course.courseCode})`,
            content:
              'Giảng viên đã cập nhật đầy đủ giáo trình và tài liệu tham khảo định dạng PDF tại mục Home, Modules và Files. Sinh viên tải/đọc trực tiếp trên hệ thống trước buổi học lý thuyết tuần tới.',
          },
        });
      }

      const currentOutcomes = Array.isArray(course.outcomes) ? course.outcomes : [];
      if (currentOutcomes.length === 0) {
        await prisma.course.update({
          where: { id: course.id },
          data: {
            outcomes: [
              {
                code: 'CLO1',
                title: `Nắm vững kiến thức nền tảng môn ${course.title}`,
                description: 'Hiểu và vận dụng chính xác các khái niệm, mô hình lý thuyết cốt lõi trong giáo trình học phần.',
                bloomLevel: 'Hiểu & Áp dụng (Apply)',
              },
              {
                code: 'CLO2',
                title: 'Kỹ năng thực hành, phân tích và giải quyết bài toán',
                description: 'Thiết kế, cài đặt và kiểm thử được lời giải cho các bài toán chuẩn của học phần thuộc chương trình CN8.',
                bloomLevel: 'Phân tích (Analyze)',
              },
            ],
          },
        });
      }

      // 5. Đồng bộ requiredLessonIds cho các Enrollment ACTIVE nếu trước đó rỗng
      const requiredIds = (
        await prisma.lesson.findMany({
          where: { module: { courseId: course.id }, required: true },
          select: { id: true },
        })
      ).map((l) => l.id);

      if (requiredIds.length > 0) {
        const activeEnrollments = await prisma.enrollment.findMany({
          where: { courseId: course.id, status: 'ACTIVE' },
          select: { id: true, requiredLessonIds: true },
        });
        for (const enr of activeEnrollments) {
          const currentReq = Array.isArray(enr.requiredLessonIds) ? enr.requiredLessonIds : [];
          if (currentReq.length === 0) {
            await prisma.enrollment.update({
              where: { id: enr.id },
              data: { requiredLessonIds: requiredIds },
            });
          }
        }
      }
    }

    console.info(
      `Hoàn tất đồng bộ PDF học thuật cho ${courses.length} lớp học phần (Đã tải lên S3: ${uploadedCount} tệp, Gắn READY: ${repairedLessons} bài giảng PDF).`,
    );
  } finally {
    await prisma.$disconnect();
    s3.destroy();
  }
}

if (!process.env.VITEST) {
  void main();
}
