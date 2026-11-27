# 03. Tài liệu Thiết kế Hệ thống & Phần mềm (SDD)

Tài liệu này mô tả kiến trúc tổng thể, lược đồ cơ sở dữ liệu, danh mục API, thiết kế bảo mật và hệ thống giao diện (Design System) của **LearnFlow**.

---

## 1. Kiến trúc Hệ thống (System Architecture)

```mermaid
flowchart TB
    Client["Web Client (React 19 + Vite + Self-hosted Be Vietnam Pro)"]
    API["REST & SSE API Server (NestJS 12 + Zod Contracts)"]
    Worker["Async Media Worker (BullMQ + FFmpeg HLS + ClamAV)"]
    PG[("PostgreSQL 17 (Prisma 7 ORM)")]
    Redis[("Redis 8 (Rate-Limit + SSE Pub/Sub + Queue)")]
    MinIO[("MinIO S3 (Private Bucket: PDF, MP4, HLS)")]
    ClamAV["ClamAV Antivirus Daemon"]

    Client -- "HTTPS / Cookie + X-CSRF-Token + SSE" --> API
    Client -- "Presigned PUT / GET URL" --> MinIO
    API --> PG
    API --> Redis
    API --> MinIO
    Worker --> PG
    Worker --> Redis
    Worker --> MinIO
    Worker --> ClamAV
```

### Cấu trúc Monorepo (`pnpm workspaces`)
- `apps/web`: Ứng dụng SPA React 19 + TypeScript + Vite (`http://localhost:5173`), proxy `/api` tới API server.
- `apps/api`: Máy chủ NestJS 12 (`http://localhost:3000/api/v1`), tổ chức theo module nghiệp vụ độc lập (`auth`, `academic`, `announcements`, `courses`, `course-workspace`, `curriculum`, `learning`, `quizzes`, `assignments`, `gradebook`, `tuition`, `dashboard`, `notifications`, `health`).
- `apps/worker`: Tiến trình nền xử lý outbox `MEDIA_VALIDATE`, quét virus ClamAV, xác thực magic bytes PDF/MP4 và băm video HLS ABR bằng `FFmpeg`.
- `packages/contracts`: Schema kiểm duyệt dữ liệu bằng **Zod v4** và kiểu TypeScript dùng chung giữa API và Web.
- `packages/db`: Prisma 7 Schema, lịch sử migration PostgreSQL và kịch bản `seed.ts`.
- `infra/`: Cấu hình `compose.yaml` (PostgreSQL, Redis, MinIO, ClamAV) và các `Dockerfile` triển khai production.

---

## 2. Thiết kế Cơ sở Dữ liệu (Data Model)

Lược đồ chuẩn đặt tại [`packages/db/prisma/schema.prisma`](../packages/db/prisma/schema.prisma). Các nhóm bảng chính:

| Nhóm nghiệp vụ | Các bảng PostgreSQL chính | Ghi chú thiết kế |
| :--- | :--- | :--- |
| **Người dùng & Phiên** | `users`, `sessions`, `audit_logs`, `notifications` | Lưu `token_hash` & `csrf_hash` (SHA-256), mã hóa mật khẩu `scrypt`. |
| **Học vụ & Lớp học phần** | `semesters`, `courses`, `course_modules`, `course_module_links`, `lessons`, `lesson_versions`, `media_assets`, `academic_announcements` | `courses` lưu mã lớp (`INT3306_1`), tín chỉ, thứ/tiết/phòng, sĩ số tối đa và chuẩn đầu ra `outcomes` (JSON). |
| **Đăng ký & Tiến độ** | `enrollments`, `lesson_progress`, `progress_events`, `outbox_events` | `enrollments` khóa duy nhất `(user_id, course_id)` và lưu danh sách bài bắt buộc tại thời điểm đăng ký. |
| **Không gian UET Courses** | `course_announcements`, `course_announcement_replies`, `course_discussions`, `course_discussion_posts`, `student_course_notes` | Phục vụ thông báo lớp, phản hồi, diễn đàn thảo luận và Class Notebook cá nhân. |
| **Điểm danh Roll Call** | `attendance_sessions`, `attendance_records` | Enum `AttendanceStatus` (`PRESENT`, `LATE`, `EXCUSED`, `ABSENT`), khóa duy nhất `(session_id, student_id)`. |
| **Khảo thí & Bài tập** | `quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts`, `quiz_attempt_answers`, `quiz_proctor_events`, `assignments`, `assignment_submissions` | Xóa `quiz_attempts` tự động cascade `quiz_attempt_answers` và `quiz_proctor_events` khi Admin/GV reset lượt thi. |
| **CTĐT CN8 & Học phí** | `curriculum_programs`, `curriculum_courses`, `tuition_invoices`, `tuition_payments` | Lưu đồ thị môn tiên quyết CN8 và lịch sử hóa đơn/giao dịch VietQR. |

---

## 3. Danh mục REST & SSE API Chính (`/api/v1`)

| Nhóm | Endpoint tiêu biểu | Chức năng |
| :--- | :--- | :--- |
| **Auth** | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | Xác thực, cấp Cookie HttpOnly và CSRF token. |
| **Courses** | `GET /courses`, `GET /courses/mine`, `POST /courses`, `POST /courses/:id/enroll`, `DELETE /courses/:id/enroll`, `POST /courses/:id/status` | Danh mục, quản trị lớp học phần, đăng ký/hủy tín chỉ. |
| **Workspace** | `GET /courses/:id/workspace`, `GET/POST /courses/:id/course-announcements`, `GET/POST /courses/:id/discussions`, `GET /courses/:id/files`, `GET/PUT /courses/:id/notebook` | Không gian môn học chuẩn UET Courses. |
| **People & Roll Call** | `GET/POST /courses/:id/people`, `DELETE /courses/:id/people/:studentId`, `GET /courses/:id/attendance`, `POST/PUT/DELETE /courses/:id/attendance/sessions...` | Thêm/xóa sinh viên bằng Email/Gmail và điểm danh lớp. |
| **Learning & Media** | `POST /courses/:id/media/uploads`, `POST /courses/:id/media/:assetId/complete`, `GET /lessons/:id/playback`, `POST /lessons/:id/progress-events` | Tải học liệu cách ly, phát Video HLS/PDF qua Presigned URL và ghi tiến độ. |
| **Quiz & Reset** | `PUT/GET /lessons/:id/quiz`, `POST /lessons/:id/quiz/attempts`, `PUT /quiz-attempts/:id/answers/:qId`, `POST /quiz-attempts/:id/submit`, `POST /quiz-attempts/:id/proctor-events`, `GET /lessons/:id/quiz/attempts`, `DELETE /lessons/:id/quiz/attempts/students/:studentId`, `DELETE /lessons/:id/quiz/attempts` | Thi trắc nghiệm 1 chiều có giám sát và quản lý/reset lượt thi. |
| **Assignments & Grades** | `PUT/GET /lessons/:id/assignment`, `POST /lessons/:id/assignment/submissions`, `PATCH /assignment-submissions/:id/grade`, `GET /gradebook/my-transcript`, `GET /gradebook/courses/:id` | Nộp/chấm bài tập, bảng điểm CPA sinh viên và sổ điểm lớp. |
| **CTĐT, Học phí & SSE** | `GET /curriculum/cn8`, `GET /tuition/my-invoice`, `POST /tuition/invoices/:id/pay-vietqr`, `GET /notifications/stream` | Cây CTĐT CN8, học phí VietQR và luồng thông báo SSE. |

---

## 4. Thiết kế Giao diện & Kiểu chữ (Design System)

- **Typography**: Toàn bộ giao diện sử dụng biến dùng chung `--font-ui: 'Be Vietnam Pro', system-ui, sans-serif;` (tự lưu trữ 15 tệp WOFF2 cho độ đậm `400–800` trong `apps/web/public/fonts/be-vietnam-pro/` kèm giấy phép SIL OFL 1.1, khai báo `@font-face` với `font-display: swap` trong `apps/web/src/fonts.css`). Các phần tử biểu mẫu (`button`, `input`, `select`, `textarea`) kế thừa `font: inherit;`; nội dung mã dùng `--font-mono`.
- **Bảng màu**: Phong cách Cổng Đào tạo Đại học (`#003366` Navy chủ đạo, `#0284c7` Accent, `#f1f5f9` nền tổng thể, `#ffffff` thẻ nội dung).
- **Responsive**: Lưới 2 cột thích ứng trên Desktop và thu gọn 1 cột có cuộn ngang bảng an toàn (`overflow-x: auto` trên `.portal-table-card`, `min-width: 0` trên `.portal-workspace`) cho thiết bị di động (`<= 960px`).
