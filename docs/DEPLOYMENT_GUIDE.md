# Hướng dẫn Triển khai (Deployment Guide) & Vận hành LearnFlow

Tài liệu này cung cấp hướng dẫn chi tiết để đóng gói, triển khai và vận hành hệ thống LearnFlow lên môi trường máy chủ (VPS / Cloud / Staging) phục vụ demo và đánh giá nghiệm thu theo Milestone I7.

---

## 1. Yêu cầu Hệ thống Máy chủ (Server Requirements)

- **Hệ điều hành:** Linux (Ubuntu 22.04 LTS / 24.04 LTS khuyến nghị) hoặc Windows Server có WSL2.
- **Phần mềm:** Docker Engine >= 24.0 và Docker Compose Plugin >= 2.20.
- **Tài nguyên tối thiểu:**
  - CPU: 2 Cores
  - RAM: 4 GB (đảm bảo đủ cho PostgreSQL, Redis, MinIO, ClamAV và 3 tiến trình ứng dụng)
  - Ổ đĩa: 20 GB dung lượng trống

---

## 2. Cấu hình Biến môi trường Production

Tạo file `.env.production` trên máy chủ từ mẫu dưới đây (thay đổi các giá trị mật khẩu bảo mật):

```dotenv
# Cổng ứng dụng
WEB_PORT=80
API_PORT=3000

# Cơ sở dữ liệu PostgreSQL
POSTGRES_PORT=15432
POSTGRES_DB=learnflow
POSTGRES_USER=learnflow
POSTGRES_PASSWORD=MatKhauDatabaseBaoMat2026!

# Bộ nhớ đệm & Queue Redis
REDIS_PORT=16379

# Lưu trữ học liệu riêng tư MinIO S3
MINIO_API_PORT=19000
MINIO_CONSOLE_PORT=19001
MINIO_ROOT_USER=learnflow-storage-admin
MINIO_ROOT_PASSWORD=MatKhauStorageBaoMat2026!

# Quét mã độc ClamAV
CLAMAV_PORT=3310

# Khóa phiên đăng nhập
SESSION_COOKIE_SECRET=chuoi-bi-mat-session-cookie-ngau-nhien-it-nhat-32-ky-tu-2026
WEB_ORIGIN=http://your-server-ip-or-domain.com

# Mật khẩu khởi tạo tài khoản mẫu
SEED_ADMIN_PASSWORD=AdminPass2026!
SEED_DEMO_PASSWORD=DemoPass2026!
```

---

## 3. Lệnh Triển khai Toàn bộ Hệ thống (One-command Deploy)

Từ thư mục gốc dự án trên máy chủ:

```bash
# 1. Build và khởi động toàn bộ 7 dịch vụ (Postgres, Redis, MinIO, ClamAV, API, Worker, Web)
docker compose --env-file .env.production -f infra/compose.prod.yaml up -d --build

# 2. Kiểm tra trạng thái các container đang chạy
docker compose -f infra/compose.prod.yaml ps

# 3. Chạy migration cơ sở dữ liệu
docker compose -f infra/compose.prod.yaml exec api pnpm db:migrate

# 4. Khởi tạo bucket lưu trữ riêng tư và cấu hình CORS
docker compose -f infra/compose.prod.yaml exec api pnpm storage:init

# 5. Nạp dữ liệu tài khoản mẫu (Admin, Instructor, Student)
docker compose -f infra/compose.prod.yaml exec api pnpm db:seed
```

Sau khi các lệnh trên hoàn tất:
- Mở trình duyệt truy cập: `http://<IP-MAY-CHU>`
- Giao diện Web hiển thị ngay lập tức, kết nối API qua reverse proxy `/api/`.

---

## 4. Tài khoản Demo có sẵn (Sau khi chạy `pnpm db:seed`)

| Vai trò | Mã định danh (MSSV / Mã CB) | Họ và tên | Email | Mật khẩu mẫu |
| :--- | :--- | :--- | :--- | :--- |
| **Phòng Đào tạo (Admin)** | `PDT001` | Phòng Đào tạo Đại học | `admin@example.test` | `AdminPass2026!` (Local: `LearnFlow-Admin-Local-2026`) |
| **Giảng viên 1 (Instructor)** | `GV001` | PGS.TS. Nguyễn Minh Hoàng | `instructor1@example.test` | `DemoPass2026!` (Local: `LearnFlow-Demo-Local-2026`) |
| **Giảng viên 2 (Instructor)** | `GV002` | TS. Trần Thị Thu Hà | `instructor2@example.test` | `DemoPass2026!` (Local: `LearnFlow-Demo-Local-2026`) |
| **Sinh viên 1 (Student)** | `23020001` | Lê Hoàng Nam (`QH-2023-I/CQ-CNTT1`) | `student1@example.test` | `DemoPass2026!` (Local: `LearnFlow-Demo-Local-2026`) |
| **Sinh viên 2 (Student)** | `23020002` | Phạm Ngọc Ánh (`QH-2023-I/CQ-CNTT2`) | `student2@example.test` | `DemoPass2026!` (Local: `LearnFlow-Demo-Local-2026`) |

---

## 5. Quy trình Vận hành & Kịch bản Khắc phục Sự cố (Runbook)

### 5.1. Sao lưu Cơ sở dữ liệu (Database Backup)
Chạy lệnh xuất file SQL định kỳ:
```bash
docker compose -f infra/compose.prod.yaml exec -T postgres pg_dump -U learnflow learnflow > backup_$(date +%Y%m%d_%H%M%S).sql
```

### 5.2. Phục hồi Dữ liệu từ bản sao lưu (Restore)
```bash
cat backup_YYYYMMDD_HHMMSS.sql | docker compose -f infra/compose.prod.yaml exec -T postgres psql -U learnflow -d learnflow
```

### 5.3. Xem Log các dịch vụ khi cần gỡ lỗi
```bash
# Xem log API backend
docker compose -f infra/compose.prod.yaml logs -f api

# Xem log Worker quét mã độc và xử lý sự kiện
docker compose -f infra/compose.prod.yaml logs -f worker

# Xem log Nginx Web
docker compose -f infra/compose.prod.yaml logs -f web
```

### 5.4. Kịch bản Rollback khi cập nhật phiên bản mới lỗi
```bash
# Dừng stack hiện tại
docker compose -f infra/compose.prod.yaml down

# Khôi phục mã nguồn phiên bản trước (git checkout) và khởi động lại
docker compose --env-file .env.production -f infra/compose.prod.yaml up -d --build
```

---

## 6. Kịch bản Demo 8 Use Cases chuẩn cho Buổi Báo cáo

1. **UC 1 & UC 9 (Đăng ký, Đăng nhập & Phân quyền):**
   - Đăng nhập bằng `student1@example.test` -> Vào Không gian học tập (Dashboard học viên).
   - Đăng xuất -> Đăng nhập bằng `instructor1@example.test` -> Vào Không gian giảng dạy.
2. **UC 2 (Tạo khóa học & Quản lý chương/bài):**
   - Giảng viên tạo khóa học mới: nhập tiêu đề, slug, mô tả.
   - Thêm Module và các bài học: Video, PDF, Quiz, Assignment.
3. **UC 3 (Tải học liệu & Quét an toàn):**
   - Giảng viên tải lên file PDF/Video.
   - Hệ thống đưa vào vùng cách ly Quarantine -> Worker quét ClamAV -> Đạt trạng thái `READY` -> Gắn vào bài học.
4. **UC 4 (Học tập & Tiến độ monotonic):**
   - Xuất bản khóa học (`PUBLISH`).
   - Đăng nhập bằng học viên `student1` -> Đăng ký khóa học (`Enroll`).
   - Xem bài học Video/PDF -> Bấm "Đã đọc tài liệu" -> Tiến độ khóa học cập nhật chính xác.
5. **UC 5 (Làm bài kiểm tra Quiz & Chống gian lận):**
   - Học viên mở bài Quiz: Đồng hồ đếm ngược server UTC, chọn đáp án (autosave tự động).
   - Nộp bài -> Server chấm điểm an toàn (không lộ đáp án ra client) -> Cập nhật trạng thái Đạt/Chưa đạt.
6. **UC 6 (Nộp bài tập Assignment & Quản lý Revisions):**
   - Học viên nộp bài tập (nhập nội dung bài làm) -> Ghi nhận phiên bản v1.
   - Nộp lại trước hạn -> Hệ thống tăng lên phiên bản v2 (immutable revisions).
7. **UC 7 (Giảng viên chấm bài & Phản hồi):**
   - Giảng viên mở khóa học -> Danh sách bài nộp của học viên hiển thị.
   - Nhập điểm và nhận xét -> Bấm "Xác nhận điểm & Gửi thông báo".
8. **UC 8 (Thông báo In-app & Bảng điều khiển Dashboard):**
   - Học viên nhìn thấy chuông thông báo 🔔 có badge đỏ: "Bài tập của bạn đã được chấm điểm".
   - Mở Dashboard học viên: Thấy số khóa đã học, số quiz đạt, số bài tập đã chấm và thanh tiến độ thực tế 100% từ database.
9. **UC 9 — Phân hệ Cổng Đào tạo Đại học (University Portal U1–U5):**
   - **Bảng tin Học vụ (U1):** Xem các thông báo từ Phòng Đào tạo ngay tại trang chủ trước khi đăng nhập; đăng nhập `admin@example.test` để đăng/ghim thông báo mới.
   - **Hồ sơ Sinh viên & Quản lý Học kỳ (U2):** Mở mục **🪪 Hồ sơ Sinh viên (MSSV)** để xem Thẻ sinh viên điện tử (`23020001`, Khoa CNTT, `QH-2023-I/CQ-CNTT1`); Admin đóng/mở cổng đăng ký học kỳ `2026_1`.
   - **Cổng Đăng ký Tín chỉ & Thời khóa biểu Tuần (U3):** Sinh viên vào **📝 Đăng ký Học phần (Tín chỉ)** để đăng ký các lớp `INT3306_1`, `INT2211_1`, `INT3307_2` (hệ thống tự động kiểm tra sĩ số, chặn trùng tiết học và giới hạn 24 TC). Sau đó mở **📅 Thời khóa biểu Tuần** xem lưới lịch học từ Thứ 2 – Thứ 7 (Tiết 1 – 12) và bấm vào khối môn học để vào thẳng lớp LMS.
   - **Bảng điểm GPA/CPA & Sổ điểm Giảng viên (U4):** Sinh viên mở **📊 Kết quả học tập (Bảng điểm)** xem điểm thành phần (`10% - 30% - 60%`), Điểm chữ (`A+..F`), Hệ 4 và CPA tích lũy; Giảng viên bấm **📊 Xem Sổ điểm Lớp học phần** trong trang chi tiết lớp để theo dõi kết quả cả lớp.


