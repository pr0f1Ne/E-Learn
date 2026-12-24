# 03. Tài liệu Thiết kế Hệ thống & Phần mềm (SDD)

Tài liệu này hợp nhất đầy đủ thiết kế kiến trúc (`03_ARCHITECTURE`), mô hình dữ liệu & giao dịch (`04_DATA_MODEL`), mô hình đe dọa bảo mật (Threat Model) và đặc tả giao diện UX (`05_UX_SPEC`) của hệ thống **LearnFlow University Web Portal & LMS**.

---

## 1. Kiến trúc Hệ thống & Biên giới Module

### Sơ đồ Kiến trúc Tổng thể (Container View)
```mermaid
flowchart TB
    Client["Web Client (React 19 + Vite + Self-hosted Be Vietnam Pro)"]
    API["REST & SSE API Server (NestJS 12 Modular Monolith)"]
    Worker["Async Media Worker (BullMQ + FFmpeg HLS + ClamAV)"]
    PG[("PostgreSQL 17 (Prisma 7 ORM)")]
    Redis[("Redis 8 (Rate-Limit + SSE Pub/Sub + Queue)")]
    MinIO[("MinIO S3 (Private Bucket: PDF, MP4, HLS)")]
    ClamAV["ClamAV Antivirus Daemon"]

    Client -- "Cookie + X-CSRF-Token + SSE" --> API
    Client -- "Direct Presigned PUT / GET Bytes" --> MinIO
    API --> PG
    API --> Redis
    API --> MinIO
    Worker --> PG
    Worker --> Redis
    Worker --> MinIO
    Worker --> ClamAV
```

### Luồng Control Plane & Media Data Plane
```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API (NestJS)
  participant S as MinIO S3 (Private)
  participant W as Media Worker + ClamAV/FFmpeg
  B->>A: Yêu cầu upload / playback (Cookie + CSRF)
  A->>A: Kiểm tra Auth + Policy (ADMIN > INSTRUCTOR > STUDENT)
  A-->>B: Cấp Presigned URL ngắn hạn (5-10 phút)
  B->>S: PUT / GET bytes trực tiếp (API không proxy bytes)
  B->>A: POST /complete (xác nhận tải xong)
  A->>S: HEAD object đối chiếu dung lượng & Content-Type
  A->>W: Ghi Outbox MEDIA_VALIDATE -> BullMQ
  W->>S: Tải kiểm tra magic bytes, quét ClamAV & băm HLS ABR
  W->>A: Cập nhật MediaAsset = READY / FAILED
```

### Biên giới Các Module (Modular Monolith — `apps/api/src`)

| Module | Trách nhiệm cốt lõi | Phụ thuộc chính |
| :--- | :--- | :--- |
| `auth` | Đăng ký/đăng nhập `scrypt`, phiên `HttpOnly`, CSRF Double-Submit, `PolicyService` (`ADMIN > INSTRUCTOR`), Redis Login Rate-Limiter | `database`, `common/redis` |
| `academic` & `announcements` | Quản lý Học kỳ, Hồ sơ MSSV, Bảng tin Phòng Đào tạo | `auth`, `database` |
| `courses` | Vòng đời lớp học phần, chương/bài học, đăng ký tín chỉ (`FOR UPDATE`, 5 quy tắc), Presigned Media | `auth`, `database`, `curriculum` |
| `course-workspace` | Không gian chuẩn UET Courses (`Home`, `Announcements`, `Discussions`, `People` thêm/xóa SV qua Gmail, `Roll Call Attendance`, `Files`, `Notebook`, `GIFT/QTI`) | `auth`, `database`, `notifications` |
| `curriculum` | Cây chương trình đào tạo CN8 - UET (28 môn) & kiểm tra đồ thị môn tiên quyết | `auth`, `database` |
| `learning` | Playback ACL cho Video HLS/PDF, theo dõi tiến độ đơn điệu & hợp nhất `watchedRanges` | `auth`, `database`, `courses/media` |
| `quizzes` | Cấu hình đề, phòng thi 1 chiều, autosave, chấm điểm server, chống gian lận proctoring & **Reset lượt thi** | `auth`, `database`, `notifications` |
| `assignments` & `gradebook` | Phiên bản nộp bài bất biến, chấm điểm, Sổ điểm lớp (`10% Roll Call + 30% Assignment + 60% Quiz`), Bảng điểm GPA/CPA | `auth`, `database`, `notifications` |
| `tuition` | Tính học phí tín chỉ, tạo hóa đơn & thanh toán đối soát VietQR | `auth`, `database` |
| `notifications` & `dashboard` | Outbox/Thông báo người dùng, luồng Realtime SSE + Redis Pub/Sub, thống kê Dashboard theo vai trò | `auth`, `database`, `common/redis` |

---

## 2. Mô hình Dữ liệu (ERD), Ràng buộc & Giao dịch

### Sơ đồ Thực thể Quan hệ (Logical ERD)
```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o{ COURSE : owns
  SEMESTER ||--o{ COURSE : schedules
  COURSE ||--o{ COURSE_MODULE : contains
  COURSE_MODULE ||--o{ LESSON : contains
  COURSE_MODULE ||--o{ COURSE_MODULE_LINK : links
  LESSON ||--o{ LESSON_VERSION : versions
  MEDIA_ASSET ||--o{ LESSON_VERSION : supplies
  USER ||--o{ ENROLLMENT : enrolls
  COURSE ||--o{ ENROLLMENT : receives
  ENROLLMENT ||--o{ LESSON_PROGRESS : tracks
  COURSE ||--o{ ATTENDANCE_SESSION : conducts
  ATTENDANCE_SESSION ||--o{ ATTENDANCE_RECORD : records
  LESSON ||--o| QUIZ : has
  QUIZ ||--o{ QUIZ_QUESTION : contains
  QUIZ_QUESTION ||--o{ QUIZ_OPTION : offers
  QUIZ ||--o{ QUIZ_ATTEMPT : attempts
  QUIZ_ATTEMPT ||--o{ QUIZ_ATTEMPT_ANSWER : saves
  QUIZ_ATTEMPT ||--o{ QUIZ_PROCTOR_EVENT : logs
  LESSON ||--o| ASSIGNMENT : has
  ASSIGNMENT ||--o{ ASSIGNMENT_SUBMISSION : receives
  USER ||--o{ TUITION_INVOICE : billed
  TUITION_INVOICE ||--o{ TUITION_PAYMENT : paid_by
  USER ||--o{ NOTIFICATION : receives
  USER ||--o{ AUDIT_LOG : actors
```

### Từ điển Dữ liệu & Ràng buộc Toàn vẹn (Data Dictionary)
Lược đồ chuẩn được định nghĩa tại [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma). Toàn bộ khóa chính là `UUID`, mốc thời gian lưu `timestamptz` UTC:

| Thực thể | Ràng buộc & Chỉ mục cốt lõi |
| :--- | :--- |
| `User` / `Session` | `email` chuẩn hóa `unique`; `Session` chỉ lưu `tokenHash` & `csrfHash` (SHA-256), kiểm tra `revokedAt` và `expiresAt` ở mỗi request. |
| `Course` / `CourseModule` / `Lesson` | `Course.slug` unique; `(courseId, position)` và `(moduleId, position)` unique; `outcomes` lưu JSON chuẩn đầu ra `CLO1..CLOn`. |
| `MediaAsset` | `objectKey` unique; chỉ cho phép gắn vào `LessonVersion` khi `status = READY` và khớp `courseId`, `kind`. |
| `Enrollment` / `LessonProgress` | `(userId, courseId)` unique; `(enrollmentId, lessonId)` unique; `ProgressEvent.eventId` unique để chống ghi trùng tiến độ. |
| `AttendanceSession` / `AttendanceRecord` | `(sessionId, studentId)` unique; trạng thái `PRESENT / LATE / EXCUSED / ABSENT`; xóa buổi điểm danh cascade toàn bộ bản ghi con. |
| `QuizAttempt` / `QuizAttemptAnswer` / `QuizProctorEvent` | `(quizId, userId, attemptNo)` unique; `(attemptId, questionId)` unique; `QuizOption.isCorrect` **không bao giờ** xuất qua DTO sinh viên; xóa `QuizAttempt` tự động `onDelete: Cascade` sang đáp án và log vi phạm. |
| `TuitionInvoice` / `CurriculumCourse` | `(userId, semesterId)` unique cho hóa đơn học phí; `CurriculumCourse.prerequisiteCodes` lưu danh sách mã học phần tiên quyết CN8. |

### Đặc tả Giao dịch & Xử lý Tranh chấp (Transactions & Concurrency)

| Thao tác | Cơ chế khóa & Transaction | Bảo vệ Race Condition / Lỗi |
| :--- | :--- | :--- |
| **Đăng ký Học phần (`enroll`)** | `BEGIN` + `SELECT ... FROM courses WHERE id = $1 FOR UPDATE` | Khóa dòng lớp học phần trước khi đếm sĩ số, kiểm tra 24 TC, TKB và tiên quyết CN8; tránh vượt sĩ số tối đa. |
| **Lưu & Nộp bài Quiz** | Transaction + kiểm tra `status = IN_PROGRESS` và `now < deadlineAt` | Tránh lưu đè sau khi nộp hoặc hết giờ; chấm điểm 1 lần duy nhất trên server. |
| **Reset Lượt làm bài Quiz** | `BEGIN` -> `deleteMany(quizAttempt)` + reset `LessonProgress.completedAt` + `AuditLog.create` | Nguyên tử giữa việc xóa lượt thi, xóa cờ hoàn thành và ghi nhật ký kiểm toán. |
| **Cập nhật Tiến độ Video/PDF** | `SELECT ... FROM lesson_progress ... FOR UPDATE` + `ProgressEvent.eventId` unique | Chống trùng lặp event, chặn tua bất thường và đảm bảo `completedAt` đơn điệu. |

```mermaid
sequenceDiagram
  participant C as Client(s)
  participant A as API
  participant D as PostgreSQL
  C->>A: Lưu đáp án / Nộp bài (đồng thời)
  A->>D: BEGIN + kiểm tra trạng thái QuizAttempt
  alt Lưu thắng khi đang IN_PROGRESS & trước deadline
    A->>D: Upsert QuizAttemptAnswer + COMMIT
  else Nộp bài / Hết giờ thắng
    A->>D: Chấm điểm server + cập nhật SUBMITTED/EXPIRED + COMMIT
  end
  A-->>C: Trả kết quả xác nhận hoặc từ chối 409/422
```

---

## 3. Mô hình Đe dọa Bảo mật (Threat Model)

| Mối đe dọa | Biện pháp phòng thủ đã cài đặt |
| :--- | :--- |
| **Leo thang đặc quyền (Role Escalation)** | API đăng ký bỏ qua/từ chối trường `role`, luôn tạo `STUDENT`; phân quyền kiểm tra ở tầng Service qua `PolicyService`. |
| **IDOR (Truy cập chéo tài nguyên)** | Mọi truy vấn lớp học phần, bài nộp, điểm danh, lượt thi đều ràng buộc theo `ownerId` / `enrollment` (ngoại trừ `ADMIN`). |
| **CSRF & Đánh cắp Session (XSS)** | Cookie `HttpOnly; SameSite=Lax`; mọi request `POST/PUT/PATCH/DELETE` bắt buộc đối chiếu SHA-256 của header `X-CSRF-Token`. |
| **Tải tệp độc hại / Giả mạo loại tệp** | Chỉ nhận `application/pdf` và `video/mp4`; tải lên `quarantine/`, kiểm tra magic bytes & quét ClamAV trước khi chuyển `READY`. |
| **Lộ đáp án Quiz** | Tách biệt hoàn toàn projection cho sinh viên (`QuizAttemptView` không chứa `isCorrect`). |
| **Tấn công Brute-Force đăng nhập** | Giới hạn tần suất đăng nhập phân tán trên Redis (`LoginRateLimiterService`, trả `429 Too Many Requests`). |

---

## 4. Đặc tả Giao diện & Hệ thống Thiết kế (UX Spec & Design System)

### Hệ thống Kiểu chữ & Màu sắc
- **Font giao diện**: Biến dùng chung `--font-ui: 'Be Vietnam Pro', system-ui, sans-serif;` tự lưu trữ 15 tệp WOFF2 (`400–800`, đủ 3 tập ký tự `vietnamese`, `latin-ext`, `latin`) tại `apps/web/public/fonts/be-vietnam-pro/` kèm giấy phép SIL OFL 1.1 (`OFL.txt`) và `@font-face` (`font-display: swap`) trong `apps/web/src/fonts.css`.
- **Kế thừa & Mã nguồn**: `button, input, select, textarea { font: inherit; }`; mã học phần/MSSV/mã nguồn dùng `--font-mono`.
- **Bảng màu**: Navy học thuật `#003366`, Accent `#0284c7`, nền trang `#f1f5f9`, thẻ nội dung `#ffffff`.

### Khung Bố cục Chính (Wireframes)

#### Không gian Lớp học phần 2 cột chuẩn UET Courses (`LearningPlayer.tsx`)
```text
┌──────────────────────────────────────────────────────────────────────┐
│ UET LEARNFLOW PORTAL   [Học kỳ I 2026-2027]      🔔  [Vai trò] Đăng xuất │
├──────────────────┬───────────────────────────────────────────────────┤
│ Học kỳ I 26-27   │ INT3306_1 › Phát triển ứng dụng Web   [Tiến độ %] │
│ ▎Home            │ ───────────────────────────────────────────────── │
│  Announcements   │ Recent Announcements                              │
│  Attendance      │ • 👤 Báo cáo Bài tập lớn số 2...       Posted on  │
│  Assignments     │      ↩ Reply                                      │
│  Discussions     │                                    [Collapse All] │
│  Grades          │ ┌───────────────────────────────────────────────┐ │
│  People          │ │ ▾ Nội dung 1: Giới thiệu tổng quan            │ │
│  Files           │ │   📎 Giáo trình HTTP & Cookie Security.pdf    │ │
│  Syllabus        │ │   🚀 Kiểm tra Giữa kỳ (Phòng thi Giám sát)    │ │
│  Outcomes        │ │   🔗 Link đăng ký nhóm Bài tập lớn số 2 ⧉     │ │
│  Quizzes         │ └───────────────────────────────────────────────┘ │
│  Modules         │                                                   │
│  Collaborations  │ (Với ADMIN / INSTRUCTOR có thêm: Course Settings, │
│  Class Notebook  │  Thêm/Xóa SV bằng Gmail, Điểm danh, Reset Quiz)   │
│  Course Settings │                                                   │
└──────────────────┴───────────────────────────────────────────────────┘
```

#### Phòng thi Quiz 1 chiều có Giám sát (`QuizPlayer.tsx`)
```text
┌──────────────────────────────────────────────────────────────────────┐
│ Phòng thi Giám sát · Lượt 1/3 · Vi phạm: 0/3       ⏱ Còn 14:22       │
│ Trạng thái lưu: ✓ Đã tự động lưu đáp án                              │
├──────────────────────────────────────────────────────────────────────┤
│ Câu 2 / 3 (10 điểm): Nội dung câu hỏi trắc nghiệm...                 │
│  ( ) A. Lựa chọn 1                                                   │
│  (●) B. Lựa chọn 2                                                   │
│  ( ) C. Lựa chọn 3                                                   │
│  ( ) D. Lựa chọn 4                                                   │
├──────────────────────────────────────────────────────────────────────┤
│ (Không có nút quay lại câu trước)       [Câu tiếp → / Nộp bài thi]   │
└──────────────────────────────────────────────────────────────────────┘
```

### Hành vi UX & Khả năng Tiếp cận (Accessibility / Responsive)
- **Trạng thái rõ ràng**: Mọi màn hình bảo vệ đều có đủ trạng thái `loading`, `empty`, `error` (`role="alert"`), `status` (`role="status"`) và thông báo chỉ hiển thị thành công sau khi server xác nhận.
- **Tải học liệu 4 bước**: Hiển thị trực quan tiến trình `Tạo vùng tải an toàn -> Tải vào vùng cách ly -> Quét & xác thực -> READY`.
- **Responsive Mobile (`<= 960px`)**: Sidebar chuyển về 1 cột, `.portal-workspace` đặt `min-width: 0`, bảng dữ liệu đặt `overflow-x: auto` trong `.portal-table-card`, thanh điều hướng `.portal-topbar` tự co giãn chiều cao tránh cắt chữ tiếng Việt.

---

## 5. Kiến trúc Cloud: Caching, CDN, Autoscaling, AI Guardrails & Observability

### 5.1. Chiến lược Caching cho tải đọc lớn (Read-Heavy Learning Content)
LearnFlow áp dụng mô hình **Cache-Aside trên Redis** (`RedisService.getJson / setJson / deleteByPrefix`) với header phản hồi `X-Cache: HIT | MISS` nhằm giảm tải truy vấn PostgreSQL cho các endpoint có tần suất đọc cao:

| Endpoint | Cache Key Pattern | TTL | Cơ chế vô hiệu hóa (Invalidation) |
| :--- | :--- | :---: | :--- |
| `GET /api/v1/courses?q=...` | `cache:courses:catalog:<query>` | 60s | Xóa theo prefix khi tạo lớp, xuất bản, đổi trạng thái, thêm/hủy ghi danh. |
| `GET /api/v1/courses/:courseId` | `cache:courses:detail:<courseId>` | 60s | Chỉ cache lớp `PUBLISHED`; xóa ngay khi thêm chương, bài học, gắn media hoặc đổi trạng thái. |
| `GET /api/v1/curriculum/:programCode` | `cache:curriculum:<code>:<userId\|guest>` | 60s / 300s | Xóa khi sinh viên ghi danh/hủy học phần mới. |

- **Fail-open an toàn:** Khi Redis tạm ngắt kết nối hoặc ở môi trường unit test, API tự động đọc thẳng từ PostgreSQL mà không làm lỗi luồng người dùng.

### 5.2. Phân phối Học liệu & Video hiệu quả (Object Storage + CDN)
- **Tải lên trực tiếp (Presigned PUT):** Trình duyệt tải thẳng PDF/MP4 lên Object Storage (S3 / Cloudflare R2 / MinIO) tại tiền tố cách ly `quarantine/`, không đi qua băng thông của API server.
- **Xử lý bất đồng bộ (Outbox -> BullMQ Worker):** Worker tải tệp từ `quarantine/`, quét mã độc (ClamAV), băm video thành **HLS Adaptive Bitrate** (`1080p / 720p / 360p`), lập chỉ mục RAG `pgvector` cho PDF và chuyển trạng thái `READY`.
- **Phát qua lớp CDN (`CDN_BASE_URL` & `CDN_SIGNING_SECRET`):**
  - Khi triển khai Cloud với **Amazon CloudFront** hoặc **Cloudflare R2 CDN**, `MediaService.buildPlaybackUrl()` phát trực tiếp PDF và các segment `.m3u8`/`.ts` qua edge CDN (hỗ trợ ký HMAC-SHA256 kèm `exp` ngắn hạn cho nội dung riêng tư).
  - Khi không đặt `CDN_BASE_URL` (local dev), hệ thống tự cấp S3 Presigned GET URL 5 phút.

### 5.3. Chiến lược Tự động Mở rộng (Autoscaling Strategy)

```mermaid
flowchart LR
  Users["Sinh viên / Giảng viên"] --> CDN["CDN (CloudFront / Cloudflare)<br/>Static Web + HLS/PDF Cache"]
  CDN --> LB["Load Balancer / Edge Proxy"]
  LB --> API1["API Pod 1..N (Stateless)<br/>Scale theo CPU >= 65% / RPS"]
  API1 --> Redis["Managed Redis<br/>Cache + Rate Limit + SSE Pub/Sub + BullMQ"]
  API1 --> PG["Managed PostgreSQL 17 + pgvector<br/>Primary + Read Replica"]
  Redis --> Worker["Worker Pod 1..M (FFmpeg / RAG)<br/>Scale theo BullMQ Queue Depth"]
  Worker --> S3["Object Storage (S3 / R2)"]
  S3 --> CDN
```

| Lớp dịch vụ | Bản chất | Metric kích hoạt Autoscale | Ngưỡng đề xuất (Min → Max) | Ghi chú kỹ thuật |
| :--- | :--- | :--- | :---: | :--- |
| **Frontend (`apps/web`)** | Static SPA | Không cần server scaling (CDN toàn cầu) | ∞ Edge POPs | Phục vụ qua Vercel / Cloudflare Pages / S3+CloudFront. |
| **API (`apps/api`)** | Stateless Container | CPU ≥ 65%, Memory ≥ 75%, hoặc RPS > 250/instance | `2 → 10` replicas | Phiên lưu DB + SSE đồng bộ đa node qua **Redis Pub/Sub** nên scale ngang không mất kết nối realtime; tăng ALB idle timeout lên 180–300s cho SSE AI. |
| **Worker (`apps/worker`)** | Async Consumer | Độ dài hàng đợi BullMQ (`waiting > 10 jobs`) hoặc CPU ≥ 70% | `1 → 6` replicas | Cô lập tác vụ nặng CPU (FFmpeg transcoding, PDF parsing) tách biệt hoàn toàn với API phòng thi Quiz. |
| **Database (PostgreSQL)** | Stateful | Storage Auto-grow + Connection Pool (PgBouncer / RDS Proxy) | Primary + Read Replica | Dùng khóa bi quan `SELECT ... FOR UPDATE` cho đăng ký tín chỉ và `QuizAttempt` để bảo đảm 0 race condition khi cao tải. |

### 5.4. AI Tutor Guardrails, Security, Observability & Kiểm chứng Tự động (12/12 AI Learning Flow)
- **Phân quyền học liệu (Authorized RAG):** `AiToolsExecutor.handleSearchCourseMaterials()` lọc chặt danh sách lớp người dùng được quyền truy cập trước khi truy vấn vector `pgvector`.
- **Trích dẫn nguồn (Source Citation):** Mọi câu trả lời RAG đều gắn danh sách `citations` gồm tên giáo trình PDF, số trang và đoạn trích.
- **Chốt chặn 3 lớp (Out-of-Scope, RAG Abstention & Anti-Cheat):**
  1. Khóa hỗ trợ giải đáp khi sinh viên đang có lượt thi Quiz ở trạng thái `IN_PROGRESS`.
  2. Chốt chặn nhanh (`isClearlyOutsideAcademicScope()`, `isPromptInjectionAttempt()` — `0 token`) kết hợp luật Whitelist trong System Prompt & bọc dữ liệu trong thẻ `<course_material>`, `<student_submission>`, `<discussion_posts>` chống Prompt Injection.
  3. **RAG Abstention Gate (`AiRagService`):** Yêu cầu ngưỡng `cosine similarity >= 0.52` (vector) hoặc khớp từ khóa chuyên môn (lexical); nếu giáo trình không chứa kiến thức liên quan sẽ trả `inCourseScope: false` và từ chối trả lời (`rag-abstention-guard-v1`).
- **Observability & Token Economics (`AiTelemetryService`):** Đọc trực tiếp `usageMetadata` của Gemini API, xuất Structured JSON Log (`event: "ai_request_telemetry"`) và cung cấp `GET /api/v1/ai/metrics` (Admin/Giảng viên) theo dõi `avgLatencyMs`, `p95LatencyMs`, tổng token, chi phí USD ước tính và tỷ lệ fallback/guardrail.
- **Kịch bản kiểm chứng phục vụ Demo:**
  - `pnpm load:quiz`: Mô phỏng cao tải đồng thời (`LOAD_USERS=30` mặc định) từ đọc catalog có `X-Cache: HIT`, bắt đầu thi, autosave đáp án đến nộp bài & đối soát 100% toàn vẹn bản ghi `SUBMITTED` trong PostgreSQL.
  - `pnpm ai:eval`: Bộ đánh giá tự động 14 tình huống gồm 4 nhóm (*In-Scope RAG & Citation*, *Authorized Access Control*, *Out-of-Scope & RAG Abstention*, *Prompt Injection Security*) kèm báo cáo Token Economics.
