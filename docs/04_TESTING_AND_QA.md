# 04. Chiến lược Kiểm thử, Ma trận Truy vết (RTM) & Báo cáo Nghiệm thu

Tài liệu này tổng hợp chiến lược kiểm thử đa tầng, ma trận truy vết yêu cầu (Requirements Traceability Matrix), nhật ký xử lý lỗi QA và kịch bản demo nghiệm thu của **LearnFlow**.

---

## 1. Kim tự tháp Kiểm thử & Lệnh Thực thi

| Tầng kiểm thử | Công cụ | Lệnh chạy | Phạm vi hiện tại |
| :--- | :--- | :--- | :--- |
| **Tĩnh (Lint & Typecheck)** | ESLint 10, TypeScript 6 | `pnpm lint && pnpm typecheck` | Toàn bộ 5 gói monorepo (`0 warnings`, `0 errors`). |
| **Kiểm thử Đơn vị (Unit)** | Vitest 5 | `pnpm test` | **22 tệp kiểm thử / 63 test cases** (Auth, Policy `ADMIN > INSTRUCTOR`, Rate-Limiter, Registration Rules, CN8 Prerequisites, Grade Conversion, VietQR Tuition, Anti-Cheat Quiz, Quiz Attempt Reset, Roll Call Attendance, GIFT/QTI 2.1 Converter, HLS Transcoder, Realtime SSE). |
| **Kiểm thử Tích hợp (Integration)** | Vitest + PostgreSQL/Redis | `pnpm test:integration` | Luồng HTTP thực tế với DB & Auth cookie. |
| **Kiểm thử Giao diện (E2E)** | Playwright / Live Browser | `pnpm test:e2e` | Xác minh giao diện Desktop (`1366×900`) và Mobile (`390×844`), tải font Be Vietnam Pro nội bộ. |

---

## 2. Ma trận Truy vết Yêu cầu (RTM)

| Mã yêu cầu | Mô tả nghiệp vụ | Tệp kiểm thử xác minh | Trạng thái |
| :--- | :--- | :--- | :---: |
| **FR-01** | Băm mật khẩu `scrypt`, phân quyền `ADMIN > INSTRUCTOR`, giới hạn đăng nhập | `password.spec.ts`, `policy.service.spec.ts`, `login-rate-limiter.service.spec.ts` | PASS |
| **FR-02** | Đăng ký tín chỉ (24 TC, chống trùng TKB, tiên quyết CN8) | `registration-rules.spec.ts`, `curriculum.spec.ts`, `academic.spec.ts` | PASS |
| **FR-03** | Tính học phí theo tín chỉ & tạo chuỗi đối soát VietQR | `tuition.spec.ts` | PASS |
| **FR-04** | Chuyển đổi đề thi Moodle GIFT sang IMS QTI 2.1 XML (đơn & nhiều đáp án) | `gift-converter.spec.ts` | PASS |
| **FR-05** | Thêm sinh viên qua Email/Gmail, tính điểm chuyên cần Roll Call & sinh PDF học thuật | `attendance-rules.spec.ts` | PASS |
| **FR-06** | Chấm điểm Quiz, chống gian lận phòng thi, **Admin/GV reset lượt làm bài** | `quizzes.spec.ts`, `anti-cheat.spec.ts` | PASS |
| **FR-07** | Quy đổi điểm chữ `A+..F`, hệ 4, GPA/CPA & xếp loại học lực | `gradebook.spec.ts`, `assignments.spec.ts` | PASS |
| **NFR-02** | Băm video HLS ABR (`FFmpeg`) & đẩy thông báo SSE thời gian thực | `hls-transcoder.spec.ts`, `realtime.spec.ts`, `health.controller.spec.ts` | PASS |

---

## 3. Nhật ký Khắc phục Lỗi QA Tiêu biểu

1. **Xuất IMS QTI 2.1 cho câu hỏi nhiều đáp án (`gift-converter.ts`)**: Đã sửa lỗi `cardinality="single"` làm rơi đáp án đúng thứ 2 trở đi thành `cardinality="multiple"` với `maxChoices="0"` và giữ đủ toàn bộ thẻ `<value>` đúng, kèm unit test chống hồi quy.
2. **Mất Left Panel khi mở khóa học từ Quản lý Lớp học phần (`Courses.tsx`)**: Đã thống nhất điều hướng `ADMIN`, `INSTRUCTOR` và `STUDENT` đã ghi danh vào không gian chuẩn UET Courses (`LearningPlayer.tsx`) thay vì trang chi tiết cũ, đồng thời tích hợp `Course Settings` cho nhân sự quản lý.
3. **Lỗi thiếu học liệu ở các lớp danh mục**: Đã bổ sung kịch bản `seed-course-pdfs.ts` tải thực tế 33 tệp PDF Đại học mở (Stanford CS229, arXiv, W3C) lên MinIO S3 ở trạng thái `READY` cho toàn bộ 17 lớp học phần.
4. **Chuẩn hóa font tiếng Việt ngoại tuyến & chống tràn bảng trên Mobile**: Tự lưu trữ 15 tệp WOFF2 **Be Vietnam Pro** (kèm giấy phép SIL OFL 1.1), xác nhận 0 yêu cầu tới Google Fonts bên ngoài, và bổ sung `min-width: 0` + `overflow-x: auto` cho `.portal-table-card` trên màn hình `<= 960px`.
5. **Sinh viên hết lượt làm bài Quiz**: Xây dựng đầy đủ tính năng cho phép Admin / Giảng viên xem số lượt đã dùng và reset lượt làm bài theo từng sinh viên hoặc cả lớp.

---

## 4. Kịch bản Demo Nghiệm thu Nhanh (5 phút)

1. **Đăng nhập Phòng Đào tạo (`admin@example.test`)**: Xem danh sách toàn bộ 17 lớp học phần trong *Quản lý Lớp học phần* -> Mở `INT3306_1` -> Kiểm tra Left Panel (Home, Announcements, Attendance, People, Files, Quizzes, Course Settings).
2. **Quản lý lớp & Điểm danh**: Vào tab **People** thêm 1 sinh viên mới bằng Gmail -> Vào tab **Attendance** tạo buổi điểm danh và lưu -> Vào tab **Grades** xác nhận điểm chuyên cần tự động đồng bộ.
3. **Quản lý & Reset lượt thi Quiz**: Vào tab **Quizzes** -> Bấm **🔄 Quản lý & Reset lượt thi** -> Reset lượt cho sinh viên `23020001`.
4. **Đăng nhập Sinh viên (`student1@example.test`)**: Kiểm tra Cây CTĐT CN8, Thời khóa biểu, Học phí VietQR, mở học liệu PDF trực tiếp từ MinIO S3 và vào làm lại bài Quiz phòng thi 1 chiều.
