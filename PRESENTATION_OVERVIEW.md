# TÀI LIỆU THUYẾT TRÌNH & TỔNG QUAN DỰ ÁN LEARNFLOW (UNIVERSITY WEB PORTAL & LMS)

> **Dự án:** Hệ thống Quản lý Học tập & Cổng Thông tin Đào tạo Đại học theo Tín chỉ (Lấy cảm hứng từ UET Portal - ĐHQGHN)
> **Kiến trúc:** Full-stack TypeScript Monorepo (`React 19 + Vite`, `NestJS 11`, `Prisma + PostgreSQL 17`, `Redis 8`, `MinIO S3`, `ClamAV Antivirus`, `Background Worker`)

---

## 1. ĐẶC TẢ HỆ THỐNG WEBSITE (SYSTEM SPECIFICATION)

### 1.1. Bài toán & Mục tiêu Giải quyết
Các trường đại học hiện nay thường tách rời hai hệ thống: **Cổng thông tin đào tạo tín chỉ** (đăng ký học phần, xem thời khóa biểu, tra cứu bảng điểm CPA) và **Hệ thống LMS** (xem bài giảng video/PDF, làm trắc nghiệm, nộp bài tập). Sự tách rời này gây bất tiện cho cả sinh viên, giảng viên và Phòng Đào tạo.

**LearnFlow (University Portal Edition)** hợp nhất cả hai thế giới vào một nền tảng duy nhất:
1. **Quản trị Học vụ & Đào tạo Tín chỉ (Academic Portal):** Quản lý hồ sơ MSSV, Học kỳ, Bảng tin học vụ, Đăng ký lớp học phần có kiểm tra trùng lịch & trần tín chỉ, Thời khóa biểu tuần và Bảng điểm quy đổi Điểm chữ (`A+`..`F`) / GPA hệ 4 / CPA tích lũy.
2. **Học tập & Đánh giá Trực tuyến (E-Learning LMS):** Quản lý học liệu số an toàn (quét mã độc ClamAV trước khi phát hành), theo dõi tiến độ xem video chống tua nhanh, thi trắc nghiệm chấm điểm tự động tại máy chủ, và nộp/chấm bài tập theo phiên bản.

### 1.2. Kiến trúc Kỹ thuật & Công nghệ (Tech Stack)
Hệ thống được tổ chức theo mô hình **Monorepo (`pnpm workspaces`)** gồm 5 gói chính:
- **`packages/contracts` (`Zod`)**: Định nghĩa hợp đồng dữ liệu đầu vào/đầu ra nghiêm ngặt (`.strict()`) dùng chung giữa Frontend, Backend và Worker.
- **`packages/db` (`Prisma ORM + PostgreSQL 17`)**: Quản lý lược đồ cơ sở dữ liệu quan hệ, khóa dòng giao dịch (`SELECT ... FOR UPDATE`), nhật ký kiểm toán (`AuditLog`) và hàng đợi sự kiện (`OutboxEvent`).
- **`apps/api` (`NestJS 11`)**: Cung cấp RESTful API (`/api/v1/*`), xác thực phiên qua Cookie `HttpOnly` + bảo vệ `CSRF Double-Submit`, phân quyền `RBAC` và kiểm soát nghiệp vụ.
- **`apps/worker` (`Node.js Worker`)**: Tiến trình chạy nền xử lý hàng đợi kiểm dịch tệp tải lên (kiểm tra kích thước, Magic Bytes `%PDF-`/`ftyp`, quét virus qua **ClamAV**) và xử lý sự kiện bất đồng bộ.
- **`apps/web` (`React 19 + Vite`)**: Giao diện Cổng thông tin Đào tạo Đại học (tone màu Xanh Navy `#003366` chuẩn UET Portal), hỗ trợ đầy đủ 3 phân quyền.

```mermaid
flowchart LR
    subgraph Client["Trình duyệt (React 19 + Vite)"]
        UI["Giao diện Cổng Đại học & LMS"]
    end

    subgraph Backend["Khối Ứng dụng (NestJS + Worker)"]
        API["NestJS API Server (:3000)"]
        WK["Background Worker"]
    end

    subgraph Infra["Hạ tầng Docker"]
        PG[("PostgreSQL 17\n(:15432)")]
        RD[("Redis 8\n(:16379)")]
        S3[("MinIO S3 Storage\n(:19000)")]
        AV["ClamAV Antivirus\n(:3310)"]
    end

    UI <-->|"HTTP Cookie + X-CSRF-Token"| API
    UI <-->|"Presigned URL (Upload/Playback)"| S3
    API <--> PG
    API <--> RD
    API <--> S3
    WK <--> PG
    WK <--> S3
    WK <-->|"TCP INSTREAM Scan"| AV
```

### 1.3. Phân quyền Người dùng (3 Vai trò)
1. **Sinh viên (`STUDENT`):**
   - Xem bảng tin học vụ, cập nhật hồ sơ cá nhân (MSSV do trường cấp cố định).
   - Đăng ký / Hủy lớp học phần trong kỳ mở cổng; xem Thời khóa biểu tuần dạng lưới (Thứ 2 – Thứ 7, Tiết 1 – 12).
   - Xem bài giảng Video/PDF, làm bài thi Quiz đếm ngược thời gian, nộp bài tập (hỗ trợ nhiều phiên bản `revision`).
   - Tra cứu Bảng điểm cá nhân (Điểm chuyên cần 10% - Bài tập 30% - Kiểm tra 60%, Điểm chữ `A+..F`, GPA hệ 4, CPA tích lũy và xếp loại học lực).
2. **Giảng viên (`INSTRUCTOR`):**
   - Khởi tạo Lớp học phần (Mã LHP, số tín chỉ, sĩ số tối đa, lịch học Thứ/Tiết/Phòng), xây dựng chương mục và bài học.
   - Tải học liệu Video/PDF lên vùng cách ly để quét virus và xuất bản lớp học phần.
   - Thiết kế đề thi Quiz trắc nghiệm, giao bài tập và chấm điểm / nhận xét bài nộp của sinh viên.
   - Xem và xuất **Sổ điểm Lớp học phần** của toàn bộ sinh viên trong lớp.
3. **Phòng Đào tạo / Quản trị viên (`ADMIN`):**
   - Đăng và ghim các thông báo học vụ, lịch thi, kế hoạch đăng ký học phần.
   - Quản lý danh mục Học kỳ (`Semester`), thiết lập học kỳ hiện hành và **Đóng/Mở cổng đăng ký tín chỉ**.
   - Cấp/chỉnh sửa Mã số Sinh viên (`studentCode`), quản lý trạng thái khóa/mở tài khoản người dùng và kiểm duyệt trạng thái lớp học phần.

---

## 2. CÁC MILESTONES ĐÃ HOÀN THÀNH (COMPLETED MILESTONES)

Dự án được phát triển qua 2 giai đoạn lớn gồm **12 Milestones** (từ nền tảng LMS cốt lõi `I1..I7` đến nâng cấp Cổng Đào tạo Đại học `U1..U5`):

### Giai đoạn 1: Xây dựng Nền tảng LMS Cốt lõi & Bảo mật (`Milestones I1 – I7`)
- **Milestone I1 (Foundation & Auth Security):**
  - Thiết lập Monorepo, Docker Compose (`Postgres`, `Redis`, `MinIO`, `ClamAV`).
  - Xây dựng hệ thống đăng ký, đăng nhập (`scrypt` password hashing), quản lý phiên (`SHA-256` session/CSRF digest), chống tấn công Brute-Force (`5 lần sai / 15 phút`) và phân quyền RBAC + Nhật ký kiểm toán `AuditLog`.
- **Milestone I2 (Course Authoring & Media Quarantine Pipeline):**
  - Quản lý vòng đời khóa học (`DRAFT` $\rightarrow$ `PUBLISHED` $\rightarrow$ `ARCHIVED` | `SUSPENDED`) và cơ chế **Đóng băng cấu trúc (Structure Freeze)** khi đã có học viên đăng ký.
  - Quy trình tải học liệu 2 bước qua vùng cách ly (`QUARANTINED` $\rightarrow$ `PROCESSING` $\rightarrow$ `READY` | `FAILED`) kết hợp kiểm tra Magic Bytes (`%PDF-`, `ftyp`) và quét mã độc ClamAV.
- **Milestone I3 (Enrollment, Private Playback & Monotonic Progress):**
  - Phát học liệu an toàn qua Presigned URL thời hạn ngắn (5 phút).
  - Theo dõi tiến độ xem Video bằng thuật toán hợp nhất đoạn thời gian (`mergeRanges`), tự động hoàn thành khi đạt $\ge 90\%$ thời lượng, chống sự kiện cũ (`seq <= lastSeq`) và chống tua nhanh quá $2\times$ tốc độ thực.
- **Milestone I4 (Quiz & Automated Assessment Engine):**
  - Công cụ soạn đề thi trắc nghiệm cho giảng viên và giao diện phòng thi có đồng hồ đếm ngược cho sinh viên.
  - Bảo mật đề thi: Tuyệt đối ẩn trường đáp án đúng (`isCorrect`) khỏi mọi API trả về cho sinh viên; chấm điểm tự động tại server trong Database Transaction.
- **Milestone I5 (Assignments, Role Dashboards & In-App Notifications):**
  - Luồng giao bài tập, nộp bài nhiều phiên bản bất biến (`revision 1, 2...`), chặn nộp quá hạn `dueDate` và chấm điểm kèm nhận xét.
  - Hệ thống thông báo thời gian thực trong ứng dụng (`NotificationBell`) qua `OutboxEvent` khi có bài nộp mới hoặc khi có kết quả chấm điểm.
- **Milestone I6 & I7 (Verification, Acceptance & Production Docker Packaging):**
  - Hoàn thiện bộ kiểm thử tự động, hồ sơ nghiệm thu chức năng và đóng gói `Dockerfile` + `compose.prod.yaml` sẵn sàng triển khai máy chủ.

### Giai đoạn 2: Nâng cấp Cổng Thông tin Đào tạo Đại học (`Milestones U1 – U5`)
- **Milestone U1 (Giao diện UET Portal & Bảng tin Học vụ):**
  - Thiết kế lại giao diện theo phong cách Cổng Đào tạo Đại học (Màn hình Pre-login chia 2 cột: Bảng tin Học vụ + Cổng Đăng nhập; Màn hình Post-login gồm Topbar Xanh Navy & Sidebar điều hướng theo vai trò).
  - Xây dựng `AnnouncementsModule` phân loại công văn: `HOC_VU`, `LICH_THI`, `DANG_KY_HOC`, `THONG_BAO_CHUNG` có tính năng ghim tin quan trọng (`pinned`).
- **Milestone U2 (Hồ sơ Học vụ MSSV, Học kỳ & Lớp học phần):**
  - Mở rộng mô hình dữ liệu: Định danh `studentCode` (MSSV / Mã giảng viên), Khóa/Lớp (`cohort`), Khoa (`department`), bảng Học kỳ (`Semester`) và thông tin Lớp học phần (`courseCode`, `credits`, `maxStudents`, `dayOfWeek`, `startPeriod`, `endPeriod`, `room`).
  - Xây dựng trang **Thẻ Sinh viên Điện tử** và công cụ quản lý Học kỳ cho Phòng Đào tạo.
- **Milestone U3 (Cổng Đăng ký Tín chỉ & Thời khóa biểu Tuần):**
  - Xây dựng bộ quy tắc kiểm tra đăng ký học phần (`registration-rules.ts`) chạy trong giao dịch khóa dòng (`FOR UPDATE`):
    1. Kiểm tra cổng đăng ký học kỳ (`registrationOpen`).
    2. Kiểm tra sĩ số tối đa (`enrolledCount < maxStudents`).
    3. Thuật toán phát hiện trùng lịch học (`hasScheduleOverlap`) theo Thứ và Tiết học trong cùng học kỳ.
    4. Kiểm tra giới hạn tối đa **24 tín chỉ / học kỳ**.
  - Xây dựng giao diện **Thời khóa biểu Tuần dạng lưới** (Thứ 2 – Thứ 7, Ca sáng Tiết 1–6, Ca chiều Tiết 7–12).
- **Milestone U4 (Sổ điểm Học phần, Quy đổi Điểm chữ & Bảng điểm CPA):**
  - Tự động tính điểm tổng kết học phần theo công thức trọng số: **10% Chuyên cần + 30% Bài tập + 60% Kiểm tra Quiz**.
  - Quy đổi điểm hệ 10 sang Điểm chữ (`A+`, `A`, `B+`, `B`, `C+`, `C`, `D+`, `D`, `F`) và thang điểm 4 (`4.0` .. `0.0`).
  - Tính tổng tín chỉ tích lũy, điểm trung bình tích lũy **CPA hệ 4 / hệ 10** và phân loại học lực (`Xuất sắc`, `Giỏi`, `Khá`, `Trung bình`, `Yếu`).
- **Milestone U5 (Đồng bộ Trải nghiệm & Chuẩn hóa Đặc tả Kiểm thử):**
  - Liên kết mượt mà từ Thời khóa biểu, Cổng đăng ký và Bảng điểm vào thẳng không gian học tập trực tuyến (`LearningPlayer`).
  - Hoàn thiện 15 bộ kiểm thử tự động (`40/40 unit tests PASS`) và tài liệu Đặc tả Kiểm thử Formal (`docs/SYSTEM_SPECIFICATION_AND_TEST_GUIDE.md`).

---

## 3. TỔNG HỢP CÁC TÍNH NĂNG NỔI BẬT CỦA WEBSITE (KEY FEATURES DEMO)

Khi thuyết trình và demo trực tiếp trên trình duyệt, có thể trình bày theo **4 kịch bản điểm nhấn** sau:

| STT | Phân hệ Demo | Tính năng trình diễn nổi bật | Giá trị Kỹ thuật & Nghiệp vụ |
| :-: | :--- | :--- | :--- |
| **1** | **Cổng Thông tin & Quản trị Học vụ (Admin)** | • Xem Bảng tin Học vụ phân loại theo tab & ghim công văn.<br>• Đăng nhập tài khoản Phòng Đào tạo (`admin@example.test`).<br>• Đóng/Mở cổng đăng ký học phần của Học kỳ `2026_1`. | Giao diện chuẩn cổng đại học; mọi thao tác quản trị đều kiểm tra CSRF và lưu vết vào bảng `audit_logs`. |
| **2** | **Đăng ký Tín chỉ & Thời khóa biểu (Sinh viên)** | • Đăng nhập Sinh viên (`student1@example.test` - MSSV `23020001`).<br>• Vào **Đăng ký Học phần**: Hệ thống tự động báo cảnh báo nếu lớp trùng Thứ/Tiết, hết chỗ hoặc vượt 24 tín chỉ.<br>• Mở **Thời khóa biểu Tuần**: Xem lưới tiết học trực quan và bấm vào môn học để vào lớp. | Xử lý tương tranh an toàn bằng `SELECT ... FOR UPDATE`; thuật toán kiểm tra giao khoảng tiết học chính xác. |
| **3** | **Học trực tuyến, Làm Quiz & Nộp Bài tập (LMS)** | • Xem bài giảng Video/PDF (Presigned URL).<br>• Làm bài thi **Trắc nghiệm (Quiz)** có đồng hồ đếm ngược, tự động lưu đáp án và chấm điểm ngay khi nộp.<br>• Nộp **Bài tập (Assignment)** theo phiên bản (`Revision 1, 2...`). | Chống gian lận tua video (>2x speed) và chống lộ đáp án trắc nghiệm trên đường truyền mạng (`Network DevTools`). |
| **4** | **Chấm bài, Sổ điểm & Bảng điểm CPA (Giảng viên & SV)** | • Giảng viên (`instructor1@example.test`) chấm điểm bài tập $\rightarrow$ Sinh viên nhận thông báo chuông đỏ tức thời.<br>• Giảng viên mở **Sổ điểm Lớp học phần**.<br>• Sinh viên mở **Kết quả Học tập (CPA)** xem điểm `10%-30%-60%`, Điểm chữ `A+..F` và xếp loại học lực. | Tự động đồng bộ tiến độ học tập từ LMS sang điểm học vụ đại học theo thời gian thực mà không cần nhập điểm thủ công. |

---

## 4. ĐỊNH HƯỚNG PHÁT TRIỂN TIẾP THEO (FUTURE ROADMAP)

Để mở rộng hệ thống từ quy mô MVP/University Portal hiện tại lên quy mô vận hành thực tế cho hàng chục nghìn sinh viên toàn trường, dự án đề xuất **5 hướng phát triển tiếp theo**:

1. **Quản lý Học phí & Cổng Thanh toán Không tiền mặt (Tuition & VietQR Billing):**
   - Tự động tính học phí học kỳ dựa trên tổng số tín chỉ sinh viên đã đăng ký ($\text{Học phí} = \sum \text{Tín chỉ học phí} \times \text{Đơn giá tín chỉ}$).
   - Tích hợp sinh mã QR động (**VietQR / VNPAY**) và đối soát thanh toán tự động qua Webhook.
2. **Điều kiện Tiên quyết & Chương trình Đào tạo Khung (Prerequisites & Curriculum Tree):**
   - Bổ sung đồ thị môn học tiên quyết / học trước / song hành (ví dụ: phải đạt $\ge D$ môn *Cấu trúc dữ liệu & Giải thuật* mới được đăng ký *Hệ cơ sở dữ liệu*).
   - Hiển thị cây tiến độ hoàn thành Chương trình đào tạo chuẩn (ví dụ: `130 tín chỉ` toàn khóa) để sinh viên theo dõi lộ trình xét tốt nghiệp.
3. **Chuyển đổi Video HLS Adaptive Bitrate & Phòng thi Chống Gian lận Nâng cao:**
   - Tích hợp `FFmpeg` trong `apps/worker` để tự động băm video MP4 sang chuẩn streaming **HLS (`.m3u8`)** nhiều độ phân giải (`360p/720p/1080p`).
   - Bổ sung chế độ toàn màn hình bắt buộc, trộn thứ tự câu hỏi/đáp án ngẫu nhiên theo từng sinh viên và cảnh báo khi chuyển tab trình duyệt trong lúc làm Quiz.
4. **Hạ tầng Phân tán & Khả năng Mở rộng Cao (High Availability & Distributed Scaling):**
   - Chuyển bộ đếm `LoginRateLimiter` từ bộ nhớ trong (in-memory) sang **Redis Distributed Rate Limiter** để chạy nhiều replica của `apps/api` phía sau Load Balancer.
   - Bổ sung **WebSockets / Server-Sent Events (SSE)** thay cho cơ chế polling thông báo để đẩy thông báo điểm số và công văn học vụ tức thời.
5. **Trợ lý Học tập AI (AI Academic & Learning Assistant - RAG):**
   - Tích hợp mô hình ngôn ngữ lớn (LLM + Vector Database `pgvector` trên PostgreSQL) tự động lập chỉ mục nội dung giáo trình PDF của từng lớp học phần, giúp sinh viên hỏi đáp kiến thức bài học và tư vấn lộ trình đăng ký tín chỉ tối ưu.

---

## 5. TÀI LIỆU THAM CHIẾU TRONG DỰ ÁN
- [README.md](./README.md): Hướng dẫn cài đặt và chạy dự án tại máy cá nhân.
- [docs/SYSTEM_SPECIFICATION_AND_TEST_GUIDE.md](./docs/SYSTEM_SPECIFICATION_AND_TEST_GUIDE.md): Đặc tả kỹ thuật Formal, công thức toán học và bộ kịch bản kiểm thử chi tiết.
- [docs/DEPLOYMENT_GUIDE.md](./docs/DEPLOYMENT_GUIDE.md): Hướng dẫn triển khai Docker Production và tài khoản Demo.
- [docs/PROJECT_STATUS.md](./docs/PROJECT_STATUS.md): Nhật ký chi tiết các mốc hoàn thành dự án (`I1..I7` & `U1..U5`).
- [docs/reports/functional-acceptance.md](./docs/reports/functional-acceptance.md): Báo cáo nghiệm thu chức năng hệ thống.
