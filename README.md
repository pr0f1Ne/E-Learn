# LearnFlow — University Web Portal & LMS (UET Edition)

**LearnFlow** là hệ thống **Cổng thông tin Đào tạo Đại học & Quản lý Học tập trực tuyến (LMS)** toàn diện, được thiết kế theo mô hình đại học tín chỉ chuẩn **UET (CN8 — Khoa học Máy tính)** kết hợp không gian lớp học phần trực quan chuẩn **Canvas LMS**.

---

## Tính năng Nổi bật

- **Cổng Đào tạo Đại học & Quản lý Tín chỉ**: Bảng tin Phòng Đào tạo, Thẻ sinh viên/giảng viên điện tử (MSSV), quản lý học kỳ, đăng ký học phần theo tín chỉ (chống trùng lịch, giới hạn 24 TC, khóa bi quan `SELECT ... FOR UPDATE`), và Thời khóa biểu Tuần.
- **Cây Chương trình Đào tạo CN8 & Kiểm tra Tiên quyết**: Theo dõi tiến độ 28 học phần chuẩn khung CN8 - UET và tự động chặn đăng ký nếu chưa hoàn thành môn tiên quyết.
- **Học phí Tín chỉ & Thanh toán VietQR**: Tự động tổng hợp hóa đơn học phí theo số tín chỉ đăng ký, sinh mã VietQR đối soát và xác nhận thanh toán.
- **Không gian Lớp học phần chuẩn UET Courses (2 cột)**:
  - Left Panel đầy đủ 16+ đề mục: `Home`, `Announcements`, `Attendance`, `Assignments`, `Discussions`, `Grades`, `People`, `Files`, `Syllabus`, `Outcomes`, `Quizzes`, `Modules`, `Collaborations`, `Class Notebook`, `Course Settings` (Admin/Giảng viên), `Convert GIFT Moodle`, `GIFT to QTI Converter`.
  - Hỗ trợ đọc PDF trực tiếp từ MinIO S3 (33 tài liệu PDF Đại học mở được seed sẵn ở trạng thái `READY` cho 17 lớp học phần) và phát Video **HLS Adaptive Bitrate (`FFmpeg`)**.
- **Phân quyền `ADMIN > INSTRUCTOR > STUDENT`**:
  - Quản lý danh sách lớp `People`: Admin và Giảng viên thêm sinh viên bằng **Email / Gmail** (tự tạo tài khoản mới nếu chưa tồn tại) hoặc xóa sinh viên khỏi lớp.
  - **Điểm danh `Roll Call Attendance`**: Điểm danh theo buổi (`PRESENT / LATE / EXCUSED / ABSENT`) tự động đồng bộ vào Sổ điểm lớp (`10% Chuyên cần + 30% Bài tập + 60% Quiz`).
  - **Phòng thi Quiz 1 chiều có giám sát & Reset lượt thi**: Khóa quay lại câu trước, phát hiện vi phạm chuyển tab/thoát fullscreen và tự động thu bài; Admin / Giảng viên có thể **xem và reset lượt làm bài Quiz** cho từng sinh viên hoặc toàn bộ lớp.
- **Trợ lý AI Điều phối Đa tác tử (LangGraph + RAG `pgvector` + Instructor Copilot)**:
  - Hỏi đáp bám sát 34 giáo trình PDF (**1.397 chunks** `pgvector`, tự động **Fallback Lexical**) kèm trích dẫn tên tài liệu & số trang.
  - Chốt chặn 3 lớp: chống gian lận khi đang thi Quiz, chặn **Prompt Injection** (`0 token`), **RAG Abstention Gate** từ chối ngoài phạm vi giáo trình, và **Human-in-the-Loop Confirmation** cho thao tác xóa/reset.
  - **AI Instructor Copilot**: tự sinh đề trắc nghiệm GIFT Moodle từ PDF, gợi ý chấm điểm Bài tập theo Rubric, và tóm tắt thảo luận lớp.
  - **Observability & Token Economics**: log JSON có cấu trúc kèm `GET /api/v1/ai/metrics` (độ trễ p95, token input/output, chi phí USD ước tính).
- **Tối ưu Cloud (Redis Cache-Aside + CDN + AWS Free Tier)**: Cache danh mục & chi tiết khóa học (`X-Cache: HIT/MISS`), hỗ trợ phát PDF/Video HLS qua **Amazon CloudFront CDN** (`CDN_BASE_URL`), và bộ triển khai sẵn cho **AWS Hybrid Free Tier (\$0)**.
- **Giao diện Tiếng Việt Nhất quán (Offline-ready)**: Toàn bộ ứng dụng sử dụng font **Be Vietnam Pro** tự lưu trữ nội bộ (WOFF2 + giấy phép SIL OFL 1.1).

---

## Kiến trúc & Công nghệ

| Thành phần | Công nghệ sử dụng |
| :--- | :--- |
| **Frontend (`apps/web`)** | React 19, TypeScript, Vite 8, Self-hosted Be Vietnam Pro WOFF2 |
| **Backend (`apps/api`)** | NestJS 12, Zod v4 (`@learnflow/contracts`), SSE Realtime, HttpOnly Session + CSRF Double-Submit |
| **Worker (`apps/worker`)** | BullMQ, FFmpeg (HLS ABR), ClamAV (Quét mã độc học liệu) |
| **Database (`packages/db`)** | PostgreSQL 17, Prisma 7 ORM |
| **Hạ tầng (`infra/`)** | Docker Compose (PostgreSQL, Redis 8, MinIO S3, ClamAV) |

---

## Hướng dẫn Khởi chạy (Quick Start)

### 1. Yêu cầu môi trường
- **Node.js**: `>= 24.15.0 < 25`
- **pnpm**: `>= 11 < 12` (cài qua `corepack enable` hoặc `npm i -g pnpm`)
- **Docker Desktop** (để chạy PostgreSQL, Redis, MinIO S3 và ClamAV)

### 2. Cấu hình biến môi trường
Tại thư mục gốc của dự án, tạo tệp `.env` từ mẫu:

```bash
cp .env.example .env
```

Mở `.env` và điền mật khẩu seed demo cho môi trường cục bộ (ví dụ):

```env
SEED_ADMIN_EMAIL=admin@example.test
SEED_ADMIN_PASSWORD=LearnFlow-Admin-Local-2026
SEED_DEMO_PASSWORD=LearnFlow-Demo-Local-2026
```

### 3. Khởi động hạ tầng Docker
```bash
docker compose -f infra/compose.yaml up -d
```

> **Mẹo trên máy cấu hình RAM thấp (~8 GB):** Bạn có thể khởi động trước 3 dịch vụ cốt lõi `docker compose -f infra/compose.yaml up -d postgres redis minio`, chạy migrate/seed xong rồi mới bật `clamav`.

### 4. Cài đặt thư viện, khởi tạo Storage, Migrate & Seed dữ liệu
```bash
pnpm install
pnpm storage:init
pnpm db:migrate
pnpm db:seed
```

Lệnh `pnpm db:seed` sẽ tự động:
1. Tạo 5 tài khoản mẫu (Admin, 2 Giảng viên, 2 Sinh viên), Học kỳ `2026_1`, 17 lớp học phần, khung CTĐT CN8 (28 môn), đề thi Quiz mẫu và dữ liệu điểm danh mẫu.
2. Tải và đồng bộ 33 tệp giáo trình PDF học thuật lên MinIO S3 (`learnflow-private`) ở trạng thái `READY` cho toàn bộ các lớp học phần.

### 5. Khởi chạy toàn bộ ứng dụng (Web + API + Worker)
```bash
pnpm dev
```

Sau khi khởi chạy thành công, truy cập:
- **Giao diện Web Portal & LMS**: http://localhost:5173
- **API Server**: http://localhost:3000/api/v1/health/live
- **MinIO Console**: http://localhost:19001 (`learnflow-local` / `local-dev-secret`)

---

## Tài khoản Mẫu để Kiểm thử

| Vai trò | Mã định danh | Email đăng nhập | Mật khẩu mặc định |
| :--- | :--- | :--- | :--- |
| **Phòng Đào tạo (Admin)** | `PDT001` | `admin@example.test` | `LearnFlow-Admin-Local-2026` |
| **Giảng viên 1** | `GV001` | `instructor1@example.test` | `LearnFlow-Demo-Local-2026` |
| **Giảng viên 2** | `GV002` | `instructor2@example.test` | `LearnFlow-Demo-Local-2026` |
| **Sinh viên 1** | `23020001` | `student1@example.test` | `LearnFlow-Demo-Local-2026` |
| **Sinh viên 2** | `23020002` | `student2@example.test` | `LearnFlow-Demo-Local-2026` |

---

## Các Lệnh Kiểm tra & Đóng gói

```bash
pnpm lint               # Kiểm tra quy chuẩn mã nguồn (ESLint, 0 warnings)
pnpm typecheck          # Kiểm tra kiểu tĩnh toàn bộ 5 gói monorepo
pnpm test               # Chạy toàn bộ 26 bộ Unit Tests / 80 test cases (Vitest)
pnpm build              # Biên dịch production (contracts, db, api, web, worker)
pnpm test:integration   # Chạy kiểm thử tích hợp API + PostgreSQL
pnpm test:e2e           # Chạy kiểm thử E2E
pnpm ai:reindex         # Lập chỉ mục RAG pgvector cho toàn bộ PDF READY
pnpm ai:eval            # Bộ chấm điểm AI Tutor (14 tình huống + Token Economics)
pnpm load:quiz          # Load test cao tải Quiz đồng thời (30+ sinh viên)
```

---

## Hệ thống Tài liệu Kỹ thuật (`docs/`)

Toàn bộ tài liệu dự án được chuẩn hóa gọn gàng tại thư mục [`docs/`](./docs/):

1. [**01. Quy trình Phát triển Phần mềm (SDLC) & Kế hoạch Triển khai**](./docs/01_SDLC.md)
2. [**02. Đặc tả Yêu cầu Phần mềm (SRS) & Ca sử dụng**](./docs/02_SRS.md)
3. [**03. Tài liệu Thiết kế Hệ thống & Phần mềm (SDD)**](./docs/03_SYSTEM_DESIGN.md)
4. [**04. Chiến lược Kiểm thử, Ma trận Truy vết (RTM) & Báo cáo Nghiệm thu**](./docs/04_TESTING_AND_QA.md)
5. [**05. Hướng dẫn Triển khai (Deployment) & Vận hành Hệ thống**](./docs/05_DEPLOYMENT_AND_OPERATIONS.md)
6. [**06. Đặc tả Kiến trúc AI & Lộ trình Triển khai (LearnFlow AI v2)**](./docs/06_AI_ARCHITECTURE_AND_ROADMAP.md)
7. [**07. Hướng dẫn Deploy lên AWS Hybrid Free Tier (\$0)**](./docs/07_AWS_FREE_TIER_DEPLOY.md)
8. [**08. Hướng dẫn Deploy Multi-Cloud Free (0đ, KHÔNG cần thẻ: Vercel + Render + Supabase + Redis Cloud)**](./docs/08_ZERO_CARD_CLOUD_DEPLOY.md)
9. [**Đặc tả API OpenAPI 3 (`openapi.yaml`)**](./docs/openapi.yaml)
