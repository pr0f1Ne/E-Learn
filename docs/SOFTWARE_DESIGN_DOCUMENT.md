# TÀI LIỆU THIẾT KẾ HỆ THỐNG (SOFTWARE DESIGN DOCUMENT - SDD)
## DỰ ÁN: LEARNFLOW — HỆ THỐNG QUẢN LÝ HỌC TẬP & CỔNG THÔNG TIN ĐÀO TẠO ĐẠI HỌC TÍN CHỈ (UNIVERSITY PORTAL & LMS)

> **Phiên bản:** 2.0 (Production & University Portal Edition)  
> **Ngày cập nhật:** 13/11/2026  
> **Kiến trúc:** Full-stack TypeScript Modular Monorepo (`React 19 + Vite`, `NestJS 11`, `Prisma + PostgreSQL 17`, `Redis 8`, `MinIO S3`, `ClamAV Antivirus`, `Background Worker`)

---

## MỤC LỤC
1. [Tổng quan Hệ thống (System Overview)](#1-tổng-quan-hệ-thống-system-overview)
2. [Đặc tả Yêu cầu Hệ thống (SRS Summary)](#2-đặc-tả-yêu-cầu-hệ-thống-srs-summary)
3. [Kiến trúc Phần mềm (Software Architecture)](#3-kiến-trúc-phần-mềm-software-architecture)
4. [Thiết kế Cơ sở Dữ liệu (Database Design & ERD)](#4-thiết-kế-cơ-sở-dữ-liệu-database-design--erd)
5. [Thiết kế Chi tiết Luồng Nghiệp vụ & Thuật toán (Detailed Design)](#5-thiết-kế-chi-tiết-luồng-nghiệp-vụ--thuật-toán-detailed-design)
6. [Thiết kế Giao diện & Trải nghiệm Người dùng (UI/UX Design)](#6-thiết-kế-giao-diện--trải-nghiệm-người-dùng-uiux-design)
7. [Thiết kế Bảo mật & Xử lý Tương tranh (Security & Concurrency Design)](#7-thiết-kế-bảo-mật--xử-lý-tương-tranh-security--concurrency-design)
8. [Triển khai, Kiểm thử & Định hướng Mở rộng (Deployment, QA & Roadmap)](#8-triển-khai-kiểm-thử--định-hướng-mở-rộng-deployment-qa--roadmap)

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

## 5. THIẾT KẾ CHI TIẾT LUỒNG NGHIỆP VỤ & THUẬT TOÁN (DETAILED DESIGN)

### 5.1. Luồng Kiểm dịch Học liệu 2 Bước (Media Quarantine Pipeline)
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
Trong đó:
- $\text{Attendance}_{10} = \text{round}_1\left(\frac{\text{Số bài bắt buộc đã hoàn thành}}{\text{Tổng số bài bắt buộc}} \times 10\right)$.
- $\text{Assignment}_{10}$: Trung bình cộng điểm cao nhất của các bài tập trong lớp (quy về thang 10).
- $\text{Quiz}_{10}$: Trung bình cộng điểm cao nhất của các bài kiểm tra trắc nghiệm đã nộp (quy về thang 10).
- Điểm hệ 10 sau đó được ánh xạ sang Điểm chữ (`A+` $[9.0..10.0] \rightarrow 4.0$, `A` $[8.5..8.9] \rightarrow 3.7$, `B+` $[8.0..8.4] \rightarrow 3.5$, `B` $[7.0..7.9] \rightarrow 3.0$, `C+` $[6.5..6.9] \rightarrow 2.5$, `C` $[5.5..6.4] \rightarrow 2.0$, `D+` $[5.0..5.4] \rightarrow 1.5$, `D` $[4.0..4.9] \rightarrow 1.0$, `F` $[<4.0] \rightarrow 0.0$) và tính **CPA tích lũy toàn khóa** có trọng số theo số tín chỉ.

---

## 6. THIẾT KẾ GIAO DIỆN & TRẢI NGHIỆM NGƯỜI DÙNG (UI/UX DESIGN)

### 6.1. Ngôn ngữ Thiết kế (Design System & Tokens)
Giao diện được thiết kế theo chuẩn **Cổng Thông tin Đào tạo Đại học (UET Portal Style)** kết hợp không gian học tập hiện đại:
- **Bảng màu chủ đạo (Color Palette):**
  - **Primary Navy (`#003366` / `#0b1f3a`):** Thanh điều hướng trên cùng (Topbar), tiêu đề chính và nút hành động cấp 1.
  - **Accent Teal (`#087f76`):** Nhãn trạng thái hoạt động, thanh tiến độ học tập, điểm nhấn tương tác.
  - **Surface & Background (`#f3f7f5` / `#ffffff`):** Nền sáng trung tính giúp đọc tài liệu và xem bảng điểm thời gian dài không mỏi mắt.
  - **Semantic Colors:** Thành công `#159875` (Đạt / `READY`), Cảnh báo `#e5a22e` (Đang xử lý / Sắp hết giờ), Lỗi `#c84c4c` (Trùng lịch / Quá hạn / Học lại `F`).
- **Bố cục (Layout Architecture):**
  - **Màn hình Pre-login (Trước đăng nhập):** Chia 2 cột gồm **Bảng tin Công văn Học vụ** (bên trái, cho phép sinh viên xem thông báo chung mà chưa cần đăng nhập) và **Khung Đăng nhập / Đăng ký** (bên phải).
  - **Màn hình Post-login (Sau đăng nhập):** Cấu trúc App Shell gồm **Topbar Xanh Navy** (hiển thị tên trường, học kỳ hiện hành, chuông thông báo `NotificationBell`, thông tin MSSV/Vai trò) và **Sidebar Điều hướng** tùy biến theo từng phân quyền.

### 6.2. Sơ đồ Phân luồng Màn hình (Sitemap)
```mermaid
flowchart TD
    Root["Cổng Thông tin LearnFlow (/)"] --> PreLogin["Màn hình Pre-Login:\nBảng tin Học vụ + Form Đăng nhập"]
    Root --> PostLogin["App Shell (Đã đăng nhập)"]

    PostLogin --> Common["Phân hệ Chung"]
    Common --> News["Bảng tin Học vụ (AcademicAnnouncements)"]
    Common --> Profile["Hồ sơ Học vụ & Thẻ SV (AcademicProfile)"]
    Common --> Notif["Thông báo Thời gian thực (NotificationBell)"]

    PostLogin --> StudentFlow["Phân hệ Sinh viên (STUDENT)"]
    StudentFlow --> Reg["Đăng ký Học phần Tín chỉ (CourseRegistration)"]
    StudentFlow --> TKB["Thời khóa biểu Tuần dạng Lưới (Timetable)"]
    StudentFlow --> MyLearn["Lớp học phần của tôi (MyLearning)"]
    StudentFlow --> Player["Không gian Học tập (LearningPlayer:\nVideo/PDF + QuizPlayer + AssignmentPlayer)"]
    StudentFlow --> CPA["Kết quả Học tập & Bảng điểm CPA (StudentTranscript)"]

    PostLogin --> InstructorFlow["Phân hệ Giảng viên (INSTRUCTOR)"]
    InstructorFlow --> ManageCourse["Quản lý Lớp học phần & Học liệu (Courses / CourseDetail)"]
    InstructorFlow --> Authoring["Soạn Đề thi & Bài tập (QuizEditor / AssignmentEditor)"]
    InstructorFlow --> Gradebook["Sổ điểm Lớp học phần (CourseGradebook)"]

    PostLogin --> AdminFlow["Phân hệ Phòng Đào tạo (ADMIN)"]
    AdminFlow --> SemMgr["Quản lý Học kỳ & Đóng/Mở Cổng ĐK"]
    AdminFlow --> UserMgr["Quản lý Tài khoản, Cấp MSSV & Kiểm duyệt Lớp"]
```

---

## 7. THIẾT KẾ BẢO MẬT & XỬ LÝ TƯƠNG TRANH (SECURITY & CONCURRENCY DESIGN)

| Mối đe dọa / Rủi ro Kỹ thuật | Giải pháp Thiết kế trong LearnFlow | Tầng Thực thi |
| :--- | :--- | :--- |
| **Leo thang đặc quyền (Privilege Escalation)** | Schema đăng ký chỉ nhận `{ email, password }` với `.strict()`. Mọi trường dư thừa (`role: "ADMIN"`) lập tức bị chặn với mã `422`. | `packages/contracts` + `AuthController` |
| **Đánh cắp phiên & Tấn công CSRF** | Session token ngẫu nhiên 32 bytes chỉ lưu bản băm `SHA-256` trong DB; Cookie `HttpOnly`; mọi lệnh `POST/PUT/PATCH/DELETE` bắt buộc kèm `X-CSRF-Token` khớp `csrf_hash`. | `AuthService` + `PolicyService` |
| **Truy cập trái phép tài nguyên chéo (IDOR)** | Không tin tưởng ẩn/hiện trên UI. Mọi API học liệu, bài thi, sổ điểm đều kiểm tra `userId` sở hữu khóa học hoặc `Enrollment.status === 'ACTIVE'`. | `PolicyService` + `Courses/Learning/Quizzes` |
| **Lộ đáp án Trắc nghiệm trên đường truyền** | Tách biệt hoàn toàn DTO của Giảng viên và Sinh viên. API sinh viên tuyệt đối không select/trả về trường `isCorrect`. | `QuizzesService` + `packages/contracts` |
| **Đua tranh chỉ tiêu khi Đăng ký Tín chỉ (Race Condition)** | Sử dụng khóa dòng `SELECT ... FROM courses WHERE id = $1 FOR UPDATE` kết hợp ràng buộc `@@unique([userId, courseId])` và xử lý mã lỗi `P2002` lũy đẳng. | `CoursesController.enroll` + PostgreSQL |
| **Tải lên Mã độc giả dạng Tài liệu học tập** | Tải lên bucket cách ly (`quarantine`), kiểm tra chữ ký byte đầu (`%PDF-`, `ftyp`) và quét virus qua ClamAV daemon trước khi mở quyền truy cập. | `apps/worker` (`MediaProcessor`) |

---

## 8. TRIỂN KHAI, KIỂM THỬ & ĐỊNH HƯỚNG MỞ RỘNG (DEPLOYMENT, QA & ROADMAP)

### 8.1. Kiến trúc Triển khai Docker (Deployment Topology)
Hệ thống hỗ trợ cả môi trường phát triển cục bộ (`infra/compose.yaml`) và đóng gói Production (`infra/compose.prod.yaml`) với cơ chế kiểm tra sức khỏe sâu (`GET /api/v1/health/ready` xác minh kết nối thực tế tới PostgreSQL, Redis và S3 Bucket):
- **Web Frontend:** `:5173` (Dev) / Nginx Static Serving (Prod).
- **API Server:** `:3000` (`/api/v1/*`).
- **PostgreSQL 17:** `:15432` | **Redis 8:** `:16379` | **MinIO S3:** `:19000` (API) & `:19001` (Console) | **ClamAV:** `:3310`.

### 8.2. Chiến lược Đảm bảo Chất lượng (Quality Assurance)
- **Unit & Domain Tests (`Vitest`):** Kiểm thử toàn bộ các hàm tính toán cốt lõi (`40/40 tests PASS` trên 15 test suites): kiểm tra mật khẩu `scrypt`, `LoginRateLimiter`, hợp nhất khoảng thời gian xem video `mergeRanges`, kiểm tra điều kiện xuất bản khóa học, thuật toán trùng lịch học tín chỉ, và công thức quy đổi điểm chữ / CPA.
- **Integration & E2E Tests:** Kiểm thử tích hợp trực tiếp trên PostgreSQL, Redis, MinIO và ClamAV thật, bao phủ trọn vẹn vòng đời từ lúc Giảng viên tạo lớp $\rightarrow$ Tải PDF/MP4 $\rightarrow$ Quét virus $\rightarrow$ Xuất bản $\rightarrow$ Sinh viên đăng ký tín chỉ $\rightarrow$ Học & làm Quiz $\rightarrow$ Nộp bài tập $\rightarrow$ Chấm điểm & cập nhật CPA.

### 8.3. Định hướng Mở rộng Tương lai (Future Roadmap)
1. **Quản lý Học phí & Cổng Thanh toán VietQR:** Tự động tính học phí theo số tín chỉ đăng ký và gạch nợ tự động qua Webhook ngân hàng.
2. **Đồ thị Học phần Tiên quyết & Cây Chương trình Đào tạo:** Kiểm tra điều kiện môn học tiên quyết (Prerequisite) khi đăng ký tín chỉ và theo dõi tiến độ xét tốt nghiệp (130+ tín chỉ).
3. **Adaptive HLS Video Streaming (`FFmpeg`):** Băm nhỏ video sang chuẩn `.m3u8` đa độ phân giải (`360p/720p/1080p`) trong Worker.
4. **Trợ lý Học tập AI (RAG với `pgvector`):** Hỏi đáp trực tiếp trên nội dung giáo trình PDF của từng lớp học phần có trích dẫn số trang chính xác.
