# Công việc tiếp theo — LearnFlow

## Mục tiêu gần nhất

Hoàn thiện chất lượng L2–L3 đã triển khai, sau đó phát triển I4 (Quiz) và chuẩn bị phạm vi I5. Không mở rộng sang production trước khi các luồng local được kiểm thử đầy đủ.

## 1. Hoàn thiện QA L2–L3

- [ ] QA giao diện sau đăng nhập ở desktop, tablet và mobile cho ba vai trò Student, Instructor và Admin.
- [ ] Kiểm tra catalog, tạo/chỉnh course, module/lesson editor, enrollment, My Learning và lesson player với API thật.
- [ ] Kiểm tra các trạng thái loading, empty, lỗi API, không đủ quyền, asset đang quét và asset scan thất bại.
- [ ] Kiểm thử PDF và MP4; xác minh giới hạn tệp, MIME/magic bytes, upload lỗi và ClamAV từ chối tệp không sạch.
- [ ] Kiểm tra signed playback URL hết hạn, HTTP Range/206 và chặn playback khi Student chưa enrollment hoặc course không PUBLISHED.

**Tiêu chí hoàn thành:** có kết quả QA ghi nhận, không có lỗi chặn demo local và các quyền truy cập học liệu được xác nhận đúng.

## 2. Hoàn thiện kiểm thử L3

- [ ] Bổ sung các test T04–T09 còn thiếu cho media, playback và progress.
- [ ] Tạo E2E tự động cho luồng Instructor upload → scan READY → publish → Student enroll → playback → cập nhật progress.
- [ ] Kiểm tra retry/idempotency của outbox worker và progress event UUID/sequence.
- [ ] Chạy lại toàn bộ: unit test, integration test, lint, typecheck và build sau mỗi thay đổi.

**Tiêu chí hoàn thành:** toàn bộ test L2–L3 được chạy với PostgreSQL/Redis/MinIO/ClamAV local và PASS.

## 3. Triển khai I4 — Quiz và đánh giá (Hoàn thành 12/11/2026)

- [x] Chốt mô hình dữ liệu: quiz, câu hỏi, lựa chọn, đáp án, điểm đạt, attempt và trạng thái nộp.
- [x] Tạo migration và API quản lý quiz cho Instructor sở hữu course.
- [x] Áp dụng enrollment, ownership, CSRF và RBAC cho các endpoint quiz.
- [x] Xây giao diện tạo quiz/chỉnh sửa quiz cho Instructor theo UI hiện có.
- [x] Xây giao diện làm bài, nộp bài và xem kết quả cho Student.
- [x] Thêm chấm điểm, giới hạn attempt (nếu yêu cầu) và cập nhật tiến độ học.
- [x] Viết unit, integration và smoke test cho quyền truy cập, scoring và attempts.

**Tiêu chí hoàn thành:** PASS. Instructor tạo được quiz thuộc course của mình; Student đã enrollment làm, nộp bài và nhận kết quả bằng dữ liệu thật; unit test và E2E browser automation PASS.

## 4. Triển khai I5 — Bài tập, Dashboard và Thông báo (Hoàn thành 12/11/2026)

- [x] Chốt phạm vi Assignment, submission, grading, dashboard và notification cho MVP.
- [x] Thiết kế schema/API cho assignment, submission revision và in-app notification.
- [x] Tạo migration database cho Assignment, Submission, Notification (`20261112120000_assignment_dashboard_notification`).
- [x] Backend API: CRUD Assignment, nộp bài revision (gắn file media), chấm điểm và feedback của Giảng viên.
- [x] Backend API: Thống kê Dashboard học viên / giảng viên từ dữ liệu thật.
- [x] Backend API: In-app notifications qua Outbox Event.
- [x] Frontend Web UI: Giao diện tạo/chấm Assignment cho Giảng viên, nộp bài cho Học viên, chuông thông báo và Dashboard thật.
- [x] Unit tests cho nghiệp vụ Assignment, Submission & Dashboard (`pnpm test` 11 files / 24 tests PASS).

**Tiêu chí hoàn thành:** PASS. Đủ 8 use case cốt lõi LMS (FR-01..08); học viên nộp bài được chấm điểm thật, nhận thông báo in-app; dashboard phản ánh số liệu thật.

## 5. Củng cố vận hành và demo (I6 & I7 — Đã đóng gói)

- [x] Hồ sơ nghiệm thu chức năng: `docs/reports/functional-acceptance.md`.
- [x] Đóng gói Docker Production (`infra/Dockerfile.*`, `infra/compose.prod.yaml`, `.env.production`).
- [x] Hoàn thiện hướng dẫn deploy và kịch bản demo: `docs/DEPLOYMENT_GUIDE.md`.
- [ ] Chuyển login rate limit từ bộ nhớ sang Redis trước khi chạy nhiều API instance.

## 6. Mở rộng nâng cấp Cổng Đào tạo Đại học (University Portal U1–U5 — Hoàn thành 13/11/2026)

- [x] **Prompt U1:** Giao diện Cổng thông tin Đào tạo Đại học (UET Portal Layout: 2 cột Pre-login + Left Sidebar/Topbar Post-login) & Bảng tin Học vụ (`AnnouncementsModule`, `AcademicAnnouncements.tsx`).
- [x] **Prompt U2:** Hồ sơ Sinh viên/Giảng viên điện tử (`studentCode` MSSV, Khoa, Khóa), Quản lý Học kỳ (`Semester`) & Cấu trúc Lớp học phần có Mã LHP, Số tín chỉ, Thứ/Tiết/Phòng (`AcademicModule`, `AcademicProfile.tsx`).
- [x] **Prompt U3:** Cổng Đăng ký Học phần kiểm tra sĩ số, chặn trùng tiết học (`hasScheduleOverlap`), giới hạn 24 tín chỉ/kỳ & Thời khóa biểu Tuần dạng lưới Thứ 2–Thứ 7, Tiết 1–12 (`CourseRegistration.tsx`, `Timetable.tsx`).
- [x] **Prompt U4:** Sổ điểm Lớp học phần cho Giảng viên & Bảng điểm Cá nhân Sinh viên tự động tổng hợp `10% Chuyên cần + 30% Assignment + 60% Quiz`, quy đổi Điểm chữ (`A+..F`), Hệ 4 và CPA tích lũy (`GradebookModule`, `StudentTranscript.tsx`, `CourseGradebook.tsx`).
- [x] **Prompt U5:** Kiểm thử tự động toàn diện (15 test suites / 40 unit tests PASS 100%) và cập nhật hồ sơ nghiệm thu (`docs/reports/functional-acceptance.md`, `docs/DEPLOYMENT_GUIDE.md`).

Tài liệu thiết kế chuỗi Prompt lưu tại: `docs/UNIVERSITY_PORTAL_PROMPTS.md`.
