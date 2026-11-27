# TÀI LIỆU THIẾT KẾ HỆ THỐNG (SOFTWARE DESIGN DOCUMENT - SDD)
## DỰ ÁN: LEARNFLOW — HỆ THỐNG QUẢN LÝ HỌC TẬP & CỔNG THÔNG TIN ĐÀO TẠO ĐẠI HỌC TÍN CHỈ (UNIVERSITY PORTAL & LMS)

> **Phiên bản:** 2.1 (Production & University Portal Edition — Kèm Hình ảnh Thiết kế & Minh họa Chức năng)  
> **Ngày cập nhật:** 13/11/2026  
> **Kiến trúc:** Full-stack TypeScript Modular Monorepo (`React 19 + Vite`, `NestJS 11`, `Prisma + PostgreSQL 17`, `Redis 8`, `MinIO S3`, `ClamAV Antivirus`, `Background Worker`)

---

## MỤC LỤC
1. [Tổng quan Hệ thống (System Overview)](#1-tổng-quan-hệ-thống-system-overview)
2. [Đặc tả Yêu cầu Hệ thống (SRS Summary)](#2-đặc-tả-yêu-cầu-hệ-thống-srs-summary)
3. [Kiến trúc Phần mềm (Software Architecture)](#3-kiến-trúc-phần-mềm-software-architecture)
4. [Thiết kế Cơ sở Dữ liệu (Database Design & ERD)](#4-thiết-kế-cơ-sở-dữ-liệu-database-design--erd)
5. [Thiết kế Chi tiết Luồng Nghiệp vụ, Máy Trạng thái & Thuật toán](#5-thiết-kế-chi-tiết-luồng-nghiệp-vụ-máy-trạng-thái--thuật-toán)
6. [Thiết kế Hệ thống Giao diện (UI/UX Design System)](#6-thiết-kế-hệ-thống-giao-diện-uiux-design-system)
7. [Hình ảnh Minh họa Chi tiết các Phân hệ Chức năng (Functional Walkthrough)](#7-hình-ảnh-minh-họa-chi-tiết-các-phân-hệ-chức-năng-functional-walkthrough)
8. [Thiết kế Bảo mật & Xử lý Tương tranh (Security & Concurrency Design)](#8-thiết-kế-bảo-mật--xử-lý-tương-tranh-security--concurrency-design)
9. [Triển khai, Kiểm thử Tự động & Định hướng Mở rộng (Deployment, QA & Roadmap)](#9-triển-khai-kiểm-thử-tự-động--định-hướng-mở-rộng-deployment-qa--roadmap)

---

## 1. TỔNG QUAN HỆ THỐNG (SYSTEM OVERVIEW)

### 1.1. Bối cảnh & Bài toán Thực tiễn
Tại các trường đại học đào tạo theo học chế tín chỉ hiện nay (như mô hình UET - ĐHQGHN), hạ tầng phần mềm giáo dục thường bị phân mảnh thành hai hệ thống độc lập:
1. **Cổng thông tin Đào tạo Học vụ (Academic Portal):** Phục vụ quản lý hồ sơ sinh viên (MSSV), công văn học vụ, mở cổng đăng ký lớp học phần tín chỉ, xếp thời khóa biểu tuần và tra cứu bảng điểm tích lũy (GPA/CPA).
2. **Hệ thống Quản lý Học tập Trực tuyến (E-Learning LMS):** Phục vụ đăng tải bài giảng Video/PDF, theo dõi tiến độ học, tổ chức thi trắc nghiệm trực tuyến (Quiz) và nộp/chấm bài tập (Assignment).

Sự tách rời này gây bất cập lớn: giảng viên phải nhập điểm thủ công từ LMS sang cổng học vụ; sinh viên phải đăng nhập nhiều nơi; dữ liệu chuyên cần và kết quả đánh giá không đồng bộ theo thời gian thực.

### 1.2. Giải pháp LearnFlow (University Portal Edition)
**LearnFlow** hợp nhất trọn vẹn **Cổng Đào tạo Tín chỉ Đại học** và **Nền tảng LMS Bảo mật Cao** vào một hệ thống duy nhất:
- **Đồng bộ xuyên suốt:** Từ lúc Phòng Đào tạo mở học kỳ $\rightarrow$ Giảng viên mở lớp học phần & tải học liệu qua vùng cách ly diệt virus $\rightarrow$ Sinh viên đăng ký tín chỉ (có kiểm tra trùng lịch & trần 24 tín chỉ) $\rightarrow$ Học tập trực tuyến trên Thời khóa biểu $\rightarrow$ Tự động tổng hợp sổ điểm thành phần (`10% Chuyên cần - 30% Bài tập - 60% Kiểm tra`) và quy đổi Điểm chữ (`A+` đến `F`), GPA/CPA hệ 4.

![Bản đồ luồng nghiệp vụ tổng thể theo 3 vai trò](<./design/05/Bản đồ luồng theo vai trò.png>)
*Hình 1.1: Bản đồ luồng nghiệp vụ tổng thể liên thông giữa Khách (Public), Sinh viên (Student), Giảng viên (Instructor) và Quản trị viên (Admin).*

---

## 2. ĐẶC TẢ YÊU CẦU HỆ THỐNG (SRS SUMMARY)

### 2.1. Phân quyền Tác nhân (Actors & RBAC Matrix)
Hệ thống phục vụ 3 nhóm người dùng với cơ chế kiểm soát truy cập nghiêm ngặt tại tầng API (`Session + Role + Resource Ownership/Enrollment`):

| Chức năng / Phân hệ | Sinh viên (`STUDENT`) | Giảng viên (`INSTRUCTOR`) | Quản trị / Phòng ĐT (`ADMIN`) |
| :--- | :---: | :---: | :---: |
| **Bảng tin Học vụ (`Announcements`)** | Xem, lọc theo danh mục | Xem, lọc theo danh mục | Đăng tin, sửa, xóa, ghim công văn |
| **Quản lý Học kỳ (`Semesters`)** | Xem học kỳ hiện hành | Xem danh mục học kỳ | Tạo học kỳ, đặt kỳ hiện hành, Đóng/Mở cổng ĐK |
| **Hồ sơ Học vụ (`Academic Profile`)** | Xem Thẻ SV điện tử, sửa Họ tên/Khoa/Khóa | Cập nhật hồ sơ giảng viên | Cấp/chỉnh sửa MSSV (`studentCode`), khóa/mở TK |
| **Lớp học phần (`Courses`)** | Xem danh mục lớp `PUBLISHED` | Tạo lớp, cấu hình lịch học/tín chỉ, xuất bản | Kiểm duyệt trạng thái (`PUBLISHED`/`ARCHIVED`/`SUSPENDED`) |
| **Học liệu số (`Media Pipeline`)** | Phát Video/PDF qua Presigned URL (5 phút) | Tải lên vùng cách ly, đợi quét ClamAV `READY` | Giám sát trạng thái hạ tầng lưu trữ |
| **Đăng ký Tín chỉ & Thời khóa biểu** | Đăng ký / Hủy học phần, xem TKB lưới tuần | Xem danh sách sinh viên đăng ký lớp sở hữu | Quản lý cấu hình cổng đăng ký toàn trường |
| **Học tập & Đánh giá (`LMS`)** | Xem bài giảng, làm Quiz, nộp Assignment | Soạn đề Quiz, giao Assignment, chấm điểm | Không can thiệp nội dung bài nộp riêng tư |
| **Sổ điểm & Bảng điểm (`Gradebook/CPA`)** | Xem bảng điểm cá nhân, điểm chữ, CPA hệ 4/10 | Xem & xuất Sổ điểm tổng hợp của lớp phụ trách | Xem thống kê tổng quan hệ thống |

### 2.2. Yêu cầu Phi chức năng (Non-Functional Requirements)
- **Bảo mật (Security):** Mật khẩu băm `scrypt` (salt 16 bytes + `timingSafeEqual`); Session lưu DB dưới dạng băm `SHA-256` kèm Cookie `HttpOnly, SameSite=Lax`; chống CSRF bằng cơ chế **Double-Submit Token** (`X-CSRF-Token`) xoay vòng; chống Brute-force (`5 lần sai / 15 phút`); chống leo thang đặc quyền bằng Zod `.strict()`.
- **Toàn vẹn & Chống gian lận (Integrity & Anti-Cheat):**
  - Không bao giờ trả trường `isCorrect` của câu hỏi trắc nghiệm về phía trình duyệt sinh viên.
  - Video heartbeat kiểm tra tốc độ xem thực tế (chặn tua nhanh $>2\times$ tốc độ thực) và hợp nhất khoảng thời gian xem (`mergeRanges`), hoàn thành khi đạt $\ge 90\%$ thời lượng.
  - Tệp tải lên bắt buộc kiểm tra kích thước, chữ ký nhị phân (**Magic Bytes** `%PDF-` / `ftyp`) và quét virus **ClamAV** trước khi chuyển sang bucket riêng tư.
- **Tương tranh & Độ tin cậy (Concurrency & Reliability):** Sử dụng khóa dòng bi quan (`SELECT ... FOR UPDATE`) khi đăng ký học phần có giới hạn sĩ số; mô hình **Transactional Outbox** đảm bảo thông báo không bị thất thoát khi xử lý bất đồng bộ.

---

## 3. KIẾN TRÚC PHẦN MỀM (SOFTWARE ARCHITECTURE)

### 3.1. Kiến trúc Tổng thể (System Context & Containers)
Hệ thống được thiết kế theo kiến trúc **Modular Monolith kết hợp Background Worker** trên nền tảng **TypeScript Monorepo (`pnpm workspaces`)**, tách biệt rõ **Control Plane** (API điều khiển nghiệp vụ) và **Media Data Plane** (luồng truyền tải tệp dung lượng lớn trực tiếp qua S3 Presigned URL).

```mermaid
flowchart LR
    subgraph Client["Tầng Trình duyệt (apps/web - React 19 + Vite)"]
        PortalUI["Giao diện Cổng Đại học\n(Bảng tin, ĐK Tín chỉ, TKB, CPA)"]
        LMSUI["Không gian Học tập LMS\n(Video/PDF Player, Quiz, Assignment)"]
    end

    subgraph AppTier["Tầng Ứng dụng (Node.js 24 LTS)"]
        API["NestJS 11 API Server (:3000)\nAuth, Courses, Academic, Gradebook,\nLearning, Quizzes, Assignments"]
        Worker["Background Worker (apps/worker)\nMedia Quarantine Scanner &\nOutbox Notification Dispatcher"]
    end

    subgraph DataInfra["Tầng Hạ tầng & Dữ liệu (Docker Compose)"]
        PG[("PostgreSQL 17 (:15432)\nNguồn dữ liệu sự thật duy nhất")]
        Redis[("Redis 8 (:16379)\nCache & Rate-Limit / Queue")]
        MinIO[("MinIO S3 Storage (:19000)\nQuarantine & Private Buckets")]
        ClamAV["ClamAV Antivirus (:3310)\nTCP INSTREAM Malware Scan"]
    end

    PortalUI <-->|"REST API (/api/v1/*)\nCookie HttpOnly + X-CSRF-Token"| API
    LMSUI <-->|"REST API (/api/v1/*)"| API
    LMSUI <-->|"PUT/GET Bytes trực tiếp\n(Presigned URL TTL 5-15m)"| MinIO

    API <-->|"Prisma ORM (ACID Transaction)"| PG
    API <--> Redis
    API <-->|"Cấp Presigned URL"| MinIO

    Worker <-->|"Poll Outbox & Media Jobs"| PG
    Worker <-->|"Đọc Quarantine / Chép sang Private"| MinIO
    Worker <-->|"Quét luồng byte"| ClamAV
```

### 3.2. Cấu trúc Monorepo & Phân rã Module
1. **`packages/contracts`:** Chứa toàn bộ Zod schemas (`.strict()`) và TypeScript types dùng chung cho cả Web, API và Worker. Đảm bảo hợp đồng dữ liệu nhất quán 100% và loại bỏ trường nhạy cảm (`isCorrect`, `passwordHash`).
2. **`packages/db`:** Quản lý Prisma Schema, Migrations (`prisma migrate deploy`), Database Client và kịch bản khởi tạo dữ liệu mẫu (`seed.ts`).
3. **`apps/api` (`NestJS 11`):** Chia thành 10 module nghiệp vụ độc lập:
   - `AuthModule`: Đăng ký, đăng nhập, quản lý phiên, CSRF, Rate-limiter, RBAC `PolicyService` và quản trị tài khoản (`AdminUsersController`).
   - `AnnouncementsModule`: Quản lý công văn, thông báo học vụ (`HOC_VU`, `LICH_THI`, `DANG_KY_HOC`, `THONG_BAO_CHUNG`).
   - `AcademicModule`: Quản lý danh mục Học kỳ (`Semester`), đóng/mở cổng đăng ký và hồ sơ học vụ MSSV.
   - `CoursesModule`: Quản lý vòng đời lớp học phần, cấu trúc Chương/Bài học, kiểm tra điều kiện xuất bản, đăng ký tín chỉ và Thời khóa biểu.
   - `LearningModule`: Cấp quyền phát học liệu riêng tư và xử lý sự kiện tiến độ học tập đơn điệu.
   - `QuizzesModule`: Quản lý ngân hàng câu hỏi, phiên làm bài có giới hạn thời gian và chấm điểm tự động.
   - `AssignmentsModule`: Quản lý bài tập, nộp bài đa phiên bản (`revision`) và chấm điểm của giảng viên.
   - `GradebookModule`: Động cơ tính điểm tổng kết học phần `10%-30%-60%`, quy đổi điểm chữ và tính CPA toàn khóa.
   - `DashboardModule` & `NotificationsModule`: Thống kê số liệu theo vai trò và trung tâm thông báo trong ứng dụng.
4. **`apps/worker`:** Tiến trình chạy nền xử lý 2 tác vụ:
   - `MediaProcessor`: Kiểm dịch tệp từ `quarantineBucket` $\rightarrow$ kiểm tra kích thước & Magic Bytes $\rightarrow$ quét ClamAV $\rightarrow$ chuyển sang `privateBucket`.
   - `OutboxProcessor`: Đọc các sự kiện `OutboxEvent` chưa xử lý (`QUIZ_ATTEMPT_SUBMITTED`, `ASSIGNMENT_SUBMITTED`, `ASSIGNMENT_GRADED`) để tạo bản ghi `Notification` cho người nhận (idempotent).
5. **`apps/web` (`React 19 + Vite`):** Giao diện Single-Page Application (SPA) theo thiết kế Cổng thông tin Đào tạo Đại học UET.

![Đặc tả kỹ thuật và bàn giao triển khai hệ thống](<./design/05/Đặc tả & bàn giao triển khai.png>)
*Hình 3.1: Tổng quan đặc tả kỹ thuật, cấu trúc trạng thái và quy chuẩn bàn giao triển khai hệ thống LearnFlow.*

---

## 4. THIẾT KẾ CƠ SỞ DỮ LIỆU (DATABASE DESIGN & ERD)

### 4.1. Sơ đồ Quan hệ Thực thể (Entity-Relationship Diagram)
Cơ sở dữ liệu PostgreSQL 17 gồm **18 bảng (models)** và **8 kiểu liệt kê (enums)**, sử dụng khóa chính `UUID` và dấu thời gian chuẩn `timestamptz` (UTC):

```mermaid
erDiagram
    USER ||--o{ SESSION : "maintains"
    USER ||--o{ COURSE : "owns (Instructor)"
    USER ||--o{ ENROLLMENT : "registers (Student)"
    USER ||--o{ QUIZ_ATTEMPT : "takes"
    USER ||--o{ ASSIGNMENT_SUBMISSION : "submits"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ ACADEMIC_ANNOUNCEMENT : "authors (Admin)"
    USER ||--o{ AUDIT_LOG : "triggers"

    SEMESTER ||--o{ COURSE : "groups"
    COURSE ||--o{ COURSE_MODULE : "contains"
    COURSE ||--o{ ENROLLMENT : "has"
    COURSE ||--o{ MEDIA_ASSET : "stores"

    COURSE_MODULE ||--o{ LESSON : "orders"
    LESSON ||--o{ LESSON_VERSION : "versions"
    MEDIA_ASSET ||--o{ LESSON_VERSION : "attaches"

    LESSON ||--o| QUIZ : "defines"
    QUIZ ||--o{ QUIZ_QUESTION : "contains"
    QUIZ_QUESTION ||--o{ QUIZ_OPTION : "offers"
    QUIZ ||--o{ QUIZ_ATTEMPT : "records"
    QUIZ_ATTEMPT ||--o{ QUIZ_ATTEMPT_ANSWER : "stores"

    LESSON ||--o| ASSIGNMENT : "defines"
    ASSIGNMENT ||--o{ ASSIGNMENT_SUBMISSION : "receives"
    MEDIA_ASSET ||--o{ ASSIGNMENT_SUBMISSION : "attaches"

    ENROLLMENT ||--o{ LESSON_PROGRESS : "tracks"
    ENROLLMENT ||--o{ PROGRESS_EVENT : "logs"
```

### 4.2. Đặc tả các Bảng Dữ liệu Trọng tâm
1. **`users`:** Lưu định danh người dùng, `email` (unique), `password_hash`, `role` (`STUDENT` | `INSTRUCTOR` | `ADMIN`), `status` (`ACTIVE` | `LOCKED`), `student_code` (MSSV/Mã CB - unique), `full_name`, `cohort` (Khóa/Lớp), `department` (Khoa/Viện).
2. **`semesters`:** Quản lý học kỳ (`code` VD: `2026_1`, `name`, `is_current`, `registration_open`, `start_date`, `end_date`).
3. **`courses`:** Đại diện cho một **Lớp học phần** gồm thông tin LMS (`slug`, `title`, `description`, `status`, `structure_version`) và thông tin học vụ tín chỉ (`course_code` VD: `INT2204_1`, `credits`, `max_students`, `day_of_week` [2..7], `start_period` [1..12], `end_period` [1..12], `room`, `semester_id`).
4. **`enrollments`:** Ràng buộc duy nhất `@@unique([userId, courseId])`. Lưu `structure_version` và bản chụp `required_lesson_ids` (JSON) tại thời điểm đăng ký để đảm bảo mẫu số tính tiến độ không bị thay đổi.
5. **`lesson_progress` & `progress_events`:** Lưu danh sách đoạn thời gian đã xem `watched_ranges` (`[[start, end], ...]`), `resume_position`, `last_seq` và mốc `completed_at`.
6. **`quizzes`, `quiz_questions`, `quiz_options`, `quiz_attempts`, `quiz_attempt_answers`:** Quản lý đề thi, câu hỏi, phương án (`is_correct` chỉ lưu ở DB/Server), lượt làm bài (`@@unique([quizId, userId, attemptNo])`) và câu trả lời của từng lượt.
7. **`assignments`, `assignment_submissions`:** Quản lý hạn nộp `due_date`, thang điểm `max_score`, `pass_score` và lịch sử các phiên bản nộp bài bất biến (`@@unique([assignmentId, userId, revision])`).
8. **`outbox_events`, `notifications`, `audit_logs`:** Đảm bảo tính khả quan (observability), nhật ký kiểm toán bất biến (append-only) và truyền thông điệp bất đồng bộ an toàn.

---

## 5. THIẾT KẾ CHI TIẾT LUỒNG NGHIỆP VỤ, MÁY TRẠNG THÁI & THUẬT TOÁN

### 5.1. Thiết kế Máy Trạng thái (State Machines) của Hệ thống
Hệ thống định nghĩa rõ các trạng thái giao diện và backend cho 4 luồng quan trọng nhất: **Xác thực**, **Kiểm dịch Tệp tải lên**, **Quyền truy cập Bài học**, và **Phòng thi Trắc nghiệm (Quiz Autosave)**.

#### A. Máy trạng thái Xác thực & Phiên đăng nhập (Authentication States)
![Thiết kế trạng thái xác thực và phiên đăng nhập](<./design/05/Trạng thái/Xác thực.png>)
*Hình 5.1: Các trạng thái xử lý đăng nhập, cảnh báo lỗi trường dữ liệu, khóa tạm thời do quá giới hạn thử mật khẩu (Rate-Limit 429) và hết hạn phiên.*

#### B. Luồng Kiểm dịch Học liệu 2 Bước (Media Quarantine Pipeline)
```mermaid
sequenceDiagram
    participant Inst as Giảng viên / Sinh viên
    participant API as NestJS API
    participant QBucket as MinIO (Quarantine Bucket)
    participant Worker as Background Worker
    participant ClamAV as ClamAV (:3310)
    participant PBucket as MinIO (Private Bucket)

    Inst->>API: 1. POST /media/upload-intent (kind, mimeType, sizeBytes)
    API->>API: Kiểm tra quyền & giới hạn (PDF <= 50MB, MP4 <= 500MB)
    API-->>Inst: Trả về Presigned PUT URL (Quarantine) + assetId (QUARANTINED)
    Inst->>QBucket: 2. PUT trực tiếp luồng byte tệp lên Quarantine Bucket
    Inst->>API: 3. POST /media/:assetId/complete
    API->>Worker: Chuyển trạng thái PROCESSING & kích hoạt kiểm dịch
    Worker->>QBucket: 4. Đọc stream tệp từ Quarantine
    Worker->>Worker: 5. Đối chiếu sizeBytes, băm SHA-256 & kiểm tra Magic Bytes (%PDF- / ftyp)
    Worker->>ClamAV: 6. Quét virus qua giao thức TCP INSTREAM
    alt Tệp Sạch & Hợp lệ
        Worker->>PBucket: 7a. Sao chép sang Private Bucket & xóa khỏi Quarantine
        Worker->>API: Cập nhật trạng thái MediaAsset = READY
    else Phát hiện Mã độc hoặc Giả mạo Định dạng
        Worker->>QBucket: 7b. Xóa tệp độc hại
        Worker->>API: Cập nhật trạng thái MediaAsset = FAILED
    end
```

![Thiết kế trạng thái tệp tải lên và nộp bài](<./design/05/Trạng thái/Tệp tải lên & nộp bài.png>)
*Hình 5.2: Máy trạng thái kiểm dịch tệp tải lên (`QUARANTINED` $\rightarrow$ `PROCESSING` $\rightarrow$ `READY` | `FAILED`) và trạng thái nộp bài tập theo phiên bản.*

#### C. Máy trạng thái Quyền truy cập Bài học & Phát Học liệu (Lesson & ACL States)
![Thiết kế trạng thái bài học và quyền truy cập](<./design/05/Trạng thái/Bài học & quyền truy cập.png>)
*Hình 5.3: Các trạng thái phát Video/PDF qua Presigned URL, tự động làm mới token khi hết hạn và chặn truy cập trái phép (403 Forbidden).*

#### D. Máy trạng thái Làm bài Trắc nghiệm & Lưu tự động (Quiz & Autosave States)
![Thiết kế trạng thái Quiz và lưu câu trả lời](<./design/05/Trạng thái/Quiz & lưu câu trả lời.png>)
*Hình 5.4: Cơ chế đồng bộ thời gian thực khi làm bài Quiz: Đang lưu (Saving), Đã lưu (Saved), Lỗi kết nối (Retry) và Hết giờ tự động đóng bài (Expired).*

---

### 5.2. Thuật toán Đăng ký Tín chỉ & Chống Trùng Thời khóa biểu
Khi sinh viên đăng ký lớp học phần $T$ trong học kỳ $S$, hệ thống thực thi giao dịch khóa dòng (`SELECT ... FOR UPDATE`) và kiểm tra 4 điều kiện bất biến:
1. **Cổng đăng ký mở:** $S.\text{registrationOpen} = \text{true}$.
2. **Còn chỉ tiêu sĩ số:** $\text{count}(\text{ACTIVE enrollments của } T) < T.\text{maxStudents}$.
3. **Không trùng lịch học (`hasScheduleOverlap`):** Với mọi lớp học phần $E$ mà sinh viên đã đăng ký trong cùng học kỳ $S$, nếu cùng ngày trong tuần ($E.\text{dayOfWeek} = T.\text{dayOfWeek}$) thì khoảng tiết học không được giao nhau:
   $$\text{Overlap}(E, T) \iff (E.\text{dayOfWeek} = T.\text{dayOfWeek}) \land (E.\text{startPeriod} \le T.\text{endPeriod}) \land (T.\text{startPeriod} \le E.\text{endPeriod})$$
4. **Không vượt trần tín chỉ học kỳ:**
   $$\sum_{E \in \text{Active}(S)} E.\text{credits} + T.\text{credits} \le 24$$

### 5.3. Thuật toán Theo dõi Tiến độ Video Đơn điệu (`progress.ts`)
- **Chống sự kiện cũ (Sequence Monotonicity):** Mọi heartbeat có `seq <= current.lastSeq` đều bị bỏ qua để tránh ghi lùi dữ liệu khi mạng trễ.
- **Chống tua nhanh (Anti-Speedhack):** Với khoảng xem $\Delta_{\text{video}} = \text{endSec} - \text{startSec}$ và thời gian thực trôi qua giữa 2 lần gửi $\Delta_{\text{wall}}$, hệ thống bắt buộc:
  $$\Delta_{\text{video}} \le 30 \quad \land \quad \Delta_{\text{video}} \le \max(5, 2 \times \Delta_{\text{wall}} + 2)$$
- **Hợp nhất đoạn xem (`mergeRanges`):** Các đoạn $[s_i, e_i]$ được sắp xếp và gộp các khoảng giao nhau. Khi tổng thời lượng không trùng lặp $\sum (e_i - s_i) \ge 0.9 \times \text{durationSec}$, bài học được đánh dấu hoàn thành vĩnh viễn (`completedAt`).

### 5.4. Động cơ Tính Điểm Học phần & Quy đổi CPA Tích lũy
Điểm tổng kết hệ 10 của mỗi học phần được tính tự động theo thời gian thực từ kết quả học tập trên LMS:
$$\text{FinalScore}_{10} = \text{round}_1\left(0.1 \times \text{Attendance}_{10} + 0.3 \times \text{Assignment}_{10} + 0.6 \times \text{Quiz}_{10}\right)$$
- Điểm hệ 10 sau đó được ánh xạ sang Điểm chữ (`A+` $[9.0..10.0] \rightarrow 4.0$, `A` $[8.5..8.9] \rightarrow 3.7$, `B+` $[8.0..8.4] \rightarrow 3.5$, `B` $[7.0..7.9] \rightarrow 3.0$, `C+` $[6.5..6.9] \rightarrow 2.5$, `C` $[5.5..6.4] \rightarrow 2.0$, `D+` $[5.0..5.4] \rightarrow 1.5$, `D` $[4.0..4.9] \rightarrow 1.0$, `F` $[<4.0] \rightarrow 0.0$) và tính **CPA tích lũy toàn khóa** có trọng số theo số tín chỉ.

---

## 6. THIẾT KẾ HỆ THỐNG GIAO DIỆN (UI/UX DESIGN SYSTEM)

### 6.1. Ngôn ngữ Thiết kế & Design Tokens
Giao diện kết hợp phong cách **Cổng Thông tin Đào tạo Đại học (UET Portal Style)** với bộ quy chuẩn Design Tokens đồng nhất:
- **Bảng màu chủ đạo (Color Palette):**
  - **Primary Navy (`#003366` / `#0b1f3a`):** Thanh điều hướng trên cùng (Topbar), tiêu đề chính và nút hành động cấp 1.
  - **Accent Teal (`#087f76`):** Nhãn trạng thái hoạt động, thanh tiến độ học tập, điểm nhấn tương tác.
  - **Surface & Background (`#f3f7f5` / `#ffffff`):** Nền sáng trung tính giúp đọc tài liệu và xem bảng điểm thời gian dài không mỏi mắt.
  - **Semantic Colors:** Thành công `#159875` (Đạt / `READY`), Cảnh báo `#e5a22e` (Đang xử lý / Sắp hết giờ), Lỗi `#c84c4c` (Trùng lịch / Quá hạn / Học lại `F`).

![Nền tảng Design Tokens của LearnFlow](<./design/00/Nền tảng LearnFlow.png>)
*Hình 6.1: Hệ thống Design Tokens (Màu sắc, Typography, Spacing, Grid và Elevation) của LearnFlow.*

### 6.2. Thư viện Thành phần Giao diện (Component Library & Variants)
![Thư viện thành phần và các biến thể trạng thái](<./design/00/Thành phần & biến thể.png>)
*Hình 6.2: Các biến thể trạng thái của Button, Input, Badge, Card, Modal và Progress Bar.*

![Thư viện components gốc dùng chung toàn hệ thống](<./design/00/Thư viện components gốc.png>)
*Hình 6.3: Thư viện các khối giao diện gốc (Navigation, Course Cards, Tables, Player Controls, Notification Items).*

---

## 7. HÌNH ẢNH MINH HỌA CHI TIẾT CÁC PHÂN HỆ CHỨC NĂNG (FUNCTIONAL WALKTHROUGH)

### 7.1. Phân hệ Cổng Thông tin Chung & Xác thực (Public Portal & Authentication)
Khi truy cập hệ thống, người dùng có thể xem ngay thông tin giới thiệu, tra cứu danh mục học phần mở và thực hiện Đăng nhập / Đăng ký tài khoản sinh viên an toàn.

![Giao diện Trang chủ Cổng thông tin LearnFlow](<./design/01/Trang chủ.png>)
*Hình 7.1: Giao diện Trang chủ (Landing Page) và Cổng thông tin Đào tạo LearnFlow.*

![Giao diện Đăng nhập trên Desktop](<./design/01/Đăng nhập/Desktop.png>)
*Hình 7.2: Giao diện Đăng nhập hệ thống (xác thực Cookie HttpOnly & cấp CSRF Token).*

![Giao diện Đăng ký tài khoản Sinh viên trên Desktop](<./design/01/Đăng ký/Desktop.png>)
*Hình 7.3: Giao diện Đăng ký tài khoản (mặc định gán quyền `STUDENT` với cơ chế kiểm tra mật khẩu mạnh $\ge 12$ ký tự).*

---

### 7.2. Phân hệ Sinh viên — Khám phá Khóa học, Đăng ký Tín chỉ & Tiến độ Học tập
Sau khi đăng nhập, sinh viên được cung cấp bảng điều khiển tổng quan tiến độ học tập, cổng đăng ký lớp học phần tín chỉ, thời khóa biểu tuần và không gian học tập trực tuyến.

![Bảng điều khiển Tổng quan Sinh viên](<./design/02/Tổng quan/Desktop.png>)
*Hình 7.4: Màn hình Tổng quan Sinh viên (Student Dashboard) hiển thị tiến độ học phần, bài học đang học dở và hạn nộp bài sắp tới.*

![Danh mục Khám phá và Đăng ký Lớp học phần](<./design/02/Khám phá khóa học/Desktop.png>)
*Hình 7.5: Giao diện Danh mục Lớp học phần & Cổng Đăng ký Tín chỉ (hỗ trợ tìm kiếm, lọc học kỳ và kiểm tra sĩ số).*

![Chi tiết Lớp học phần khi chưa đăng ký](<./design/02/Chi tiết khóa học/Chưa đăng ký.png>)
*Hình 7.6: Trang Chi tiết Lớp học phần (hiển thị đề cương chương mục, thông tin tín chỉ, lịch học và nút Đăng ký học phần).*

![Danh sách Lớp học phần của tôi](<./design/02/Khóa học của tôi.png>)
*Hình 7.7: Màn hình "Khóa học của tôi" (`MyLearning`) theo dõi phần trăm hoàn thành của từng lớp học phần đã đăng ký.*

---

### 7.3. Phân hệ Không gian Học tập Trực tuyến — Video Player, PDF, Quiz & Assignment
Không gian học tập (`LearningPlayer`) hỗ trợ xem bài giảng Video MP4 (có chống tua nhanh và lưu vị trí xem dở), đọc giáo trình PDF, làm bài kiểm tra trắc nghiệm đếm ngược và nộp bài tập theo phiên bản.

![Trình phát Bài học Video trực tuyến](<./design/02/Bài học video/Desktop.png>)
*Hình 7.8: Giao diện Học Video trực tuyến qua Presigned URL kèm cây thư mục Chương/Bài học và theo dõi tiến độ tự động.*

![Chế độ Tập trung khi xem bài giảng](<./design/02/Bài học/Chế độ tập trung.png>)
*Hình 7.9: Chế độ Tập trung (Focus Mode) thu gọn thanh điều hướng để tối ưu không gian xem bài giảng.*

![Trình đọc Giáo trình PDF trực tuyến](<./design/02/Bài học PDF.png>)
*Hình 7.10: Giao diện đọc tài liệu PDF trực tuyến và xác nhận hoàn thành bài đọc.*

![Giao diện Phòng thi Trắc nghiệm Quiz đang làm bài](<./design/02/Quiz/Đang làm bài.png>)
*Hình 7.11: Giao diện Phòng thi Trắc nghiệm (Quiz Player) với đồng hồ đếm ngược chuẩn Server UTC và trạng thái tự động lưu đáp án.*

![Giao diện Kết quả bài thi Trắc nghiệm sau khi nộp](<./design/02/Quiz/Kết quả được xác nhận.png>)
*Hình 7.12: Màn hình Kết quả bài thi Quiz được chấm tự động tại máy chủ ngay sau khi nộp bài.*

![Giao diện Nộp bài tập và Lịch sử phiên bản Revision](<./design/02/Bài tập & lịch sử phiên bản.png>)
*Hình 7.13: Giao diện Nộp bài tập lớn (Assignment) hỗ trợ tải tệp qua kiểm dịch ClamAV, quản lý lịch sử phiên bản (`Revision 1, 2...`) và xem nhận xét của giảng viên.*

![Trung tâm Thông báo và Hồ sơ Học vụ Sinh viên](<./design/02/Thông báo.png>)
*Hình 7.14: Trung tâm Thông báo thời gian thực (`Notifications`) cập nhật ngay khi có kết quả chấm bài hoặc thông báo lớp học phần.*

![Hồ sơ Tài khoản và Thẻ Sinh viên](<./design/02/Tài khoản.png>)
*Hình 7.15: Giao diện Quản lý Hồ sơ Học vụ cá nhân (MSSV, Khoa/Viện, Khóa học và bảo mật tài khoản).*

---

### 7.4. Phân hệ Giảng viên — Quản trị Lớp học phần, Soạn Đề thi & Chấm bài
Giảng viên sở hữu không gian làm việc chuyên biệt gồm 6 tab để biên tập cấu trúc môn học, tải học liệu, thiết kế ngân hàng câu hỏi trắc nghiệm, chấm bài tập theo phiên bản và xuất sổ điểm lớp học phần.

![Bảng điều khiển Tổng quan Giảng viên](<./design/03/Tổng quan giảng viên.png>)
*Hình 7.16: Màn hình Tổng quan Giảng viên (`Instructor Dashboard`) thống kê số lượng lớp phụ trách, học viên đăng ký và bài nộp chờ chấm.*

![Không gian quản trị Lớp học phần 6 Tab của Giảng viên](<./design/03/Không gian khóa học/Sáu tab.png>)
*Hình 7.17: Không gian làm việc 6 Tab của Giảng viên: Tổng quan, Chương trình học, Học liệu Media, Đề thi Quiz, Bài tập Assignment và Sổ điểm Học viên.*

![Kiểm tra điều kiện và Xác nhận Xuất bản Lớp học phần](<./design/03/Kiểm tra & xác nhận xuất bản.png>)
*Hình 7.18: Hộp thoại kiểm tra điều kiện xuất bản (`validatePublish`) đảm bảo mọi học liệu bắt buộc đã đạt trạng thái `READY` (sạch virus) trước khi mở lớp.*

![Giao diện Chấm bài tập theo Phiên bản Revision v2](<./design/03/Chấm bài/Phiên bản v2.png>)
*Hình 7.19: Giao diện Chấm điểm và Phản hồi Bài tập cho từng phiên bản nộp bài (`Revision v2`) của sinh viên.*

![Giao diện Trình soạn thảo Đề thi Trắc nghiệm thực tế](<../qa-automation/screenshots/i4_01_quiz_editor.png>)
*Hình 7.20: Ảnh chụp thực tế công cụ Soạn thảo Đề thi Trắc nghiệm (`QuizEditor`) trên trình duyệt khi chạy kiểm thử tự động.*

---

### 7.5. Phân hệ Quản trị viên / Phòng Đào tạo — Phân quyền, Kiểm duyệt & Nhật ký Kiểm toán
Phòng Đào tạo / Quản trị viên (`ADMIN`) quản lý toàn bộ vòng đời học kỳ, danh sách người dùng, cấp phát MSSV, điều tiết trạng thái khóa học và giám sát nhật ký kiểm toán (`AuditLog`).

![Giao diện Quản lý Người dùng và Cấp quyền của Admin](<./design/04/Người dùng.png>)
*Hình 7.21: Giao diện Quản lý Danh sách Người dùng, lọc theo vai trò/trạng thái và khóa/mở khóa tài khoản.*

![Giao diện Phân quyền, Kiểm duyệt Khóa học và Nhật ký Kiểm toán](<./design/04/Phân quyền, kiểm duyệt & nhật ký.png>)
*Hình 7.22: Giao diện Kiểm duyệt Trạng thái Lớp học phần (`PUBLISHED` / `ARCHIVED` / `SUSPENDED`) và Tra cứu Nhật ký Kiểm toán (`AuditLog`) bất biến.*

![Hộp thoại Xác nhận Thay đổi Vai trò có ghi vết Audit](<./design/04/Xác nhận thay đổi vai trò.png>)
*Hình 7.23: Hộp thoại xác nhận nâng/hạ quyền người dùng (`STUDENT` $\leftrightarrow$ `INSTRUCTOR` $\leftrightarrow$ `ADMIN`) bắt buộc xác thực CSRF và ghi nhận vào bảng `audit_logs`.*

---

## 8. THIẾT KẾ BẢO MẬT & XỬ LÝ TƯƠNG TRANH (SECURITY & CONCURRENCY DESIGN)

| Mối đe dọa / Rủi ro Kỹ thuật | Giải pháp Thiết kế trong LearnFlow | Tầng Thực thi |
| :--- | :--- | :--- |
| **Leo thang đặc quyền (Privilege Escalation)** | Schema đăng ký chỉ nhận `{ email, password }` với `.strict()`. Mọi trường dư thừa (`role: "ADMIN"`) lập tức bị chặn với mã `422`. | `packages/contracts` + `AuthController` |
| **Đánh cắp phiên & Tấn công CSRF** | Session token ngẫu nhiên 32 bytes chỉ lưu bản băm `SHA-256` trong DB; Cookie `HttpOnly`; mọi lệnh `POST/PUT/PATCH/DELETE` bắt buộc kèm `X-CSRF-Token` khớp `csrf_hash`. | `AuthService` + `PolicyService` |
| **Truy cập trái phép tài nguyên chéo (IDOR)** | Không tin tưởng ẩn/hiện trên UI. Mọi API học liệu, bài thi, sổ điểm đều kiểm tra `userId` sở hữu khóa học hoặc `Enrollment.status === 'ACTIVE'`. | `PolicyService` + `Courses/Learning/Quizzes` |
| **Lộ đáp án Trắc nghiệm trên đường truyền** | Tách biệt hoàn toàn DTO của Giảng viên và Sinh viên. API sinh viên tuyệt đối không select/trả về trường `isCorrect`. | `QuizzesService` + `packages/contracts` |
| **Đua tranh chỉ tiêu khi Đăng ký Tín chỉ (Race Condition)** | Sử dụng khóa dòng `SELECT ... FROM courses WHERE id = $1 FOR UPDATE` kết hợp ràng buộc `@@unique([userId, courseId])` và xử lý mã lỗi `P2002` lũy đẳng. | `CoursesController.enroll` + PostgreSQL |
| **Tải lên Mã độc giả dạng Tài liệu học tập** | Tải lên bucket cách ly (`quarantine`), kiểm tra chữ ký byte đầu (`%PDF-`, `ftyp`) và quét virus qua ClamAV daemon trước khi mở quyền truy cập. | `apps/worker` (`MediaProcessor`) |

---

## 9. TRIỂN KHAI, KIỂM THỬ TỰ ĐỘNG & ĐỊNH HƯỚNG MỞ RỘNG (DEPLOYMENT, QA & ROADMAP)

### 9.1. Kiến trúc Triển khai Docker (Deployment Topology)
Hệ thống hỗ trợ cả môi trường phát triển cục bộ (`infra/compose.yaml`) và đóng gói Production (`infra/compose.prod.yaml`) với cơ chế kiểm tra sức khỏe sâu (`GET /api/v1/health/ready` xác minh kết nối thực tế tới PostgreSQL, Redis và S3 Bucket):
- **Web Frontend:** `:5173` (Dev) / Nginx Static Serving (Prod).
- **API Server:** `:3000` (`/api/v1/*`).
- **PostgreSQL 17:** `:15432` | **Redis 8:** `:16379` | **MinIO S3:** `:19000` (API) & `:19001` (Console) | **ClamAV:** `:3310`.

### 9.2. Chiến lược Đảm bảo Chất lượng (Quality Assurance)
- **Unit & Domain Tests (`Vitest`):** Kiểm thử toàn bộ các hàm tính toán cốt lõi (`40/40 tests PASS` trên 15 test suites): kiểm tra mật khẩu `scrypt`, `LoginRateLimiter`, hợp nhất khoảng thời gian xem video `mergeRanges`, kiểm tra điều kiện xuất bản khóa học, thuật toán trùng lịch học tín chỉ, và công thức quy đổi điểm chữ / CPA.
- **Integration & E2E Tests:** Kiểm thử tích hợp trực tiếp trên PostgreSQL, Redis, MinIO và ClamAV thật, bao phủ trọn vẹn vòng đời từ lúc Giảng viên tạo lớp $\rightarrow$ Tải PDF/MP4 $\rightarrow$ Quét virus $\rightarrow$ Xuất bản $\rightarrow$ Sinh viên đăng ký tín chỉ $\rightarrow$ Học & làm Quiz $\rightarrow$ Nộp bài tập $\rightarrow$ Chấm điểm & cập nhật CPA.

### 9.3. Định hướng Mở rộng Tương lai (Future Roadmap)
1. **Quản lý Học phí & Cổng Thanh toán VietQR:** Tự động tính học phí theo số tín chỉ đăng ký và gạch nợ tự động qua Webhook ngân hàng.
2. **Đồ thị Học phần Tiên quyết & Cây Chương trình Đào tạo:** Kiểm tra điều kiện môn học tiên quyết (Prerequisite) khi đăng ký tín chỉ và theo dõi tiến độ xét tốt nghiệp (130+ tín chỉ).
3. **Adaptive HLS Video Streaming (`FFmpeg`):** Băm nhỏ video sang chuẩn `.m3u8` đa độ phân giải (`360p/720p/1080p`) trong Worker.
4. **Trợ lý Học tập AI (RAG với `pgvector`):** Hỏi đáp trực tiếp trên nội dung giáo trình PDF của từng lớp học phần có trích dẫn số trang chính xác.
