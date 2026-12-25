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
  const titleLower = courseTitle.toLowerCase();

  // 1. Phát triển ứng dụng Web (INT3306)
  if (code.startsWith('INT3306')) {
    return [
      {
        lessonTitle: 'Stanford CS142 — Giao thức HTTP, Phiên Cookie & Kiến trúc Web.pdf',
        urls: [
          'https://web.stanford.edu/class/cs142/lectures/HTTP.pdf',
          'https://www.rfc-editor.org/rfc/rfc9110.pdf',
        ],
        topics: [
          'HTTP Request/Response Lifecycle, Headers, Caching & Cookie State Management',
          'RESTful Resource Modeling, Idempotency & Status Codes (200, 201, 401, 403, 409, 422)',
          'Double-Submit CSRF Token Verification & Session Hashing in PostgreSQL',
        ],
      },
      {
        lessonTitle: 'UC Irvine (Roy Fielding) — Kiến trúc RESTful API & Hệ thống Web phân tán.pdf',
        urls: [
          'https://www.ics.uci.edu/~fielding/pubs/dissertation/fielding_dissertation.pdf',
          'https://web.stanford.edu/class/cs142/lectures/HTML.pdf',
        ],
        topics: [
          'Representational State Transfer (REST) Architectural Constraints & Uniform Interface',
          'Statelessness, Layered Systems, Client-Server Separation & Cacheability',
          'Modern Full-Stack Web Engineering & API Security Best Practices',
        ],
      },
    ];
  }

  // 2. Hệ quản trị Cơ sở dữ liệu (INT2211)
  if (code.startsWith('INT2211')) {
    return [
      {
        lessonTitle: 'Tối ưu hóa Truy vấn DBMS — Cardinality, Cost Model & Query Plan (arXiv:2101.01507).pdf',
        urls: ['https://arxiv.org/pdf/2101.01507.pdf'],
        topics: [
          'Relational Algebra, SQL Query Optimization, Cardinality Estimation & Cost Model',
          'B+Tree Indexing, Composite Indexes, Partial Indexes & EXPLAIN ANALYZE',
          'Functional Dependencies, 3NF & Boyce-Codd Normal Form (BCNF)',
        ],
      },
      {
        lessonTitle: 'Giao dịch ACID & Mức cô lập ANSI SQL Isolation Levels (Jim Gray, cs/0701157).pdf',
        urls: ['https://arxiv.org/pdf/cs/0701157.pdf'],
        topics: [
          'ACID Transactions, Read Committed, Repeatable Read, Snapshot Isolation & Serializable',
          'Concurrency Anomalies (Dirty Read, Non-Repeatable Read, Phantom Read, Write Skew)',
          'MVCC, Pessimistic Locking (SELECT FOR UPDATE) & Deadlock Prevention in PostgreSQL',
        ],
      },
    ];
  }

  // 3. An toàn và Bảo mật Thông tin (INT3307)
  if (code.startsWith('INT3307')) {
    return [
      {
        lessonTitle: 'NIST SP 800-63B — Xác thực số, Quản lý Phiên & Bảo mật Thông tin Đăng nhập.pdf',
        urls: [
          'https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-63b.pdf',
          'https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7694.pdf',
        ],
        topics: [
          'Digital Authentication, Salted Password Hashing (scrypt/Argon2) & Session Security',
          'Role-Based Access Control (RBAC), Preventing IDOR & Privilege Escalation',
          'Multi-Factor Authentication, Rate Limiting & Brute-Force Mitigation',
        ],
      },
      {
        lessonTitle: 'NIST SP 800-218 — Khung Phát triển Phần mềm An toàn & Phòng thủ OWASP (SSDF).pdf',
        urls: [
          'https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-218.pdf',
          'https://nvlpubs.nist.gov/nistpubs/Legacy/IR/nistir7694.pdf',
        ],
        topics: [
          'Secure Software Development Framework (SSDF) & OWASP Top 10 Mitigation',
          'XSS, CSRF, SQL Injection, Malicious Upload Scanning (Magic Bytes / ClamAV)',
          'Prompt Injection Defense & Least-Privilege Security Architecture',
        ],
      },
    ];
  }

  // 4. Trí tuệ nhân tạo (INT3401) — UC Berkeley CS188
  if (code.startsWith('INT3401')) {
    return [
      {
        lessonTitle: 'UC Berkeley CS188 — Tìm kiếm Heuristic & Giải thuật A* (Note 02).pdf',
        urls: [
          'https://inst.eecs.berkeley.edu/~cs188/sp24/assets/notes/cs188-sp24-note02.pdf',
          'https://inst.eecs.berkeley.edu/~cs188/fa23/assets/notes/cs188-fa23-note02.pdf',
        ],
        topics: [
          'Intelligent Agents, Uninformed Search (BFS, DFS, UCS) & State-Space Graphs',
          'Informed Search, Greedy Best-First Search & A* Search Algorithm',
          'Admissible & Consistent Heuristics (Manhattan Distance, Misplaced Tiles)',
        ],
      },
      {
        lessonTitle: 'UC Berkeley CS188 — Tìm kiếm Đối kháng, Minimax & Cắt tỉa Alpha-Beta (Note 05).pdf',
        urls: [
          'https://inst.eecs.berkeley.edu/~cs188/sp24/assets/notes/cs188-sp24-note05.pdf',
          'https://inst.eecs.berkeley.edu/~cs188/fa23/assets/notes/cs188-fa23-note05.pdf',
        ],
        topics: [
          'Adversarial Search, Zero-Sum Game Trees & Minimax Optimal Decisions',
          'Alpha-Beta Pruning, Depth-Limited Evaluation Functions & Expectimax',
          'Knowledge Representation, Reasoning & Multi-Agent Planning',
        ],
      },
    ];
  }

  // 5. Học máy - Machine Learning (INT3405) — Stanford CS229 ML Notes
  if (code.startsWith('INT3405')) {
    return [
      {
        lessonTitle: 'Stanford CS229 — Học có giám sát, Hồi quy Tuyến tính & Logistic (Notes 1).pdf',
        urls: ['https://cs229.stanford.edu/notes2021fall/cs229-notes1.pdf'],
        topics: [
          'Supervised Learning, Linear Regression, Gradient Descent & Normal Equations',
          'Logistic Regression, Maximum Likelihood Estimation & Newton Method',
          'Generalized Linear Models, Bias-Variance Tradeoff & Regularization (L1/L2)',
        ],
      },
      {
        lessonTitle: 'Stanford CS229 — Máy Vector Hỗ trợ (SVM) & Phương pháp Kernel (Notes 3).pdf',
        urls: ['https://cs229.stanford.edu/notes2021fall/cs229-notes3.pdf'],
        topics: [
          'Functional & Geometric Margins, Optimal Margin Classifier & Lagrange Duality',
          'Kernel Trick (RBF, Polynomial Kernels) & Soft-Margin Support Vector Machines',
          'Cross-Validation, Precision/Recall/F1-Score & Preventing Data Leakage',
        ],
      },
    ];
  }

  // 6. Nhập môn lập trình (INT1008)
  if (code.startsWith('INT1008')) {
    return [
      {
        lessonTitle: 'Think Python 2e — Tư duy Lập trình, Biến, Hàm & Điều khiển Luồng.pdf',
        urls: ['https://greenteapress.com/thinkpython2/thinkpython2.pdf'],
        topics: [
          'Variables, Expressions, Control Flow, Functions & Recursion',
          'Problem Decomposition, Debugging & Modular Program Design',
          'Strings, Lists, Dictionaries, Files & Basic Algorithmic Thinking',
        ],
      },
      {
        lessonTitle: 'Think Python — Thực hành Cấu trúc Dữ liệu Cơ bản & Bài tập Lập trình.pdf',
        urls: ['https://greenteapress.com/thinkpython/thinkpython.pdf'],
        topics: [
          'Iteration, Conditional Logic, Tuples & Data Structure Selection',
          'Case Studies, Input/Output Processing & Testing Basics',
          'Introductory Programming Lab Exercises for CS Freshmen',
        ],
      },
    ];
  }

  // 7. Toán học rời rạc (INT1050)
  if (code.startsWith('INT1050')) {
    return [
      {
        lessonTitle: 'UC Berkeley CS70 — Logic Mệnh đề, Kỹ thuật Chứng minh & Quy nạp (Note 1).pdf',
        urls: [
          'https://eecs70.org/assets/pdf/notes/n1.pdf',
          'https://eecs70.org/assets/pdf/notes/n2.pdf',
        ],
        topics: [
          'Propositional & Predicate Logic, Quantifiers & Logical Equivalence',
          'Direct Proof, Proof by Contradiction & Mathematical Induction',
          'Modular Arithmetic, Stable Matching & Formal Reasoning',
        ],
      },
      {
        lessonTitle: 'Oscar Levin — Giáo trình Toán học Rời rạc Mở (Tập hợp, Tổ hợp & Đồ thị).pdf',
        urls: ['https://discrete.openmathbooks.org/pdfs/dmoi3-tablet.pdf'],
        topics: [
          'Set Theory, Functions, Relations, Counting & Combinatorics',
          'Recurrence Relations, Generating Functions & Pigeonhole Principle',
          'Graph Theory, Trees, Planar Graphs & Discrete Structures',
        ],
      },
    ];
  }

  // 8. Lập trình hướng đối tượng (INT2204)
  if (code.startsWith('INT2204')) {
    return [
      {
        lessonTitle: 'Think Java 2e — Lập trình Hướng đối tượng (Lớp, Đóng gói, Kế thừa & Đa hình).pdf',
        urls: ['https://greenteapress.com/thinkjava7/thinkjava2.pdf'],
        topics: [
          'Classes, Objects, Encapsulation, Constructors & Immutability',
          'Inheritance, Polymorphism, Abstract Classes & Interfaces',
          'Design Principles (SOLID), Collections & Unit Testing in OOP',
        ],
      },
      {
        lessonTitle: 'Think Java — Thiết kế Hệ thống Hướng đối tượng & Bài tập Thực hành.pdf',
        urls: ['https://greenteapress.com/thinkjava6/thinkjava.pdf'],
        topics: [
          'Object-Oriented Modeling, Composition vs. Inheritance & UML Diagrams',
          'Exception Handling, Generics & Reusable Class Hierarchies',
          'Worked OOP Case Studies & Programming Assignments',
        ],
      },
    ];
  }

  // 9. Cấu trúc dữ liệu và giải thuật (INT2210)
  if (code.startsWith('INT2210')) {
    return [
      {
        lessonTitle: 'Open Data Structures (C++) — Mảng, Danh sách, Cây Tìm kiếm & Đồ thị.pdf',
        urls: ['https://opendatastructures.org/ods-cpp.pdf'],
        topics: [
          'Asymptotic Complexity (Big-O), Array-Based Lists & Linked Lists',
          'Binary Search Trees, Balanced Trees (Red-Black / AVL) & Skip Lists',
          'Graph Representations, BFS/DFS Traversals & Shortest Paths',
        ],
      },
      {
        lessonTitle: 'Open Data Structures (Java) — Bảng băm, Heap & Thuật toán Sắp xếp.pdf',
        urls: ['https://opendatastructures.org/ods-java.pdf'],
        topics: [
          'Hash Tables, Chaining, Linear Probing & Amortized Analysis',
          'Binary Heaps, Priority Queues, Merge Sort, Quick Sort & Radix Sort',
          'Data Structure Performance Trade-offs & Implementation Patterns',
        ],
      },
    ];
  }

  // 10. Giải tích 1 (MAT1041)
  if (code.startsWith('MAT1041')) {
    return [
      {
        lessonTitle: 'Whitman Calculus — Hình học Giải tích, Giới hạn & Đạo hàm Một biến.pdf',
        urls: ['https://www.whitman.edu/mathematics/calculus/calculus_01_Analytic_Geometry.pdf'],
        topics: [
          'Analytic Geometry, Functions, Limits & Continuity',
          'Derivatives, Chain Rule, Optimization & Mean Value Theorem',
          'Single-Variable Differential Calculus for Engineering',
        ],
      },
      {
        lessonTitle: 'Whitman Calculus — Phép tính Tích phân Một biến & Ứng dụng (Chương 7).pdf',
        urls: ['https://www.whitman.edu/mathematics/calculus/calculus_07_Integration.pdf'],
        topics: [
          'Riemann Sums, Fundamental Theorem of Calculus & Antiderivatives',
          'Integration by Parts, Substitution & Improper Integrals',
          'Applications of Integration to Area, Volume & Differential Equations',
        ],
      },
    ];
  }

  // 11. Giải tích 2 (MAT1042)
  if (code.startsWith('MAT1042')) {
    return [
      {
        lessonTitle: 'Whitman Multivariable Calculus — Đạo hàm Riêng, Gradient & Cực trị Nhiều biến.pdf',
        urls: [
          'https://www.whitman.edu/mathematics/multivariable/multivariable_14_Partial_Differentiation.pdf',
        ],
        topics: [
          'Functions of Several Variables, Partial Derivatives & Tangent Planes',
          'Directional Derivatives, Gradient Vectors & Chain Rule in R^n',
          'Multivariable Optimization & Lagrange Multipliers',
        ],
      },
      {
        lessonTitle: 'Whitman Multivariable Calculus — Tích phân Bội & Giải tích Vector.pdf',
        urls: [
          'https://www.whitman.edu/mathematics/multivariable/multivariable_15_Multiple_Integration.pdf',
          'https://www.whitman.edu/mathematics/multivariable/multivariable_16_Vector_Calculus.pdf',
        ],
        topics: [
          'Double & Triple Integrals in Cartesian, Polar, Cylindrical & Spherical Coordinates',
          'Line Integrals, Surface Integrals, Green, Stokes & Divergence Theorems',
          'Applications of Multivariable Calculus to Optimization & Physics',
        ],
      },
    ];
  }

  // 12. Đại số (MAT1093)
  if (code.startsWith('MAT1093')) {
    return [
      {
        lessonTitle: 'Stanford CS229 — Đại số Tuyến tính, Ma trận, Hạng & Trị riêng.pdf',
        urls: ['https://cs229.stanford.edu/section/cs229-linalg.pdf'],
        topics: [
          'Matrix Operations, Linear Independence, Rank & Determinants',
          'Eigenvalues, Eigenvectors, Orthogonal Projections & Spectral Theorem',
          'Matrix Calculus, Gradients & Quadratic Forms',
        ],
      },
      {
        lessonTitle: 'UC Davis — Giáo trình Đại số Tuyến tính (Không gian Vector & Ánh xạ Tuyến tính).pdf',
        urls: ['https://www.math.ucdavis.edu/~linear/linear-guest.pdf'],
        topics: [
          'Vector Spaces, Subspaces, Basis, Dimension & Linear Transformations',
          'Gaussian Elimination, LU/QR Factorization & Inner Product Spaces',
          'Singular Value Decomposition (SVD) & Least Squares Solutions',
        ],
      },
    ];
  }

  // 13. Xác suất thống kê (MAT1101)
  if (code.startsWith('MAT1101')) {
    return [
      {
        lessonTitle: 'Stanford CS229 — Lý thuyết Xác suất, Biến ngẫu nhiên & Định lý Bayes.pdf',
        urls: ['https://cs229.stanford.edu/section/cs229-prob.pdf'],
        topics: [
          'Probability Spaces, Conditional Probability, Independence & Bayes Rule',
          'Discrete & Continuous Random Variables, Expectation & Variance',
          'Gaussian, Bernoulli, Poisson Distributions & Law of Large Numbers',
        ],
      },
      {
        lessonTitle: 'Think Stats 2e — Thống kê Ứng dụng, Kiểm định Giả thuyết & Phân tích Dữ liệu.pdf',
        urls: ['https://greenteapress.com/thinkstats2/thinkstats2.pdf'],
        topics: [
          'Exploratory Data Analysis, PMF, CDF, Estimation & Confidence Intervals',
          'Hypothesis Testing, p-values, Correlation & Linear Regression',
          'Statistical Inference for Data Science & Computer Science',
        ],
      },
    ];
  }

  // 14. Lớp AI Agent / LLM (theo tên học phần)
  if (titleLower.includes('agent') || titleLower.includes('llm') || titleLower.includes('rag')) {
    return [
      {
        lessonTitle: 'ReAct — Kết hợp Suy luận và Hành động trong AI Agents (arXiv:2210.03629).pdf',
        urls: ['https://arxiv.org/pdf/2210.03629.pdf'],
        topics: [
          'Reasoning & Acting (ReAct) Paradigm for Tool-Using LLM Agents',
          'Function Calling, Multi-Agent Orchestration & Human-in-the-Loop Safety',
          'Evaluating Agent Reliability & Reducing Hallucination with Grounded Tools',
        ],
      },
      {
        lessonTitle: 'RAG — Retrieval-Augmented Generation cho Hệ thống Hỏi đáp Tri thức (arXiv:2005.11401).pdf',
        urls: ['https://arxiv.org/pdf/2005.11401.pdf'],
        topics: [
          'Dense Passage Retrieval, Vector Embeddings & Non-Parametric Memory',
          'Chunking Strategies, Hybrid Retrieval & Citation Grounding',
          'Production RAG Guardrails, Abstention & Prompt Injection Defense',
        ],
      },
    ];
  }

  // 15. Lớp Web khác (theo tên học phần)
  if (titleLower.includes('web')) {
    return [
      {
        lessonTitle: 'Stanford CS142 — Ngôn ngữ Đánh dấu HTML & Cấu trúc Trang Web.pdf',
        urls: ['https://web.stanford.edu/class/cs142/lectures/HTML.pdf'],
        topics: [
          'Semantic HTML5 Document Structure, DOM Tree & Web Accessibility',
          'Forms, Client-Server Request Lifecycle & Browser Rendering Pipeline',
          'Frontend Engineering Foundations for Modern Web Applications',
        ],
      },
      {
        lessonTitle: 'Stanford CS142 — Thiết kế Giao diện CSS, Layout & Responsive Web.pdf',
        urls: ['https://web.stanford.edu/class/cs142/lectures/CSS.pdf'],
        topics: [
          'CSS Box Model, Flexbox, Grid Layout & Responsive Breakpoints',
          'Selectors, Specificity, Design Systems & Web Typography',
          'Cross-Browser Styling & Performance Best Practices',
        ],
      },
    ];
  }

  return [
    {
      lessonTitle: `Giáo trình & Bài giảng Học phần Mở — ${courseTitle} (${courseCode}).pdf`,
      urls: [],
      topics: [
        `Core Academic Syllabus & Lecture Notes for ${courseTitle} (${courseCode})`,
        'Fundamental Models, Abstractions, System Design & Complexity Analysis',
        'Software Verification, Clean Architecture & Engineering Standards',
      ],
    },
    {
      lessonTitle: `Tài liệu Tham khảo & Hướng dẫn Thực hành — ${courseTitle} (${courseCode}).pdf`,
      urls: [],
      topics: [
        `Structured Lab Exercises & Problem-Solving Walkthroughs for ${courseTitle}`,
        'Formal Technical Specifications, Evaluation Rubrics & Self-Study Guide',
        'Applied Case Studies for Computer Science Students',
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
        signal: AbortSignal.timeout(20_000),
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

      // 3. Quét TẤT CẢ bài học PDF của khóa học: nếu thiếu activeVersion/READY, thiếu file trên S3 hoặc bật FORCE_RESEED_PDFS -> tải & cập nhật ngay!
      const forceReseed =
        process.env.FORCE_RESEED_PDFS === 'true' || process.argv.includes('--force');

      const allPdfLessons = await prisma.lesson.findMany({
        where: { module: { courseId: course.id }, type: 'PDF' },
        include: { activeVersion: { include: { mediaAsset: true } }, module: true },
        orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }],
      });

      for (let idx = 0; idx < allPdfLessons.length; idx++) {
        const lesson = allPdfLessons[idx]!;
        const activeAsset = lesson.activeVersion?.mediaAsset;
        if (
          !forceReseed &&
          activeAsset &&
          activeAsset.status === 'READY' &&
          (await s3ObjectExists(s3, bucket, activeAsset.objectKey))
        ) {
          continue;
        }

        const chosenSource = idx % 2 === 0 ? source1 : source2;
        const effectiveTitle = forceReseed ? chosenSource.lessonTitle : lesson.title;
        const { buffer, origin } = await downloadOrGeneratePdf(
          { ...chosenSource, lessonTitle: effectiveTitle },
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
          data: {
            activeVersionId: newVer.id,
            ...(forceReseed ? { title: effectiveTitle } : {}),
          },
        });

        repairedLessons += 1;
        console.info(
          `[PDF READY] ${course.courseCode} -> "${effectiveTitle}" (${Math.round(buffer.length / 1024)} KB, nguồn: ${origin})`,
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
