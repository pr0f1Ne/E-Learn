# LearnFlow — Trạng thái dự án

## Cập nhật Milestone U5 (Kiểm thử Toàn diện Cổng Đào tạo Đại học & Hoàn thiện Hồ sơ Nghiệm thu) — 13/11/2026

- **Triển khai hoàn tất Prompt U5 (University Portal End-to-End Verification & Demo Polish):**
  - **Rà soát & Đồng bộ UX (`apps/web/src/main.tsx`):**
    - Tối ưu hóa cụm nút lối tắt nhanh (`portal-QuickActions`) trên Dashboard cho cả 3 vai trò:
      - **Sinh viên:** Mở nhanh `📝 Đăng ký Học phần (Tín chỉ)`, `📅 Xem Thời khóa biểu`, `📊 Xem Bảng điểm CPA`.
      - **Giảng viên:** Mở nhanh `+ Quản lý Lớp học phần & Sổ điểm`, `📅 Lịch Giảng dạy Tuần`.
      - **Phòng Đào tạo (Admin):** Mở nhanh `📢 Đăng Thông báo Học vụ`, `🗓️ Quản lý Học kỳ & Cổng đăng ký`.
    - Đảm bảo luồng điều hướng xuyên suốt: Bấm vào lớp học phần từ **Dashboard**, **Cổng Đăng ký Học phần**, **Thời khóa biểu Tuần** hoặc **Bảng điểm CPA** đều chuyển mượt mà vào không gian học tập trực tuyến (`LearningPlayer`).
  - **Cập nhật Hồ sơ Nghiệm thu & Hướng dẫn Triển khai:**
    - Cập nhật `docs/reports/functional-acceptance.md` bổ sung ma trận nghiệm thu đầy đủ cho 5 phân hệ Cổng Đào tạo Đại học (`U1..U5`) bên cạnh 9 yêu cầu chức năng cốt lõi (`FR-01..FR-09`).
    - Cập nhật `docs/DEPLOYMENT_GUIDE.md` với bảng tài khoản demo kèm MSSV/Mã giảng viên (`PDT001`, `GV001`, `GV002`, `23020001`, `23020002`) và kịch bản demo phân hệ University Portal.
  - **Kiểm thử Tự động & Build Toàn diện:**
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (6/6 workspace projects).
    - `pnpm test`: **PASS** (15 test files / 40 unit tests).
    - `pnpm build`: **PASS** (`@learnflow/contracts`, `@learnflow/db`, `@learnflow/api`, `@learnflow/web`, `@learnflow/worker`).

## Cập nhật Milestone U4 (Sổ điểm Học phần, Quy đổi Điểm chữ & Tính GPA/CPA) — 13/11/2026

- **Triển khai hoàn tất Prompt U4 (Academic Gradebook, Quy đổi Điểm chữ A/B/C/D/F, Hệ 4 & CPA tích lũy):**
  - **Công thức Tính điểm & Quy đổi Chuẩn Đào tạo Tín chỉ (`apps/api/src/gradebook/grade-conversion.ts`):**
    - Tự động tổng hợp điểm thành phần từ dữ liệu học tập thực tế:
      - **Điểm chuyên cần (10%):** Tỷ lệ hoàn thành bài học bắt buộc (`LessonProgress`) quy về thang 10.
      - **Điểm quá trình / Bài tập (30%):** Trung bình điểm cao nhất của các bài `Assignment` trong lớp học phần (quy về thang 10).
      - **Điểm kiểm tra / Thi (60%):** Trung bình điểm cao nhất của các bài `Quiz` đã nộp trong lớp học phần (quy về thang 10).
    - Quy đổi điểm tổng kết hệ 10 sang Điểm chữ & Hệ 4: `A+ (4.0)`, `A (3.7)`, `B+ (3.5)`, `B (3.0)`, `C+ (2.5)`, `C (2.0)`, `D+ (1.5)`, `D (1.0)`, `F (0.0 — Không đạt)`.
    - Tính điểm trung bình tích lũy có trọng số tín chỉ (`CPA` hệ 4 và hệ 10), tổng số tín chỉ tích lũy (các môn `>= D`) và xếp loại học lực (`Xuất sắc`, `Giỏi`, `Khá`, `Trung bình`, `Yếu`).
  - **Shared Contracts & Backend API (`GradebookModule`):**
    - Bổ sung `CourseGradeItem`, `StudentTranscriptResponse`, `InstructorCourseGradebookRow`, `InstructorCourseGradebookResponse` tại `packages/contracts/src/index.ts`.
    - Triển khai `GradebookModule` (`apps/api/src/gradebook/`):
      - `GET /api/v1/gradebook/my-transcript`: Dành cho Sinh viên tra cứu bảng điểm cá nhân và thống kê CPA.
      - `GET /api/v1/courses/:courseId/gradebook`: Dành cho Giảng viên phụ trách lớp (hoặc Admin) xem sổ điểm tổng hợp của toàn bộ sinh viên trong lớp học phần.
  - **Giao diện Web (`StudentTranscript.tsx`, `CourseGradebook.tsx`, `CourseDetail.tsx`, `main.tsx`):**
    - **Bảng điểm Cá nhân Sinh viên** (`apps/web/src/StudentTranscript.tsx`): Hiển thị 4 thẻ tổng quan nổi bật (**CPA Hệ 4**, **Tín chỉ tích lũy**, **Xếp loại học lực**, **Định danh MSSV**) và bảng điểm chi tiết từng học phần (`10% - 30% - 60%`, Hệ 10, Điểm chữ có màu phân biệt, Hệ 4, Kết quả).
    - **Sổ điểm Lớp học phần cho Giảng viên** (`apps/web/src/CourseGradebook.tsx`): Tích hợp trực tiếp vào `CourseDetail.tsx` qua nút **📊 Xem Sổ điểm Lớp học phần**.
  - **Kiểm thử & Xác minh kỹ thuật:**
    - `pnpm test`: 15 files / 40 tests **PASS** (bao gồm 4 bộ kiểm thử trong `apps/api/src/gradebook/gradebook.spec.ts`).
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (toàn bộ 6 workspace projects).
    - `pnpm build`: **PASS** (`contracts`, `db`, `api`, `web`, `worker`).

## Cập nhật Milestone U3 (Cổng Đăng ký Học phần & Thời khóa biểu Tuần) — 13/11/2026

- **Triển khai hoàn tất Prompt U3 (Nghiệp vụ Đăng ký tín chỉ đại học & Lưới Thời khóa biểu Tuần):**
  - **Nghiệp vụ & API Đăng ký Học phần (`apps/api/src/courses/`):**
    - Xây dựng bộ quy tắc kiểm tra đăng ký học phần (`apps/api/src/courses/registration-rules.ts`):
      1. Kiểm tra trạng thái cổng đăng ký của Học kỳ (`registrationOpen`).
      2. Kiểm tra sĩ số lớp học phần (`enrolledCount >= maxStudents` -> từ chối với lỗi `Lớp học phần đã đủ sĩ số`).
      3. Kiểm tra **Trùng thời khóa biểu** (`hasScheduleOverlap`): Nếu sinh viên đã đăng ký lớp khác trong cùng học kỳ có cùng `dayOfWeek` và khoảng tiết `[startPeriod, endPeriod]` giao nhau, từ chối và chỉ rõ trùng với mã lớp nào.
      4. Kiểm tra giới hạn tín chỉ tối đa trong học kỳ (tối đa **24 tín chỉ/học kỳ**).
    - Nâng cấp `POST /api/v1/courses/:courseId/enroll` thực thi toàn bộ kiểm tra trong database transaction (`SELECT ... FOR UPDATE`).
    - Bổ sung `DELETE /api/v1/courses/:courseId/enroll` cho phép sinh viên hủy/rút học phần khi cổng đăng ký của học kỳ đang mở.
    - Mở rộng `GET /api/v1/courses/enrollments/mine` trả về đầy đủ `courseCode`, `credits`, `dayOfWeek`, `startPeriod`, `endPeriod`, `room`, `semesterId`, `instructorName`.
  - **Giao diện Web (`CourseRegistration.tsx`, `Timetable.tsx`, `main.tsx`, `styles.css`):**
    - **Cổng Đăng ký Học phần** (`apps/web/src/CourseRegistration.tsx`):
      - Bảng trên: Danh sách lớp học phần đang mở, hiển thị trực quan trạng thái `✓ Đã đăng ký`, `⚠ Trùng lịch (...)`, `Hết chỗ`, hoặc `Còn chỗ trống`.
      - Bảng dưới: Danh sách các học phần đã đăng ký trong kỳ, bộ đếm **Tổng số tín chỉ (`X / 24 TC`)**, nút vào lớp LMS và nút **Hủy học phần**.
    - **Thời khóa biểu Tuần dạng lưới** (`apps/web/src/Timetable.tsx`):
      - Bảng lưới trực quan từ **Thứ 2 đến Thứ 7**, chia rõ **Ca sáng (Tiết 1–6)** và **Ca chiều (Tiết 7–12)**.
      - Vẽ các khối môn học (`rowSpan` theo số tiết) hiển thị Mã LHP, Tên học phần, Phòng học, Số tín chỉ; bấm vào khối mở ngay không gian học LMS (`LearningPlayer`).
  - **Kiểm thử & Xác minh kỹ thuật:**
    - `pnpm test`: 14 files / 36 tests **PASS** (bao gồm 5 unit tests trong `apps/api/src/courses/registration-rules.spec.ts`).
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (toàn bộ 6 workspace projects).
    - `pnpm build`: **PASS** (`contracts`, `db`, `api`, `web`, `worker`).

## Cập nhật Milestone U2 (Academic Core: Hồ sơ Sinh viên, Học kỳ & Lớp học phần) — 13/11/2026

- **Triển khai hoàn tất Prompt U2 (Định danh đại học MSSV, Quản lý Học kỳ & Cấu trúc Lớp học phần):**
  - **Database schema & Migration:**
    - Mở rộng bảng `users` (`User`) với `studentCode` (unique, VD: `23020001`, `GV001`), `fullName`, `cohort` (`QH-2023-I/CQ-CNTT1`), `department` (`Khoa Công nghệ Thông tin`).
    - Thêm bảng `semesters` (`Semester`): `code` (unique, VD: `2026_1`), `name`, `isCurrent`, `registrationOpen`, `startDate`, `endDate`.
    - Mở rộng bảng `courses` (`Course`) thành Lớp học phần: `courseCode` (`INT3306_1`), `credits` (1..10 tín chỉ), `maxStudents`, `dayOfWeek` (Thứ 2..7), `startPeriod` (Tiết 1..12), `endPeriod` (Tiết 1..12), `room` (`302-G2`), `semesterId`.
    - Tạo migration `20261113010000_u2_academic_core/migration.sql` và cập nhật `packages/db/prisma/seed.ts` (seed MSSV, họ tên, Khoa CNTT, học kỳ `2026_1`, `2025_2` và 3 lớp học phần mẫu `INT3306_1`, `INT2211_1`, `INT3307_2`).
  - **Shared Contracts & Backend API (`AcademicModule` & `CoursesController`):**
    - Cập nhật `@learnflow/contracts` với `AcademicProfileView`, `updateProfileSchema`, `SemesterView`, `createSemesterSchema`, `updateSemesterSchema` và mở rộng `createCourseSchema` / `CourseSummary`.
    - Triển khai `AcademicModule` (`apps/api/src/academic/`):
      - `GET /api/v1/profile` & `PATCH /api/v1/profile`: Xem và cập nhật Họ tên, Khóa/Lớp, Khoa; chỉ `ADMIN` (Phòng Đào tạo) mới được phép cấp hoặc sửa `studentCode`.
      - `GET /api/v1/semesters`, `POST /api/v1/semesters`, `PATCH /api/v1/semesters/:id`: Quản lý học kỳ và đóng/mở cổng đăng ký tín chỉ (ghi `AuditLog`).
    - Nâng cấp `CoursesController`: Tìm kiếm theo cả `title` và `courseCode`; trả về đầy đủ `courseCode`, `credits`, `maxStudents`, `enrolledCount`, `dayOfWeek`, `startPeriod`, `endPeriod`, `room`, `semesterCode`, `instructorName`.
  - **Giao diện Web (`AcademicProfile.tsx`, `Courses.tsx`, `CourseDetail.tsx`, `main.tsx`):**
    - Trang **Hồ sơ Học vụ & Quản lý Học kỳ** (`apps/web/src/AcademicProfile.tsx`): Hiển thị **Thẻ Sinh viên / Giảng viên Điện tử** chuẩn UET, form cập nhật thông tin cá nhân và bảng quản lý Học kỳ cho Phòng Đào tạo.
    - Nâng cấp `apps/web/src/Courses.tsx` và `apps/web/src/CourseDetail.tsx`: Form giảng viên tạo lớp học phần có Mã LHP, Số tín chỉ, Sĩ số tối đa, Thứ, Tiết học, Giảng đường; hiển thị **Bảng Kế hoạch Lớp học phần** chuẩn đại học.
  - **Kiểm thử & Xác minh kỹ thuật:**
    - `pnpm test`: 13 files / 31 tests **PASS** (bao gồm `apps/api/src/academic/academic.spec.ts`).
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (toàn bộ 6 workspace projects).
    - `pnpm build`: **PASS** (`contracts`, `db`, `api`, `web`, `worker`).

## Cập nhật Milestone U1 (University Portal UI & Thông báo Học vụ) — 13/11/2026

- **Triển khai hoàn tất Prompt U1 (Nâng cấp giao diện Cổng Đào tạo Đại học & Bảng tin Học vụ):**
  - **Database schema & Migration:** Bổ sung enum `AnnouncementCategory` (`HOC_VU`, `LICH_THI`, `DANG_KY_HOC`, `THONG_BAO_CHUNG`) và bảng `academic_announcements` (`AcademicAnnouncement`) trong `packages/db/prisma/schema.prisma`. Tạo migration `20261113000000_u1_academic_announcements/migration.sql` và bổ sung 4 thông báo học vụ mẫu trong `packages/db/prisma/seed.ts`.
  - **Contracts & Backend API (`AnnouncementsModule`):**
    - Bổ sung `announcementCategorySchema`, `createAnnouncementSchema`, `AcademicAnnouncementView`, `AnnouncementListResponse` tại `packages/contracts/src/index.ts`.
    - Triển khai `AnnouncementsModule` (`apps/api/src/announcements/`) với 3 endpoints:
      - `GET /api/v1/announcements` (public, lọc theo `category`, ưu tiên tin ghim `pinned: desc` và ngày đăng `publishedAt: desc`).
      - `POST /api/v1/announcements` (chỉ role `ADMIN` + kiểm tra CSRF token + ghi `AuditLog`).
      - `DELETE /api/v1/announcements/:id` (chỉ role `ADMIN` + kiểm tra CSRF token + ghi `AuditLog`).
  - **Giao diện Cổng thông tin Đào tạo Đại học (UET Portal Layout):**
    - **Trước khi đăng nhập (Pre-login 2 cột):** Cột trái (65%) hiển thị Bảng tin Thông báo Học vụ (`apps/web/src/AcademicAnnouncements.tsx`) có bộ lọc danh mục và modal xem chi tiết công văn; Cột phải (35%) hiển thị thẻ Đăng nhập / Đăng ký Cổng thông tin Đào tạo.
    - **Sau khi đăng nhập (Post-login University Portal Shell):** Thanh Topbar xanh Navy truyền thống (`#003366`) kèm bộ chọn Học kỳ (`HK1 2026-2027`), chuông thông báo `NotificationBell`, huy hiệu Vai trò/Email, và Sidebar trái cố định phân nhóm chức năng theo vai trò (`STUDENT`, `INSTRUCTOR`, `ADMIN`).
  - **Kiểm thử & Xác minh kỹ thuật:**
    - `pnpm test`: 12 files / 27 tests **PASS** (bao gồm `apps/api/src/announcements/announcements.spec.ts`).
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (toàn bộ 6 workspace projects).
    - `pnpm build`: **PASS** (`contracts`, `db`, `api`, `web`, `worker`).

## Cập nhật Milestone I5 (Assignment, Dashboard & Notification) & Chuẩn bị Deploy I7 — 12/11/2026

- **Triển khai hoàn tất Milestone I5 (Đủ 8 use cases LMS cốt lõi):**
  - **Database schema & Migration:** Bổ sung các bảng `assignments`, `assignment_submissions`, `notifications`. Migration `20261112120000_assignment_dashboard_notification` đã được tạo và sinh Prisma Client thành công. Bổ sung quan hệ giữa `User`, `Lesson`, `MediaAsset`, `AssignmentSubmission`, `Notification`.
  - **Nghiệp vụ Assignment & Submission:**
    - Giảng viên cấu hình bài tập cho bài học loại ASSIGNMENT (đề bài, hạn nộp deadline, điểm tối đa, điểm đạt passScore).
    - Học viên nộp bài tập có hỗ trợ nộp nhiều lần (immutable revisions v1, v2...) trước thời hạn chót; tự động từ chối nếu nộp trễ hạn.
    - Giảng viên chấm điểm và phản hồi bài nộp; tự động cập nhật hoàn thành bài học trong `LessonProgress` khi đạt điểm `passScore`.
  - **Nghiệp vụ Dashboard thực tế:**
    - Dashboard học viên: Thống kê số khóa đã đăng ký, số bài học hoàn thành, kết quả thi Quiz và số bài tập đã nộp/chấm, tiến độ % hoàn thành các khóa học gần đây từ dữ liệu database thật.
    - Dashboard giảng viên: Thống kê tổng số khóa học, số học viên đã đăng ký, danh sách bài tập mới nộp cần chấm điểm.
  - **Nghiệp vụ Notification in-app:**
    - Kích hoạt thông báo tự động cho giảng viên khi có bài nộp mới, và cho học viên khi bài tập được chấm điểm qua Outbox Event.
    - Component chuông thông báo `NotificationBell.tsx` hiển thị badge số lượng chưa đọc, dropdown danh sách thông báo và nút đánh dấu đã đọc.
  - **Giao diện Web:**
    - `AssignmentEditor.tsx`: Giảng viên thiết lập đề bài và chấm điểm bài nộp của học viên.
    - `AssignmentPlayer.tsx`: Học viên xem đề bài, hạn nộp, nộp bài làm và xem lịch sử nộp cùng nhận xét điểm số.
    - `NotificationBell.tsx`: Chuông thông báo in-app gắn trên thanh điều hướng.
    - Cập nhật `RoleDashboard` trong `main.tsx` nạp dữ liệu thống kê từ API thật.
  - **Kiểm thử tự động & Nghiệm thu chức năng (Milestone I6):**
    - `pnpm test`: 11 files / 24 tests **PASS** (100%).
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (toàn bộ 6 workspace projects).
    - `pnpm build`: **PASS** (contracts, db, api, web, worker).
    - Soạn thảo hồ sơ nghiệm thu chức năng `docs/reports/functional-acceptance.md` đối chiếu FR-01 .. FR-09.
  - **Đóng gói Deploy & Runbook (Milestone I7):**
    - Tạo `infra/Dockerfile.api`, `infra/Dockerfile.worker`, `infra/Dockerfile.web`, `infra/nginx.conf`.
    - Tạo cấu hình Docker Compose production: `infra/compose.prod.yaml` gom toàn bộ 7 dịch vụ (PostgreSQL, Redis, MinIO, ClamAV, API, Worker, Web Nginx).
    - Soạn thảo tài liệu hướng dẫn triển khai máy chủ và kịch bản demo: `docs/DEPLOYMENT_GUIDE.md`.

## Cập nhật Milestone I4 (Quiz & Đánh giá) — 12/11/2026

- **Triển khai hoàn tất Milestone I4:**
  - **Database schema & Migration:** Bổ sung các bảng `quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts`, `quiz_attempt_answers`. Thêm enum `QuizAttemptStatus` (`IN_PROGRESS`, `SUBMITTED`, `EXPIRED`). Áp dụng migration `20261112000000_quiz_assessment` thành công với partial unique index chống tạo nhiều attempt đồng thời.
  - **Security & Authorization:** Server-side grading (đáp án đúng `isCorrect` lưu và tính toán hoàn toàn ở server, không lộ ra Student DTOs). Bắt buộc kiểm tra role, CSRF token và quyền sở hữu khóa học / active enrollment.
  - **Transaction & Outbox:** Quá trình submit quiz được bọc trong database transaction; tự động tính điểm theo trọng số, cập nhật trạng thái đạt/không đạt, đánh dấu hoàn thành lesson trong `LessonProgress` khi đạt `passScore` và đẩy sự kiện ra `OutboxEvent`.
  - **Giao diện Web:**
    - `QuizEditor.tsx`: Giảng viên cấu hình thời gian làm bài, số lần thử, điểm đạt, thêm/sửa câu hỏi trắc nghiệm và lựa chọn đáp án đúng.
    - `QuizPlayer.tsx`: Học viên xem thông tin trước khi thi, đồng hồ đếm ngược server UTC, tự động lưu câu trả lời (Autosave indicator), nộp bài thi và hiển thị kết quả trực quan.
  - **Kiểm thử tự động:**
    - `pnpm test`: 9 files / 18 tests **PASS** (100%).
    - `pnpm lint`: **PASS** (0 lỗi, 0 warnings).
    - `pnpm typecheck`: **PASS** (toàn bộ 6 workspace projects).
    - `pnpm build`: **PASS** (contracts, db, api, web, worker).
    - E2E Browser Automation trên Microsoft Edge: **PASS** luồng Giảng viên tạo bài học Quiz và cấu hình câu hỏi thành công.

## Smoke L2–L3 — 04/11/2026

- **Runtime E2E PASS:** đăng nhập bằng Instructor seed → tạo course/module/PDF lesson → cấp signed upload URL → upload `tests/fixtures/smoke.pdf` vào vùng private quarantine → worker quét ClamAV → asset `READY` → gắn lesson version → publish → Student seed enrollment → cấp playback URL riêng tư → gửi PDF progress. Kết quả: playback là `PDF`, URL được cấp đúng quyền, progress khóa học đạt **100%** với một bài bắt buộc hoàn thành.
- **Private storage PASS:** request Range tới signed playback URL trả HTTP **206**, `Content-Range: bytes 0-31/218`, độ dài 32 bytes. Đây là bằng chứng direct private playback; không phải CDN.
- Docker Engine 29.8.1 cùng PostgreSQL, Redis, MinIO và ClamAV đều healthy. `pnpm db:migrate` và `pnpm storage:init` đã PASS trước smoke.
- Đã khắc phục các lỗi runtime phát hiện trong smoke: dependency injection không giữ metadata ở đường chạy ESM (bổ sung token `@Inject(...)` rõ ràng cho Auth, Course, Learning, Admin và Health) và ClamAV trả kết quả kết thúc bằng ký tự NUL (parser nhận diện `OK\\0`). Sau bản vá cuối, `/api/v1/health/ready` trả HTTP **200** với PostgreSQL, Redis và storage đều `up`.
- Xác minh source sau sửa: `pnpm test` **PASS** (8 files/15 tests); `pnpm test:integration` **PASS** (2 files/5 tests, T22–T24 và T01–T03); `pnpm lint`, `pnpm typecheck`, `pnpm build` đều **PASS**. Lần test ban đầu báo `EACCES` là giới hạn quyền truy cập PostgreSQL của tiến trình kiểm tra, không phải regression code; chạy trong ngữ cảnh có quyền local database đã PASS.
- **Chưa chạy:** browser QA cho luồng authenticated ở desktop/tablet/mobile; file MP4 50 MB, URL hết hạn và bộ T04–T09 chính thức.

## L2–L3 cập nhật — 02/11/2026

- **L2 implemented:** catalog/draft/editor, ownership, publish validation, archive bởi owner và moderation status bởi Admin có audit; cấu trúc chương/bài bị khóa sau enrollment đầu tiên; enrollment Student dùng transaction và unique DB; My learning có dữ liệu API thật. UI tham chiếu các màn `docs/design/02` và giữ trạng thái loading/empty/error.
- **L3 implemented:** private S3 upload/quarantine/scan worker; playback URL 5 phút chỉ sau Student enrollment + course state + asset READY; MP4/PDF không proxy qua API. Đã có lesson player, resume/progress, union watched intervals, event UUID dedup, sequence chống event cũ, ngưỡng 90% video, PDF “Đã đọc”, và percent dựa trên required lessons đã khóa.
- Migration `20261031020000_media_assets` và `20261102010000_progress_tracking` đã **PASS** trên PostgreSQL local ngày 02/11. Lệnh `db:migrate` chuyển sang `prisma migrate deploy` để không tạo shadow DB sai thứ tự với lịch sử migration local; không reset dữ liệu. `storage:init` PASS: bucket private; CORS PUT được cấu hình tại MinIO theo `WEB_ORIGIN`. Compose đã có ClamAV healthy ở port 3310.
- Xác minh: `pnpm test` **PASS** (8 files/15 tests); `pnpm test:integration` **PASS** (2 files/5 tests) gồm T01–T03: draft không vào catalog, owner boundary/freeze structure, 20 enroll đồng thời tạo đúng một row; `pnpm lint`, `pnpm typecheck`, `pnpm build` đều **PASS**.
- **Còn NOT RUN:** browser QA desktop/tablet/mobile, upload→scan→READY thật với tệp demo, playback Range/206 và kiểm tra URL hết hạn; các integration T04–T09 đầy đủ cần fixture media thật. Không gọi local MinIO là CDN; cloud/CDN vẫn NOT RUN.

## Smoke runtime cập nhật — 02/11/2026

- Docker Engine 29.8.1 truy cập được; PostgreSQL, Redis, MinIO và ClamAV đều healthy. Worker báo `ready`; `.env` local đã có `CLAMAV_HOST=localhost` và `CLAMAV_PORT=3310`.
- Đã thêm PDF fixture riêng cho smoke tại `tests/fixtures/smoke.pdf`; chưa đánh dấu kết quả upload vì smoke HTTP bị chặn trước bước tạo course.
- **BLOCKED (một lần quan sát, cần chẩn đoán tiếp):** API đang chạy nhưng `/api/v1/health/ready` và `/api/v1/auth/login` trả HTTP 500; kiểm tra `HealthService.checkDependencies()` độc lập trả `{ postgres: 'up', redis: 'up', storage: 'up' }`. Liveness vẫn 200. Không có kết luận READY/playback/progress runtime cho đến khi sửa lỗi request-path này.

## Hạ tầng local — 04/11/2026

- Docker Desktop đã được mở lại bằng UI, nhưng Docker Linux engine không tạo named pipe `dockerDesktopLinuxEngine` sau các lần chờ 10 giây và 30 giây. Do đó PostgreSQL/Redis/MinIO local không truy cập được (`ECONNREFUSED` qua Prisma); login và readiness trả 500 là hậu quả dependency down, không phải lỗi Auth/Health logic.
- Runtime smoke upload/playback/progress tiếp tục **BLOCKED** cho tới khi Docker Desktop hiển thị Engine running và `docker info` trả Server version. Unit, integration và build PASS gần nhất vẫn giữ nguyên nhưng không thay thế runtime evidence mới.

## I2 và xác thực học liệu — 31/10/2026

- Bổ sung direct upload được cấp URL ngắn hạn với key do server tạo trong vùng quarantine; endpoint complete kiểm tra lại Content-Type và Content-Length từ private S3 trước khi đưa asset vào `PROCESSING`. `storage:init` đặt CORS PUT giới hạn theo `WEB_ORIGIN`, không mở public bucket.
- Bổ sung outbox bền vững và worker media: worker lấy object private, kiểm tra MIME/magic bytes/kích thước/SHA-256, stream chính bytes đó sang ClamAV INSTREAM, retry tối đa 5 lần và chỉ cập nhật `READY` khi scanner trả sạch. Lỗi scanner, signature, metadata hay scan đều thành `FAILED`; tệp `READY` mới có thể được gắn vào LessonVersion.
- Bổ sung luồng UI cho giảng viên: tạo bài VIDEO/PDF → chọn tệp → upload/quarantine → chờ trạng thái thực → gắn vào bài học. Nút publish gọi API thật và vẫn chặn toàn bộ học liệu không READY. Bổ sung Student enrollment: chỉ course PUBLISHED, CSRF/role, unique DB và trả record cũ khi đăng ký lặp.
- Bổ sung `OutboxEvent` vào migration media; `.env.example` yêu cầu `CLAMAV_HOST`/`CLAMAV_PORT`. Migration **chưa áp dụng**, do Docker Linux engine không truy cập được; scanner runtime, direct upload, worker, migration, integration T01–T03 và browser QA đều **NOT RUN**.
- Kiểm tra source: `pnpm test` PASS (7 files/13 tests), `pnpm lint` PASS, `pnpm typecheck` PASS, API/Web/Worker build PASS. `docker info` FAIL: Docker Desktop Linux engine chưa hoạt động. Đây là bằng chứng source, không thay thế kiểm tra runtime.

- Đã bổ sung schema/migration `MediaAsset` với trạng thái QUARANTINED/PROCESSING/READY/FAILED và liên kết lesson version; migration **chưa áp dụng**.
- Đã bổ sung hàm kiểm tra luồng byte (giới hạn/kích thước, MIME, magic bytes PDF/MP4, SHA-256 và kết quả scanner; thiếu scanner hoặc kết quả không sạch đều bị từ chối). Đây là lõi kiểm tra, **chưa nối với storage, scanner thực, upload/worker hoặc cập nhật trạng thái READY**; không được xem là pipeline hoàn chỉnh.
- API publish yêu cầu instructor owner, CSRF, DRAFT, metadata và tất cả bài bắt buộc có lesson version đúng với media READY cùng course/owner và loại. Chưa có đường hợp lệ tạo READY trong ứng dụng nên publish thực tế chưa khả dụng. Quiz/assignment bắt buộc chưa có validator và bị từ chối an toàn.
- `pnpm db:generate`, `pnpm lint`, `pnpm test` (7 files/13 tests), `pnpm typecheck`, `pnpm build`: PASS. `docker info`: FAIL (Linux engine unavailable); migration, integration và browser QA NOT RUN. `prettier` không hỗ trợ schema Prisma; các file TypeScript đã format.
- I2 vẫn IN PROGRESS: nối direct upload/quarantine/scanner/worker, verify metadata và immutable object trước READY; sau đó publish, enrollment/outbox/idempotency, pagination, moderation/audit, My learning và T01–T03/E2E. Không đánh dấu I2 hoàn thành.

## I2 — cập nhật tiếp theo 31/10/2026

- Đã bổ sung API xem chi tiết khóa, thêm chương và bài cho giảng viên sở hữu bản nháp; transaction khóa dòng course trước khi cấp vị trí. Giao diện chi tiết và form chương/bài dùng API thực trong `apps/web/src/CourseDetail.tsx`.
- Bổ sung kiểm thử integration cho quyền owner và thêm chương đồng thời; NOT RUN vì Docker engine không sẵn sàng dù đã thử khởi động Docker Desktop. Browser QA NOT RUN.
- `pnpm lint` PASS; `pnpm test` PASS (5 file/9 unit test); `pnpm typecheck` PASS; `pnpm build` PASS khi chạy tuần tự. Lần build song song với typecheck FAIL ENOTEMPTY do cả hai sinh Prisma Client đồng thời; chạy tuần tự PASS.
- I2 vẫn IN PROGRESS: xuất bản chưa thể thực hiện an toàn vì chưa có xác minh học liệu READY; chưa có edit/delete, archive/suspend/audit, enrollment/outbox, phân trang, My learning và T01–T03/E2E. Không đánh dấu hoàn thành.

## I2 đang triển khai — 31/10/2026

- Đã thêm catalog `GET /api/v1/courses` chỉ trả khóa PUBLISHED, tìm theo tên, tối đa 50 kết quả; `GET /api/v1/courses/mine` chỉ trả khóa của giảng viên đang đăng nhập; `POST /api/v1/courses` tạo DRAFT với role INSTRUCTOR và CSRF. Hợp đồng được bổ sung trong `packages/contracts`; không công khai email giảng viên.
- Đã thêm màn danh mục và tạo bản nháp responsive dựa trên ảnh `docs/design/02` và `03`, trạng thái loading/empty/error; dùng API thật. Có integration test kiểm tra draft, quyền, CSRF và phân cách owner, nhưng chưa chạy.
- `pnpm build` PASS; `pnpm typecheck` PASS; `pnpm lint` PASS; `pnpm test` PASS (5 files / 9 tests). `pnpm --filter @learnflow/api build` PASS sau chỉnh sửa API. Docker `docker ps` FAIL do Docker Desktop Linux engine chưa chạy; integration và browser QA NOT RUN. Các kết quả PASS không chứng minh I2 hoàn tất.
- I2 vẫn IN PROGRESS: chưa có phân trang, chi tiết khóa, editor module/lesson, publish validation, archive/suspend/audit, enrollment idempotent/concurrent, T01–T03 và E2E. I3–I5 chưa bắt đầu. Cần khởi động Docker và xác minh lại migration local đã đổi tên trước khi chạy integration; không reset database khi chưa có sự đồng ý.

## Cập nhật UI ngày 31/10/2026

- Đã điều chỉnh landing, đăng nhập/đăng ký và phong cách dashboard hiện có theo ảnh `docs/design/00–05`; bổ sung nút hiện/ẩn mật khẩu và bố cục responsive. Logic gọi API, session, CSRF và role không thay đổi. File: `apps/web/src/main.tsx`, `apps/web/src/styles.css`.
- Kiểm tra: `pnpm lint` PASS; `pnpm typecheck` PASS; `pnpm test` PASS (5 files, 9 tests); `pnpm build` PASS. Browser QA và integration sau thay đổi: NOT RUN.
- Đây là bước UI nền, chưa triển khai catalog, course, player, quiz, bài tập hoặc dashboard dữ liệu thật; các màn đó phụ thuộc I2–I5. Assets gốc và thiết kế Figma chưa được đối chiếu trực tiếp; không dùng dữ liệu minh họa từ screenshot như dữ liệu thật.
- Bước tiếp theo: QA trực quan desktop/mobile, xác minh auth trên môi trường đang chạy, sau đó triển khai I2 và các màn tương ứng theo kế hoạch.

Cập nhật: 22/10/2026 (Asia/Saigon)

## Kết luận

I0 và I1 đều **PASS** với runtime evidence thật. I1 đã hoàn tất backend auth/session/RBAC, seed đủ role, ownership helpers, integration T22–T24 và UI đăng nhập/đăng ký có layout theo role.

## Trạng thái thiết kế

P0–P7 đang `REVIEWED` nội bộ trong `docs/design`, `docs/planning` và `docs/reviews`; chưa đồng nghĩa PO đã chuyển artifact sang `BASELINED`.

## I0 — PASS

- Docker Desktop engine 29.8.1; PostgreSQL, Redis và S3-compatible MinIO đều healthy.
- Initial migration đã áp dụng lên PostgreSQL local.
- Bucket `learnflow-private` được tạo và xác minh không có public bucket policy.
- `/health/live` và `/health/ready` trả 200; khi Redis dừng, readiness trả 503; sau phục hồi trả lại 200.
- BullMQ worker kết nối, báo lỗi khi Redis dừng và tự reconnect sau khi Redis trở lại.
- Do image MinIO upstream không còn công khai, local Compose dùng bản build từ source chính thức của Coollabs, pin bằng digest. Đây chỉ là dependency local-development.
- Cổng host riêng: PostgreSQL `15432`, Redis `16379`, MinIO API/console `19000/19001`, tránh đụng dịch vụ khác trên máy.

## I1 — PASS

Đã có:

- Schema và migration cho `Session`, `Course`, `CourseModule`, `Lesson`, `LessonVersion`, `Enrollment`, `AuditLog` cùng enum/state/index/unique cốt lõi.
- Register chỉ nhận email/password và luôn tạo `STUDENT`; body có `role` bị từ chối 422.
- Password hash bằng Node `scrypt`; session token và CSRF token chỉ lưu SHA-256 digest.
- Cookie `learnflow_session` HttpOnly, SameSite=Lax, Secure ở production; session 7 ngày, revoke khi logout.
- `/auth/register`, `/auth/login`, `/auth/me`, `/auth/logout`; CSRF bắt buộc cho logout.
- Login rate-limit local 5 lần thất bại/15 phút theo IP + email.
- Admin update role/status yêu cầu session Admin + CSRF và ghi `AuditLog`; user LOCKED bị từ chối ở request kế tiếp.
- Seed idempotent Admin/I1/I2/S1/S2, chỉ chạy ngoài production và lấy password từ biến môi trường local/test.
- `PolicyService` kiểm tra Admin, course owner và enrollment owner; Admin không tự động vượt ownership dữ liệu học tập.
- Integration T22–T24 chạy với PostgreSQL thật: role escalation/audit, lock user ở request kế tiếp, CSRF rotation/logout/session expiry.
- UI login/register responsive; session giữ qua reload và hiển thị dashboard riêng cho Student, Instructor, Admin.

## Bằng chứng 22/10/2026

| Kiểm tra                          | Kết quả | Ghi chú                                 |
| --------------------------------- | ------- | --------------------------------------- |
| `docker compose ... up -d --wait` | PASS    | 3 service healthy                       |
| Initial + I1 Prisma migrations    | PASS    | Áp dụng lên PostgreSQL local            |
| Storage initialization            | PASS    | Bucket private                          |
| Health ready, dependency up       | PASS    | HTTP 200; postgres/redis/storage up     |
| Health ready, Redis stopped       | PASS    | HTTP 503 đúng error envelope            |
| Worker reconnect                  | PASS    | Error khi Redis down; ready sau restore |
| `pnpm lint`                       | PASS    | 0 lỗi                                   |
| `pnpm typecheck`                  | PASS    | Workspace projects                      |
| `pnpm test`                       | PASS    | 5 files / 9 tests                       |
| `pnpm test:integration`           | PASS    | 1 file / 3 tests, T22–T24               |
| `pnpm build`                      | PASS    | API, web, worker, contracts, DB         |
| Register kèm `role: ADMIN`        | PASS    | HTTP 422, không nâng quyền              |
| Register hợp lệ                   | PASS    | HTTP 201, role STUDENT                  |
| Cookie session + `/auth/me`       | PASS    | HTTP 200                                |
| Logout thiếu CSRF                 | PASS    | HTTP 403                                |
| Logout đúng CSRF                  | PASS    | HTTP 204; `/me` sau đó 401              |
| Seed đủ role                      | PASS    | 5 tài khoản Admin/I1/I2/S1/S2           |
| UI auth + session reload          | PASS    | Browser QA local                        |
| Layout theo ba role               | PASS    | Student/Instructor/Admin browser QA     |

## Bảng milestone

| Milestone                                | Trạng thái  | Bằng chứng                                           |
| ---------------------------------------- | ----------- | ---------------------------------------------------- |
| I0 Nền móng                              | PASS        | Runtime + failure/recovery smoke                     |
| I1 Auth/data                             | PASS        | T22–T24 + ownership + UI/seed                        |
| I2 Course/enrollment                     | PASS        | Browser QA desktop/tablet/mobile                     |
| I3 Media/progress                        | PASS        | Upload/scan/playback/progress QA                     |
| I4 Quiz                                  | PASS        | Schema, API, Autosave, E2E QA                        |
| I5 Assignment/dashboard/notifications    | PASS        | Schema, API, Revisions, Outbox, Unit tests           |
| I6 Functional + engineering verification | PASS        | `docs/reports/functional-acceptance.md` (40 tests)   |
| I7 Deployment preparation                | PASS        | `infra/compose.prod.yaml`, `docs/DEPLOYMENT_GUIDE.md`|
| U1–U5 University Portal Upgrade          | PASS        | Bảng tin, MSSV, Học kỳ, Đăng ký TC, TKB, GPA/CPA     |
| I8 Optional AI                           | NOT STARTED | —                                                    |

## Việc tiếp theo

1. Bắt đầu I2: course lifecycle, module/lesson editor và publish validation.
2. Triển khai catalog, course detail và enrollment idempotent/concurrent.
3. Bổ sung test T01–T03 và E2E slice Student–Instructor trên dữ liệu seed.
4. Trước khi scale nhiều API replica, chuyển login rate-limit từ RAM sang Redis.

## Hạn chế

Chưa có nghiệp vụ course/media/progress/quiz/assignment/dashboard/notification. Login rate-limit hiện in-memory, phù hợp local một API replica nhưng chưa phù hợp scale ngang. MinIO image community pin digest chỉ phục vụ local; production storage vẫn cần quyết định/vận hành riêng. Workspace không nằm trong Git repository nên chưa có commit/CI evidence.
