# 01. Quy trình Phát triển Phần mềm (SDLC) & Kế hoạch Triển khai

Tài liệu này mô tả vòng đời phát triển phần mềm (Software Development Life Cycle), quy chuẩn kỹ thuật, lộ trình bàn giao theo từng mốc (Milestones) và kế hoạch quản trị rủi ro của dự án **LearnFlow University Web Portal & LMS**.

---

## 1. Mô hình Vòng đời Phát triển (Iterative & Incremental SDLC)

Dự án áp dụng mô hình **Phát triển Lặp và Tăng trưởng (Iterative & Incremental)** kết hợp kiểm thử tự động (CI Gate) ở cuối mỗi mốc bàn giao:

```mermaid
flowchart LR
    A["1. Phân tích & Đặc tả (SRS)"] --> B["2. Thiết kế Hệ thống (SDD & Schema)"]
    B --> C["3. Cài đặt (Contracts -> API -> Web -> Worker)"]
    C --> D["4. Kiểm thử Tự động (Lint, Typecheck, Unit, E2E)"]
    D --> E["5. Di trú CSDL & Seed Dữ liệu Thật"]
    E --> F["6. Nghiệm thu & Vận hành"]
```

### Quy tắc Cổng chất lượng (Definition of Done)
Mọi mốc phát triển chỉ được coi là hoàn tất khi vượt qua đồng thời:
1. `pnpm lint` (`eslint . --max-warnings=0`) — 0 cảnh báo, 0 lỗi.
2. `pnpm typecheck` — kiểm tra kiểu nghiêm ngặt toàn bộ 5 gói monorepo (`contracts`, `db`, `api`, `web`, `worker`).
3. `pnpm test` — 100% bộ kiểm thử đơn vị (Vitest) PASS.
4. `pnpm build` — biên dịch sạch toàn bộ backend NestJS, frontend Vite và worker.
5. `pnpm db:migrate && pnpm db:seed` — áp dụng migration trên PostgreSQL sạch không lỗi và đồng bộ dữ liệu mẫu + học liệu S3.

---

## 2. Lộ trình Bàn giao & Trạng thái Các Mốc (Milestones)

| Giai đoạn | Tên mốc | Phạm vi bàn giao chính | Trạng thái |
| :--- | :--- | :--- | :--- |
| **Core LMS (I0–I6)** | Nền tảng LMS & Bảo mật | Monorepo pnpm, Docker Compose (PostgreSQL 17, Redis 8, MinIO, ClamAV), Auth HttpOnly Cookie + CSRF Double-Submit, Quản lý khóa học, Tải học liệu cách ly & quét virus, Theo dõi tiến độ Video/PDF, Quiz, Assignment, Dashboard & Notifications. | Hoàn thành |
| **U1 – U3** | Cổng Thông tin Đại học | Giao diện Cổng đào tạo Đại học (UET Portal), Bảng tin Phòng Đào tạo, Hồ sơ MSSV & Quản lý Học kỳ, Đăng ký Học phần theo tín chỉ (khóa bi quan `FOR UPDATE`, giới hạn 24 TC, chống trùng lịch) & Thời khóa biểu Tuần. | Hoàn thành |
| **U4 – U6** | Bảng điểm, Học phí VietQR & CTĐT CN8 | Sổ điểm & Bảng điểm GPA/CPA (hệ 10, hệ 4, điểm chữ `A+..F`), Hóa đơn học phí theo tín chỉ & Thanh toán VietQR tự động, Cây Chương trình Đào tạo khung CN8 - UET (28 môn) & kiểm tra môn học tiên quyết. | Hoàn thành |
| **U7** | Hạ tầng Phân tán, HLS ABR & Chống gian lận | Băm video HLS Adaptive Bitrate (`FFmpeg` 1080p/720p/360p), Phòng thi Quiz 1 chiều (không quay lại câu trước, giám sát chuyển tab/fullscreen/tự động thu bài), Redis Distributed Rate-Limiter & Realtime SSE + Pub/Sub. | Hoàn thành |
| **U8** | Không gian Môn học UET Courses | Bố cục 2 cột chuẩn Canvas LMS của UET (Left Panel 16 đề mục, `Recent Announcements`, Accordion `Nội dung 1..3`, `Discussions`, `People`, `Files`, `Syllabus`, `Outcomes CLO`, `Collaborations`, `Class Notebook`, `Convert GIFT Moodle / QTI 2.1`). | Hoàn thành |
| **U9 & Hậu kiểm** | Quản trị, Điểm danh, Học liệu PDF & Reset Quiz | Phân quyền `ADMIN > INSTRUCTOR`, Quản lý sinh viên trong lớp (thêm bằng Email/Gmail, xóa khỏi lớp), Hệ thống Điểm danh `Roll Call Attendance` đồng bộ Sổ điểm, Tự động tải & đồng bộ học liệu PDF Đại học mở lên MinIO S3 cho mọi lớp, Gỡ bỏ hoàn toàn AI RAG, Font tự lưu trữ **Be Vietnam Pro** (offline), và tính năng **Admin/Giảng viên Reset lượt làm bài Quiz**. | Hoàn thành |

---

## 3. Quản trị Rủi ro Kỹ thuật

| Rủi ro | Mức độ | Biện pháp giảm thiểu đã triển khai |
| :--- | :--- | :--- |
| **Tranh chấp chỉ tiêu khi đăng ký tín chỉ (Race Condition)** | Cao | Sử dụng Transaction PostgreSQL kết hợp khóa bi quan `SELECT ... FOR UPDATE` trên bản ghi lớp học phần trước khi đếm sĩ số. |
| **Tệp học liệu độc hại hoặc giả mạo MIME** | Cao | Tải thẳng lên vùng `quarantine/` trên MinIO bằng Presigned URL; Worker kiểm tra magic bytes + quét ClamAV trước khi chuyển `READY`. |
| **Rò rỉ phiên đăng nhập (XSS / CSRF)** | Cao | Lưu session token dạng `HttpOnly; SameSite=Lax`, chỉ lưu băm SHA-256 trong DB; mọi thao tác ghi bắt buộc đối chiếu `X-CSRF-Token`. |
| **Gian lận khi thi trực tuyến** | Trung bình | Trộn đề/đáp án cố định theo hạt giống phiên thi, khóa điều hướng 1 chiều, ghi log vi phạm (`TAB_HIDDEN`, `FULLSCREEN_EXIT`, `WINDOW_BLUR`) và tự động thu bài khi chạm ngưỡng. |
| **Mất kết nối mạng khi trình diễn (Font / PDF ngoài)** | Thấp | Font **Be Vietnam Pro** (15 tệp WOFF2 + giấy phép OFL 1.1) lưu trực tiếp trong `apps/web/public/fonts/`; kịch bản `seed-course-pdfs.ts` có trình sinh `%PDF-1.4` dự phòng nếu nguồn ngoài bị chặn. |
