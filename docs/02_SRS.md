# 02. Đặc tả Yêu cầu Phần mềm (SRS) & Ca sử dụng (Use Cases)

Tài liệu này hợp nhất và cập nhật đầy đủ nội dung từ đặc tả yêu cầu (`01_SRS`) và kịch bản ca sử dụng (`02_USE_CASES_AND_SCENARIOS`) phản ánh chính xác phiên bản hệ thống **LearnFlow University Web Portal & LMS** (từ Core LMS `I0–I6` đến `U1–U9` và tính năng Reset lượt thi Quiz).

---

## 1. Mục tiêu, Phạm vi & Bảng Thuật ngữ (Glossary)

### Mục tiêu
Xây dựng nền tảng **Cổng thông tin Đào tạo Đại học & LMS** cho phép Sinh viên đăng ký học phần theo tín chỉ, theo dõi cây CTĐT CN8, thanh toán học phí VietQR, học Video HLS/PDF riêng tư, làm Quiz 1 chiều có giám sát, nộp Assignment và xem bảng điểm GPA/CPA; Giảng viên quản lý lớp học phần, điểm danh `Roll Call`, thêm/xóa sinh viên qua Email/Gmail, chấm bài và reset lượt thi Quiz; Phòng Đào tạo (`ADMIN`) quản trị toàn bộ hệ thống với quyền bao trùm Giảng viên (`ADMIN > INSTRUCTOR`).

### Bảng Thuật ngữ (Glossary)

| Thuật ngữ | Định nghĩa |
| :--- | :--- |
| **Student (`STUDENT`)** | Sinh viên; chỉ truy cập dữ liệu cá nhân và các lớp học phần có `Enrollment = ACTIVE`. |
| **Instructor (`INSTRUCTOR`)** | Giảng viên phụ trách; soạn nội dung, quản lý danh sách lớp, điểm danh, chấm bài và reset lượt thi của lớp mình sở hữu. |
| **Administrator (`ADMIN`)** | Phòng Đào tạo / Quản trị viên; sở hữu toàn bộ quyền Giảng viên trên **mọi lớp học phần** cùng quyền quản trị học kỳ, bảng tin, học phí và điều tiết trạng thái lớp (`PUBLISHED / SUSPENDED / ARCHIVED`). |
| **Required Lesson Snapshot** | Tập `requiredLessonIds` và `structureVersion` được lưu tại bản ghi `Enrollment` để tính tiến độ ổn định. |
| **READY Asset** | Tệp học liệu (PDF/MP4) đã vượt qua kiểm tra dung lượng, magic bytes và quét mã độc ClamAV. |
| **Finalize (Quiz)** | Quá trình chuyển `QuizAttempt` sang `SUBMITTED` hoặc `EXPIRED` và chấm điểm duy nhất một lần trên server. |
| **Outbox Event** | Sự kiện nghiệp vụ ghi cùng transaction PostgreSQL để Worker xử lý bất đồng bộ (media validation, thông báo) an toàn, không mất dữ liệu. |

---

## 2. Ma trận Phân quyền (RBAC — `ADMIN > INSTRUCTOR > STUDENT`)

| Nhóm chức năng | Phòng Đào tạo (`ADMIN`) | Giảng viên (`INSTRUCTOR`) | Sinh viên (`STUDENT`) |
| :--- | :---: | :---: | :---: |
| Quản trị Học kỳ & Mở/Đóng cổng đăng ký tín chỉ | Toàn hệ thống | Xem | Xem |
| Đăng & Quản lý Bảng tin Phòng Đào tạo | Toàn hệ thống | Xem | Xem |
| Quản lý Lớp học phần (Tạo, Sửa, Thêm chương/bài, Tải học liệu) | **Mọi lớp học phần** | Lớp mình phụ trách | Không |
| Chuyển trạng thái lớp (`PUBLISHED`, `SUSPENDED`, `ARCHIVED`) | **Mọi trạng thái** | `DRAFT -> PUBLISHED` / `ARCHIVED` | Không |
| Quản lý danh sách lớp `People` (Thêm bằng Email/Gmail, Xóa SV) | **Mọi lớp** | Lớp mình phụ trách | Chỉ xem |
| Điểm danh `Roll Call Attendance` | **Mọi lớp** | Lớp mình phụ trách | Xem lịch sử cá nhân |
| Soạn Quiz, Assignment, Chấm bài & **Reset lượt thi Quiz** | **Mọi lớp** | Lớp mình phụ trách | Làm bài / Nộp bài |
| Xem Sổ điểm Lớp học phần (`Course Gradebook`) | **Mọi lớp** | Lớp mình phụ trách | Xem bảng điểm cá nhân |
| Quản lý Học phí & Xác nhận VietQR | Toàn hệ thống | Không | Xem & Thanh toán cá nhân |
| Đăng ký / Hủy học phần, Xem TKB Tuần, Cây CTĐT CN8 | Chỉ xem CTĐT (**không được đăng ký môn**) | Chỉ xem Lịch dạy & CTĐT (**không được đăng ký môn**) | Toàn quyền cá nhân |
| Trợ lý AI Tutor (RAG giáo trình, Cố vấn CN8, Điều phối) | Quản trị lớp + Copilot + Xem `/ai/metrics` | Quản trị lớp phụ trách + Copilot + Xem `/ai/metrics` | Hỏi đáp học liệu lớp đã ghi danh + Cố vấn CN8 |

---

## 3. Yêu cầu Chức năng (Functional Requirements)

| ID | Actor / Tiền điều kiện | Quy tắc nghiệp vụ & Kết quả mong đợi | Ngoại lệ / Tiêu chí chấp nhận | Độ ưu tiên |
| :--- | :--- | :--- | :--- | :---: |
| **FR-01** | `ADMIN`, `INSTRUCTOR` phụ trách | Quản lý vòng đời khóa học `DRAFT -> PUBLISHED -> ARCHIVED / SUSPENDED`; xuất bản cần mô tả hợp lệ và học liệu bắt buộc đạt `READY`. Cho phép thêm chương/bài/học liệu trên cả lớp `DRAFT` và `PUBLISHED`. | Giảng viên không sở hữu lớp trả `403/404`; thiếu học liệu bắt buộc trả `422`. | Must |
| **FR-02** | `STUDENT`; lớp `PUBLISHED` & cổng học kỳ mở | Đăng ký học phần theo tín chỉ (idempotent, khóa bi quan `SELECT ... FOR UPDATE`), kiểm tra đồng thời 5 quy tắc: cổng mở, chưa vượt sĩ số, tổng `<= 24` TC/kỳ, không trùng TKB `(dayOfWeek, startPeriod..endPeriod)`, thỏa mãn **môn tiên quyết CN8 - UET**. | Đăng ký đồng thời chỉ tạo 1 bản ghi; vi phạm sĩ số/tín chỉ/trùng lịch/tiên quyết trả `409 Conflict`. | Must |
| **FR-03** | `ADMIN`, `INSTRUCTOR` phụ trách, `STUDENT` đã ghi danh | Cấp Presigned URL ngắn hạn (5 phút) sau kiểm tra ACL cho tệp PDF và Video HLS ABR (`1080p/720p/360p`); API không proxy bytes trực tiếp. | URL hết hạn hoặc truy cập chéo khóa học bị chặn `403/404`. | Must |
| **FR-04** | `STUDENT` đã ghi danh | Ghi nhận tiến độ học liệu (`VIDEO_HEARTBEAT` / `PDF_COMPLETE`) chống trùng bằng `eventId` duy nhất, hợp nhất khoảng thời gian xem (`watchedRanges`), hoàn thành đơn điệu (`completedAt` không lùi). | Tua video nhanh quá ngưỡng, gửi trùng hoặc mở 2 tab không cộng sai tiến độ. | Must |
| **FR-05** | `STUDENT` đã ghi danh; `ADMIN`/`INSTRUCTOR` | Phòng thi Quiz 1 chiều (không quay lại câu trước; câu cuối chuyển thành *Nộp bài*), deadline do server quyết định, autosave từng đáp án, trộn đề/đáp án theo hạt giống phiên, giám sát chống gian lận (`TAB_HIDDEN`, `WINDOW_BLUR`, `FULLSCREEN_EXIT`, tự thu bài khi đạt ngưỡng). Admin/GV xem lượt thi và **reset lượt làm bài** theo từng SV hoặc cả lớp (ghi `AuditLog` + gửi `Notification`). | Không lộ `isCorrect` cho sinh viên; nộp/lưu sau deadline bị từ chối; SV gọi API reset trả `403`. | Must |
| **FR-06** | `STUDENT` & `ADMIN`/`INSTRUCTOR` | Nộp bài tập tự luận tạo phiên bản bất biến (`revision` 1, 2, ...), tệp đính kèm phải đạt `READY` trước hạn nộp; Giảng viên/Admin chấm điểm `0..100` kèm nhận xét. | Nộp trễ hạn, tệp chưa `READY` hoặc chấm trên revision cũ trả lỗi tương ứng. | Must |
| **FR-07** | `ADMIN`, `INSTRUCTOR`, `STUDENT` | Không gian lớp học phần chuẩn **UET Courses (Canvas LMS)** 2 cột với Left Panel đầy đủ (`Home`, `Announcements`, `Attendance`, `Assignments`, `Discussions`, `Grades`, `People`, `Files`, `Syllabus`, `Outcomes`, `Quizzes`, `Modules`, `Collaborations`, `Class Notebook`, `Course Settings`, `GIFT/QTI Converter`). | Thống nhất giao diện từ cả *Lớp học phần của tôi* và *Quản lý Lớp học phần*; xuất QTI 2.1 hỗ trợ câu hỏi nhiều đáp án (`cardinality="multiple"`). | Must |
| **FR-08** | `ADMIN`, `INSTRUCTOR` phụ trách | Quản lý danh sách lớp `People`: thêm sinh viên bằng **Email / Gmail** (tự tạo tài khoản `STUDENT` mới nếu Gmail chưa tồn tại) hoặc xóa khỏi lớp; **Điểm danh `Roll Call Attendance`** (`PRESENT=1.0`, `LATE=0.75`, `EXCUSED=0.75`, `ABSENT=0.0`) tự động đồng bộ vào Sổ điểm lớp (`10% Chuyên cần + 30% Bài tập + 60% Quiz`) và Bảng điểm GPA/CPA (`A+..F`, hệ 4). | Thêm/xóa sinh viên ghi `AuditLog`; không cho xóa giảng viên chủ lớp; công thức điểm chuyên cần chính xác tới 1 chữ số thập phân. | Must |
| **FR-09** | `STUDENT`, `ADMIN` | Tự động lập hóa đơn học phí theo số tín chỉ đăng ký, sinh mã **VietQR** đối soát duy nhất và xác nhận thanh toán. | Thanh toán lại hóa đơn đã trả đảm bảo idempotent, không thu trùng. | Must |
| **FR-10** | Mọi vai trò | Đăng ký tài khoản luôn gán vai trò `STUDENT`; phiên dùng `HttpOnly; SameSite=Lax` Cookie + `X-CSRF-Token` Double-Submit; chống dò mật khẩu qua Redis Rate-Limiter; đẩy thông báo thời gian thực qua SSE + Redis Pub/Sub. | Truyền `role: "ADMIN"` trong body đăng ký bị bỏ qua/từ chối; thiếu CSRF trả `403`; vượt ngưỡng đăng nhập trả `429`. | Must |
| **FR-11** | Mọi vai trò (phân quyền theo role) | **Trợ lý AI Điều phối & RAG Tutor**: tìm kiếm học liệu PDF theo quyền truy cập lớp (`pgvector` + Fallback Lexical) kèm trích dẫn trang; LangGraph đa tác tử (`RAG_TUTOR`, `ACADEMIC_ADVISOR`, `PORTAL_OPS`); chốt chặn ngoài phạm vi (Pre-guard + System Prompt + RAG Abstention Gate), chống Prompt Injection, khóa giải đề khi đang thi Quiz `IN_PROGRESS` và xác nhận 2 bước (Human-in-the-Loop) với thao tác nhạy cảm. | Student không gọi được tool quản trị (`403`) và không RAG được lớp chưa ghi danh; câu hỏi ngoài phạm vi hoặc tấn công Prompt Injection bị từ chối ở tầng `0 token`; rate limit 30 req/5 phút/user. | Should |
| **FR-12** | `ADMIN`, `INSTRUCTOR` phụ trách | **AI Instructor Copilot & Observability**: sinh đề trắc nghiệm GIFT Moodle từ học liệu PDF, gợi ý chấm điểm Assignment theo Rubric, tóm tắt luồng Thảo luận lớp; giám sát `latencyMs`, `inputTokens/outputTokens`, chi phí USD ước tính qua `GET /api/v1/ai/metrics`. | Student gọi endpoint Copilot hoặc `/ai/metrics` bị chặn `403`; tự động fallback cục bộ nếu Gemini gián đoạn. | Should |

---

## 4. Danh mục Ca sử dụng (Use Cases) & Kịch bản Chính

| Mã UC | Tên Ca sử dụng | Actor | Luồng chính | Hậu điều kiện | Nhánh ngoại lệ chính |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **UC-01** | Quản trị & Xuất bản Lớp học phần | `ADMIN`, `INSTRUCTOR` | Tạo bản nháp -> Thêm chương/bài -> Tải PDF/MP4 qua vùng cách ly -> Chờ `READY` -> Xuất bản (`PUBLISHED`) | Lớp hiển thị trên cổng đăng ký | Non-owner `403`; tệp nhiễm độc/sai định dạng -> `FAILED` |
| **UC-02** | Đăng ký Học phần (Tín chỉ) | `STUDENT` | Tìm lớp -> Bấm đăng ký -> Transaction kiểm tra 5 quy tắc (sĩ số, 24 TC, TKB, tiên quyết CN8) | Tạo `Enrollment = ACTIVE` + snapshot bài bắt buộc | Race condition khóa `FOR UPDATE`; trùng lịch/thiếu tiên quyết `409` |
| **UC-03** | Học tập Video HLS / PDF & Tiến độ | `STUDENT` | Mở lớp -> Xin Presigned URL -> Tải trực tiếp từ MinIO -> Gửi heartbeat / đánh dấu đã đọc | Cập nhật `LessonProgress` đơn điệu (`<= 100%`) | URL hết hạn -> xin URL mới; gửi trùng `eventId` -> bỏ qua an toàn |
| **UC-04** | Thi trắc nghiệm 1 chiều & Reset lượt | `STUDENT`, `ADMIN`, `INSTRUCTOR` | Bắt đầu lượt -> Autosave -> Chuyển câu 1 chiều -> Nộp bài -> Chấm điểm server. Admin/GV xem lượt & Reset nếu cần | Lưu điểm, `AuditLog`, thông báo SSE | Chạm ngưỡng vi phạm -> tự thu bài; lưu sau deadline -> `422` |
| **UC-05** | Nộp & Chấm Bài tập (Assignment) | `STUDENT`, `ADMIN`, `INSTRUCTOR` | Tải tệp `READY` -> Nộp tạo `revision` -> GV/Admin chấm điểm & nhận xét | Lưu điểm, cập nhật Sổ điểm & gửi thông báo | Nộp sau hạn chót bị từ chối; non-owner `403` |
| **UC-06** | Quản lý Lớp `People` & Điểm danh `Roll Call` | `ADMIN`, `INSTRUCTOR` | Thêm SV qua Email/Gmail hoặc xóa SV -> Tạo buổi điểm danh -> Tích trạng thái & lưu | Đồng bộ sĩ số, điểm chuyên cần hệ 10 & GPA/CPA | Email không hợp lệ `422`; tài khoản đích là GV/Admin `409` |
| **UC-07** | Thanh toán Học phí VietQR | `STUDENT`, `ADMIN` | Xem hóa đơn tín chỉ -> Quét/xác nhận VietQR -> Cập nhật trạng thái `PAID` | Ghi nhận `TuitionPayment` & khóa thanh toán lặp | Hóa đơn đã thanh toán không thu trùng |
| **UC-08** | Quản trị Học vụ & Kiểm toán | `ADMIN` | Mở/đóng cổng học kỳ, đăng bảng tin, điều tiết trạng thái lớp (`SUSPENDED`/`ARCHIVED`) | Hiệu lực ngay ở request kế tiếp + ghi `AuditLog` | Thiếu CSRF `403`; vai trò thấp hơn `403` |
| **UC-09** | Hỏi đáp AI Tutor & Copilot | `STUDENT`, `INSTRUCTOR`, `ADMIN` | Gửi yêu cầu SSE -> Kiểm tra thi/Injection/Scope -> RAG `pgvector` có trích dẫn hoặc gọi tool (xác nhận 2 bước nếu xóa/reset) -> Ghi telemetry token/cost | Trả lời bám sát tài liệu kèm trích dẫn trang; cập nhật `/api/v1/ai/metrics` | Ngoài phạm vi/Injection -> từ chối `0 token`; sai quyền -> `403`; hết quota -> `LOCAL_FALLBACK` |

---

## 5. Sơ đồ Máy trạng thái (State Machines)

### Vòng đời Lớp học phần (`Course.status`)
```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PUBLISHED: publish [hợp lệ]
  PUBLISHED --> ARCHIVED: GV phụ trách / Admin lưu trữ
  PUBLISHED --> SUSPENDED: Admin tạm ngưng
  SUSPENDED --> PUBLISHED: Admin khôi phục
  ARCHIVED --> [*]
```

### Quy trình Xác thực Học liệu (`MediaAsset.status`)
```mermaid
stateDiagram-v2
  [*] --> QUARANTINED
  QUARANTINED --> PROCESSING: complete [HEAD metadata khớp]
  PROCESSING --> READY: Magic bytes + ClamAV sạch (+ HLS nếu MP4)
  PROCESSING --> FAILED: Lỗi định dạng hoặc phát hiện mã độc
```

### Vòng đời Lượt thi Quiz (`QuizAttempt.status`)
```mermaid
stateDiagram-v2
  [*] --> IN_PROGRESS
  IN_PROGRESS --> SUBMITTED: Nộp bài hoặc tự thu bài do vi phạm
  IN_PROGRESS --> EXPIRED: Hết thời gian server
  SUBMITTED --> [*]: (Hoặc Admin/GV Reset lượt)
  EXPIRED --> [*]: (Hoặc Admin/GV Reset lượt)
```

---

## 6. Yêu cầu Phi chức năng (Non-Functional Requirements)

| Mã | Nhóm | Yêu cầu cụ thể |
| :--- | :--- | :--- |
| **NFR-01** | Bảo mật | Session lưu dạng `HttpOnly; SameSite=Lax`, chỉ lưu băm SHA-256 trong DB; mọi thao tác ghi bắt buộc `X-CSRF-Token`; tải học liệu bằng Presigned URL TTL 5–10 phút; quét mã độc ClamAV; không lộ `isCorrect` ở API học viên. |
| **NFR-02** | Hiệu năng & Mở rộng | Redis Cache-Aside (`X-Cache: HIT/MISS`) cho tải đọc lớn, phát video HLS Adaptive Bitrate (`1080p/720p/360p`) qua Object Storage + CDN (`CDN_BASE_URL`), thông báo thời gian thực SSE + Redis Pub/Sub, Rate-Limiter phân tán Redis, chiến lược Autoscale stateless API & BullMQ Worker. |
| **NFR-03** | Trải nghiệm & Tiếng Việt | Giao diện 100% tiếng Việt, font **Be Vietnam Pro** tự lưu trữ nội bộ (WOFF2 offline đủ dấu tiếng Việt ở độ đậm `400–800`), tương thích Desktop và Mobile (`>= 360px`). |
| **NFR-04** | Khả năng kiểm toán | Ghi nhận đầy đủ `actorId`, `action`, `resourceType`, `resourceId`, `requestId`, `metadata` đã lọc thông tin nhạy cảm vào bảng `audit_logs`. |
