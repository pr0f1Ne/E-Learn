# LearnFlow — Kế hoạch & Chuỗi Prompt Nâng cấp thành Cổng Đào tạo Đại học (University Portal)

> Tài liệu này định nghĩa lộ trình kỹ thuật và chuỗi **Prompt thực thi (U1 – U5)** để nâng cấp **LearnFlow** từ nền tảng LMS hiện tại thành **Cổng thông tin đào tạo Đại học (University Web Portal — phong cách UET Portal)**.
> Bạn có thể sao chép từng Prompt bên dưới (hoặc yêu cầu AI chạy lần lượt từ `Prompt U1` đến `Prompt U5`) để triển khai trọn vẹn từ Database, API, Giao diện đến Kiểm thử.

---

## 1. Kiến trúc Tổng quan & Nguyên tắc Nâng cấp

1. **Bảo toàn 100% tính năng LMS đã hoàn thành (I0 – I7):**
   - Giữ nguyên cơ chế xác thực Session Cookie + CSRF, lưu trữ học liệu riêng tư S3/MinIO, quét mã độc ClamAV, trình phát Video/PDF, bài kiểm tra Quiz (I4), nộp/chấm bài tập Assignment (I5), chuông thông báo và cấu hình Docker deploy (I7).
2. **Bổ sung Lớp Nghiệp vụ Học vụ Đại học (Academic Layer):**
   - Chuyển đổi khái niệm khóa học tự do thành **Lớp học phần theo Học kỳ** (có Mã học phần `INT3306`, Số tín chỉ, Lịch học theo Thứ/Tiết, Phòng học/Giảng đường, Sĩ số tối đa).
   - Bổ sung định danh đại học: **Mã số sinh viên (MSSV)**, **Khóa/Lớp quản lý** (`K68-CNTT`), **Khoa/Bộ môn**.
   - Bổ sung 3 phân hệ cốt lõi của cổng đại học: **Đăng ký học phần (kiểm tra trùng lịch & tín chỉ)**, **Thời khóa biểu tuần (Weekly Grid)** và **Bảng điểm tích lũy GPA/CPA**.
3. **Tuân thủ `AGENTS.md`:**
   - Triển khai theo lát cắt dọc (*Vertical Slice*): `Schema/Migration -> Contracts -> NestJS API -> React UI -> Automated Tests`.
   - Tuyệt đối không dùng dữ liệu giả (mock data) trên giao diện; mọi số liệu tín chỉ, lịch học, điểm GPA/CPA đều truy vấn từ PostgreSQL.

---

## 2. Chuỗi Prompt Thực Thi Chi Tiết (U1 – U5)

### Prompt U1 — Cải tổ Giao diện sang University Portal Layout & Bảng tin Học vụ

```text
Hãy thực hiện Milestone U1 (University Portal UI & Announcements) cho LearnFlow.
Đọc AGENTS.md, docs/PROJECT_STATUS.md và cấu trúc apps/web, apps/api hiện tại trước khi sửa.

Mục tiêu: Chuyển đổi giao diện web sang bố cục Cổng thông tin đào tạo Đại học (phong cách UET Portal) và bổ sung tính năng Bảng tin/Thông báo học vụ công khai.

1. Database & API (Bảng tin Học vụ - Academic Announcements):
   - Thêm bảng `AcademicAnnouncement` vào Prisma schema (`id`, `title`, `summary`, `content`, `category` [HOC_VU, LICH_THI, DANG_KY_HOC, THONG_BAO_CHUNG], `pinned`, `publishedAt`, `authorId`).
   - Tạo migration, sinh Prisma Client và viết `AnnouncementsModule` trong `apps/api`:
     - `GET /api/v1/announcements`: Public API lấy danh sách thông báo học vụ (hỗ trợ phân trang và lọc theo category).
     - `POST /api/v1/announcements` & `DELETE /api/v1/announcements/:id`: Chỉ ADMIN (Phòng Đào tạo) được đăng/xóa thông báo (có kiểm tra CSRF).

2. Giao diện Cổng thông tin trước khi đăng nhập (Portal Landing & Login):
   - Thiết kế lại màn hình chưa đăng nhập theo bố cục 2 cột chuẩn cổng đại học:
     - Cột trái (65%): Bảng tin Phòng Đào tạo (hiển thị các thông báo học vụ thực tế từ API, có nhãn phân loại, ngày đăng, xem chi tiết).
     - Cột phải (35%): Khung Đăng nhập Cổng thông tin Đào tạo (hỗ trợ chuyển sang tạo tài khoản Sinh viên).

3. Giao diện sau khi đăng nhập (University Portal Shell):
   - Thay thanh điều hướng đơn giản bằng bố cục `Left Sidebar cố định + Top Header`:
     - Top Header: Tên cổng đào tạo ("LEARNFLOW UNIVERSITY PORTAL"), Bộ chọn Học kỳ hiện tại, Chuông thông báo `NotificationBell`, Thông tin người dùng (Email/MSSV + Vai trò) và nút Đăng xuất.
     - Left Sidebar phân nhóm theo vai trò:
       * Sinh viên: Trang chủ & Bảng tin | Thời khóa biểu | Đăng ký học phần | Lớp học phần (LMS) | Kết quả học tập (Bảng điểm) | Hồ sơ sinh viên.
       * Giảng viên: Bảng điều khiển giảng dạy | Quản lý Lớp học phần & Học liệu | Chấm bài tập & Sổ điểm | Thông báo học vụ.
       * Quản trị viên (Phòng Đào tạo): Quản lý Thông báo học vụ | Quản lý Học kỳ & Học phần | Quản lý Người dùng & Phân quyền.
   - Bảng màu học thuật: Xanh Navy đậm (`#003366`, `#005a87`), nền sáng (`#f1f5f9`), bảng biểu rõ ràng, responsive trên mobile/tablet.

4. Seed & Kiểm thử:
   - Cập nhật `db:seed` tạo sẵn 4–5 thông báo học vụ mẫu (Lịch đăng ký học phần HK1, Lịch thi kết thúc học phần, Quy định chuẩn đầu ra...).
   - Viết unit test, chạy `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` đảm bảo PASS 100%. Cập nhật `docs/PROJECT_STATUS.md`.
```

**Gate U1:** Giao diện mang đúng diện mạo cổng đại học (Sidebar + Topbar + Bảng tin 2 cột), Admin đăng được thông báo học vụ thật, build/test PASS.

---

### Prompt U2 — Hồ sơ Sinh viên, Học kỳ & Cấu trúc Lớp học phần (Academic Core)

```text
Hãy thực hiện Milestone U2 (Academic Core: Student Profile, Semester & Class Sections) cho LearnFlow.
Đọc AGENTS.md và docs/PROJECT_STATUS.md. Giữ nguyên toàn bộ tính năng hiện có.

Mục tiêu: Bổ sung định danh sinh viên/giảng viên đại học, quản lý Học kỳ và nâng cấp Khóa học thành Lớp học phần có tín chỉ, mã môn và lịch học.

1. Database Schema (`packages/db/prisma/schema.prisma`) & Migration:
   - Mở rộng bảng `User`:
     - `studentCode` (String?, unique, ví dụ: `23021001` cho sinh viên hoặc `GV001` cho giảng viên)
     - `fullName` (String, mặc định rỗng)
     - `cohort` (String?, ví dụ: `QH-2023-I/CQ-CNTT`)
     - `department` (String?, ví dụ: `Khoa Công nghệ Thông tin`)
   - Thêm bảng `Semester` (Học kỳ):
     - `id`, `code` (unique, VD: `2026_1`), `name` (VD: `Học kỳ I - Năm học 2026-2027`), `isCurrent` (Boolean), `registrationOpen` (Boolean), `startDate`, `endDate`.
   - Mở rộng bảng `Course` thành Lớp học phần:
     - `courseCode` (String, VD: `INT3306_1`)
     - `credits` (Int, mặc định `3`, từ 1..10 tín chỉ)
     - `maxStudents` (Int, mặc định `60`)
     - `dayOfWeek` (Int?, từ 2..7 tương ứng Thứ 2..Thứ 7)
     - `startPeriod` (Int?, tiết bắt đầu 1..12)
     - `endPeriod` (Int?, tiết kết thúc 1..12)
     - `room` (String?, VD: `302-G2`)
     - `semesterId` (String?, FK tới `Semester`)

2. Shared Contracts & Backend API:
   - Cập nhật Zod schemas trong `@learnflow/contracts` cho hồ sơ cá nhân, học kỳ và thông tin lớp học phần.
   - API Hồ sơ (`GET /api/v1/profile`, `PATCH /api/v1/profile`): Cho phép người dùng xem và cập nhật Họ tên, Lớp khóa học, Khoa; Admin được cấp/sửa `studentCode` (MSSV).
   - API Học kỳ (`GET /api/v1/semesters`, `POST /api/v1/semesters`, `PATCH /api/v1/semesters/:id`): Admin tạo học kỳ và đóng/mở cổng đăng ký học phần.
   - Cập nhật API Tạo/Xem `Course`: Nhận và trả về đầy đủ `courseCode`, `credits`, `maxStudents`, `dayOfWeek`, `startPeriod`, `endPeriod`, `room`, `semester`, và số lượng sinh viên đã đăng ký (`enrolledCount`).

3. Giao diện Web:
   - Trang **Hồ sơ Sinh viên / Giảng viên**: Hiển thị thẻ sinh viên điện tử (Họ tên, MSSV, Email, Khoa, Khóa học) và form cập nhật thông tin.
   - Cập nhật màn hình Tạo/Quản lý Lớp học phần của Giảng viên: Nhập Mã lớp học phần, Số tín chỉ, Sĩ số tối đa, Thứ, Tiết học và Giảng đường.
   - Cập nhật danh sách lớp học phần hiển thị dạng bảng chuẩn đại học (Mã LHP | Tên học phần | Tín chỉ | Giảng viên | Lịch học | Phòng | Sĩ số).

4. Seed & Kiểm thử:
   - Cập nhật `db:seed` gán MSSV (`23020001`, `23020002`), Họ tên, Khoa CNTT cho tài khoản demo; tạo học kỳ hiện tại `2026_1` và các lớp học phần mẫu có lịch học cụ thể.
   - Viết unit test kiểm tra dữ liệu lịch học và tín chỉ. Chạy `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Cập nhật `docs/PROJECT_STATUS.md`.
```

**Gate U2:** Mỗi sinh viên có MSSV, Khoa, Lớp; mỗi lớp học phần có Mã môn, Số tín chỉ, Lịch học (Thứ/Tiết/Phòng) và Sĩ số hiển thị rõ ràng.

---

### Prompt U3 — Cổng Đăng ký Học phần & Thời khóa biểu Tuần (Registration & Weekly Timetable)

```text
Hãy thực hiện Milestone U3 (Course Registration Rules & Weekly Timetable Grid) cho LearnFlow.
Đọc AGENTS.md và docs/PROJECT_STATUS.md.

Mục tiêu: Xây dựng nghiệp vụ Đăng ký tín chỉ chuẩn đại học (kiểm tra sĩ số, kiểm tra trùng lịch học, giới hạn tín chỉ) và hiển thị Thời khóa biểu dạng lưới theo tuần.

1. Nghiệp vụ & API Đăng ký Học phần (`CoursesService` / `Enrollment`):
   - Khi Sinh viên đăng ký (`POST /api/v1/courses/:courseId/enroll`):
     - Kiểm tra học kỳ của lớp học phần có đang mở đăng ký (`registrationOpen`) hay không.
     - Kiểm tra sĩ số lớp: Nếu số lượng `ACTIVE` enrollments >= `maxStudents`, từ chối với lỗi `Lớp học phần đã đủ sĩ số`.
     - Kiểm tra **Trùng thời khóa biểu**: Nếu sinh viên đã đăng ký một lớp khác trong cùng học kỳ có cùng `dayOfWeek` và khoảng tiết `[startPeriod, endPeriod]` giao nhau, từ chối và báo rõ trùng với mã lớp nào.
     - Kiểm tra giới hạn tín chỉ tối đa trong kỳ (mặc định tối đa 24 tín chỉ/học kỳ).
   - Bổ sung API Hủy đăng ký học phần (`DELETE /api/v1/courses/:courseId/enroll`):
     - Cho phép sinh viên rút/hủy môn khi cổng đăng ký học kỳ còn mở (chuyển trạng thái hoặc xóa enrollment trong đợt đăng ký).

2. Giao diện Cổng Đăng ký Học phần (`CourseRegistration.tsx`):
   - Bảng trên: Danh sách các lớp học phần đang mở trong học kỳ (tìm kiếm theo mã môn/tên môn, hiển thị Mã LHP, Tên môn, Số TC, Lịch học, Phòng, Sĩ số hiện tại `15/60`, trạng thái Đã đăng ký / Trùng lịch / Hết chỗ).
   - Bảng dưới: Danh sách các học phần đã đăng ký trong kỳ, tổng số môn, **Tổng số tín chỉ đã đăng ký** và nút "Hủy học phần".

3. Giao diện Thời khóa biểu Tuần (`Timetable.tsx`):
   - Bảng lưới Thời khóa biểu trực quan:
     - Cột: **Thứ 2 đến Thứ 7**.
     - Hàng: **Tiết 1 đến Tiết 12** (chia rõ Ca sáng: Tiết 1–6, Ca chiều: Tiết 7–12).
   - Các lớp học phần đã đăng ký được vẽ thành các khối (block) đúng thứ và độ dài số tiết, hiển thị: **Tên học phần, Mã lớp (`INT3306_1`), Phòng học (`302-G2`)**; bấm vào khối sẽ mở ngay không gian học LMS (`LearningPlayer`) của môn đó.

4. Kiểm thử:
   - Viết unit test cho thuật toán phát hiện trùng lịch học (interval overlap) và giới hạn tín chỉ/sĩ số.
   - Chạy `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Cập nhật `docs/PROJECT_STATUS.md`.
```

**Gate U3:** Chặn chính xác việc đăng ký trùng tiết học hoặc quá sĩ số; Thời khóa biểu lưới (Thứ 2 – Thứ 7, Tiết 1 – 12) hiển thị tự động từ dữ liệu đăng ký thật.

---

### Prompt U4 — Sổ điểm Học phần, Quy đổi Điểm chữ & Tính GPA/CPA (Academic Gradebook)

```text
Hãy thực hiện Milestone U4 (Academic Gradebook, Letter Grade Conversion & GPA/CPA Transcript) cho LearnFlow.
Đọc AGENTS.md và docs/PROJECT_STATUS.md.

Mục tiêu: Tự động tổng hợp điểm quá trình từ Tiến độ học (Progress), Bài tập (Assignment) và Kiểm tra (Quiz) thành Bảng điểm đại học (Hệ 10, Hệ 4, Điểm chữ A/B/C/D/F) và tính GPA/CPA tích lũy.

1. Quy tắc Tính điểm Học phần & Quy đổi chuẩn Đại học:
   - Với mỗi Lớp học phần sinh viên theo học, tính điểm thành phần:
     - **Điểm chuyên cần (10%):** Dựa trên tỷ lệ hoàn thành các bài học bắt buộc (`LessonProgress` percent * 0.1).
     - **Điểm quá trình / Bài tập (30%):** Trung bình điểm các bài `Assignment` trong khóa (quy về thang 10).
     - **Điểm kiểm tra / Thi (60%):** Trung bình điểm cao nhất của các bài `Quiz` trong khóa (quy về thang 10).
   - Cho phép Giảng viên phụ trách lớp xem bảng điểm tự động này và có thể chốt/cập nhật điểm tổng kết chính thức cho sinh viên trong lớp.
   - Quy đổi điểm tổng kết hệ 10 (làm tròn 1 chữ số thập phân) sang Điểm chữ & Hệ 4 chuẩn tín chỉ:
     - `9.0 – 10.0`: `A+` (4.0)
     - `8.5 – 8.9`: `A` (3.7)
     - `8.0 – 8.4`: `B+` (3.5)
     - `7.0 – 7.9`: `B` (3.0)
     - `6.5 – 6.9`: `C+` (2.5)
     - `5.5 – 6.4`: `C` (2.0)
     - `5.0 – 5.4`: `D+` (1.5)
     - `4.0 – 4.9`: `D` (1.0)
     - `< 4.0`: `F` (0.0 — Không đạt)

2. Backend API (`GradebookModule`):
   - `GET /api/v1/gradebook/my-transcript`: Trả về bảng điểm của sinh viên đang đăng nhập qua các học kỳ, kèm thống kê:
     - Tổng số tín chỉ đã đăng ký, Tổng số tín chỉ tích lũy (các môn >= điểm D).
     - Điểm trung bình học kỳ (**GPA** hệ 4 và hệ 10).
     - Điểm trung bình tích lũy toàn khóa (**CPA** hệ 4) và Xếp loại học lực (Xuất sắc, Giỏi, Khá, Trung bình, Yếu).
   - `GET /api/v1/courses/:courseId/gradebook`: Dành cho Giảng viên sở hữu lớp học phần xem toàn bộ danh sách sinh viên trong lớp (MSSV, Họ tên, Điểm chuyên cần, Điểm Assignment, Điểm Quiz, Điểm hệ 10, Điểm chữ).

3. Giao diện Web:
   - Trang **Kết quả học tập (`StudentTranscript.tsx`)** cho Sinh viên:
     - Thẻ tổng quan nổi bật: **CPA tích lũy (hệ 4)**, **Tổng tín chỉ tích lũy**, **Xếp loại học lực**.
     - Bảng điểm chi tiết từng môn: STT | Mã học phần | Tên học phần | Số TC | Điểm thành phần (10% - 30% - 60%) | Điểm hệ 10 | Điểm chữ | Điểm hệ 4 | Kết quả.
   - Khu vực **Sổ điểm Lớp học phần (`CourseGradebook.tsx`)** cho Giảng viên: Xem bảng điểm tổng hợp của cả lớp.

4. Kiểm thử:
   - Viết unit test kiểm tra công thức tính điểm tổng kết, hàm quy đổi thang điểm 10 -> Chữ -> Hệ 4 và công thức tính GPA/CPA có trọng số tín chỉ.
   - Chạy `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`. Cập nhật `docs/PROJECT_STATUS.md`.
```

**Gate U4:** Điểm học tập thực tế từ Video/PDF, Quiz và Assignment tự động kết nối vào bảng điểm; tính đúng điểm chữ, hệ 4 và GPA/CPA theo số tín chỉ.

---

### Prompt U5 — Kiểm thử E2E Toàn diện Cổng Đào tạo & Đóng gói Demo

```text
Hãy thực hiện Milestone U5 (University Portal End-to-End Verification & Demo Polish) cho LearnFlow.
Đọc AGENTS.md, docs/PROJECT_STATUS.md và docs/UNIVERSITY_PORTAL_PROMPTS.md.

Mục tiêu: Rà soát, kiểm thử toàn diện luồng Cổng đào tạo Đại học từ đầu đến cuối và cập nhật hồ sơ nghiệm thu/triển khai.

1. Rà soát & Đồng bộ Trải nghiệm (UX Polish):
   - Kiểm tra toàn bộ các màn hình trên Desktop, Tablet và Mobile:
     - Bảng tin học vụ & Đăng nhập cổng thông tin.
     - Sidebar điều hướng, chọn học kỳ, Hồ sơ sinh viên (MSSV, Khoa, Khóa).
     - Đăng ký học phần (báo lỗi rõ ràng khi trùng lịch hoặc hết chỗ).
     - Thời khóa biểu tuần (bấm vào môn học chuyển mượt mà sang trang học LMS).
     - Học bài (Video/PDF) -> Làm Quiz -> Nộp Assignment -> Giảng viên chấm bài -> Bảng điểm GPA/CPA cập nhật tức thời.
   - Đảm bảo mọi trạng thái loading, empty, error và phân quyền RBAC hoạt động chuẩn xác.

2. Kiểm thử Tự động & Báo cáo:
   - Chạy toàn bộ `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`.
   - Nếu Docker đang chạy, thực thi migration, seed dữ liệu mẫu chuẩn đại học và chạy E2E automation chụp ảnh màn hình các phân hệ mới.
   - Cập nhật `docs/PROJECT_STATUS.md`, `docs/DEPLOYMENT_GUIDE.md` và `docs/reports/functional-acceptance.md` bổ sung kết quả nghiệm thu các phân hệ U1–U5.
```

**Gate U5:** Toàn bộ hệ thống hoạt động liền mạch như một Cổng thông tin đào tạo & LMS Đại học hoàn chỉnh, toàn bộ test và build PASS 100%.

