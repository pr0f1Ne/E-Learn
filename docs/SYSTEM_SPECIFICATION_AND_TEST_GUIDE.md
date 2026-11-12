# ĐẶC TẢ KỸ THUẬT FORMAL & BỘ KỊCH BẢN KIỂM THỬ (TEST SPECIFICATION) — HỆ THỐNG ĐÀO TẠO & CỔNG ĐẠI HỌC LEARNFLOW (UET PORTAL)

> **Nguyên tắc thiết kế tài liệu kiểm thử:**
> Toàn bộ đặc tả và kịch bản kiểm thử trong tài liệu này được xây dựng **trực tiếp từ bài toán nghiệp vụ, hợp đồng dữ liệu đầu vào/đầu ra (`packages/contracts`), ràng buộc toàn vẹn cơ sở dữ liệu (`packages/db/prisma/schema.prisma`), máy trạng thái (State Machines), công thức toán học và logic xử lý trong mã nguồn (`apps/api`, `apps/worker`)**.
> Tài liệu **KHÔNG** viết dựa trên kết quả quan sát giao diện khi chạy thử (empirical output), nhằm đảm bảo tính khách quan, độ chính xác tuyệt đối theo đặc tả bài toán và khả năng phát hiện lỗi biên (boundary), lỗi bảo mật (security/RBAC/CSRF) cũng như lỗi tương tranh (concurrency/idempotency).

---

## PHẦN 1: ĐẶC TẢ HÌNH THỨC, RÀNG BUỘC DỮ LIỆU & QUY TẮC NGHIỆP VỤ (FORMAL SPECIFICATION)

### 1.1. Mô hình Phân quyền (RBAC), Xác thực (Session) & Bảo mật (CSRF / Rate-Limit)
Nguồn đối chiếu: `packages/contracts/src/index.ts`, `apps/api/src/auth/auth.service.ts`, `apps/api/src/auth/login-rate-limiter.service.ts`, `apps/api/src/auth/policy.service.ts`.

1. **Tập vai trò (`UserRole`) & Trạng thái tài khoản (`UserStatus`):**
   - `UserRole` $\in \{\text{STUDENT}, \text{INSTRUCTOR}, \text{ADMIN}\}$. Mặc định khi đăng ký mới (`POST /api/v1/auth/register`): `role = STUDENT`, `status = ACTIVE`.
   - `UserStatus` $\in \{\text{ACTIVE}, \text{LOCKED}\}$. Nếu `status === 'LOCKED'`, mọi thao tác đăng nhập (`login`) hoặc xác thực phiên (`authenticate`) đều phải bị từ chối với mã `403 Forbidden` (`"Tài khoản đã bị khóa."`).
2. **Hợp đồng dữ liệu Đăng ký & Đăng nhập (Strict Schema):**
   - `registerRequestSchema`: `z.object({ email: z.email().max(320), password: z.string().min(12).max(128) }).strict()`.
   - `loginRequestSchema`: `z.object({ email: z.email().max(320), password: z.string().min(1).max(128) }).strict()`.
   - **Bất biến chống leo thang đặc quyền (Privilege Escalation Invariant):** Do sử dụng `.strict()`, bất kỳ payload đăng ký nào truyền thêm trường ngoài `email` và `password` (ví dụ `role: "ADMIN"` hoặc `status: "ACTIVE"`) đều bị từ chối ở tầng schema với mã `422 Unprocessable Entity`.
   - Chuẩn hóa email: `email.trim().toLowerCase()` trước khi lưu hoặc truy vấn.
3. **Mật khẩu & Phiên đăng nhập (Session / Cookie / CSRF):**
   - Mật khẩu không bao giờ lưu dạng rõ; được băm bằng `scrypt` với salt ngẫu nhiên 16 bytes theo định dạng: `scrypt$<salt_base64url>$<derived_64bytes_base64url>` và so sánh bằng `timingSafeEqual`.
   - Khi đăng ký/đăng nhập thành công, hệ thống sinh:
     - `token` (32 bytes random `base64url`) gắn vào cookie `learnflow_session` (`HttpOnly; SameSite=Lax; Path=/; Max-Age=604800` — 7 ngày).
     - `csrfToken` (24 bytes random `base64url`) trả về trong JSON body `{ user, csrfToken }`.
   - Trong bảng `sessions`, hệ thống **chỉ lưu mã băm `SHA-256` dạng hex** của session token (`id_hash`) và CSRF token (`csrf_hash`).
   - **Quy tắc CSRF Double-Submit:** Mọi request thay đổi trạng thái (`POST`, `PUT`, `PATCH`, `DELETE`, trừ `register` và `login`) đều bắt buộc gửi header `X-CSRF-Token`. Hàm `assertCsrf` kiểm tra `sha256(supplied) === session.csrfHash`; nếu thiếu hoặc sai lệch $\rightarrow$ `403 Forbidden` (`"CSRF token không hợp lệ."`).
   - Khi gọi `GET /api/v1/auth/me` (`refreshSession`), hệ thống xoay vòng (rotate) `csrfToken` mới và cập nhật `csrf_hash` trong DB.
4. **Giới hạn tần suất đăng nhập (Brute-Force Rate Limiter):**
   - Khóa định danh: `key = "${ip}:${normalizedEmail}"`.
   - Cửa sổ trượt cố định: `15 phút` (`15 * 60_000` ms), ngưỡng tối đa `5` lần thất bại.
   - Khi `window.count >= 5` và `now < window.resetAt`, mọi nỗ lực đăng nhập tiếp theo trên cùng `key` bị chặn ngay trước khi truy vấn DB với mã `429 Too Many Requests` (`"Quá nhiều lần đăng nhập thất bại."`). Đăng nhập thành công trước khi chạm ngưỡng sẽ xóa bộ đếm (`clear(key)`).

---

### 1.2. Máy trạng thái (State Machines) của Hệ thống

#### A. Máy trạng thái Học phần / Lớp học phần (`CourseStatus`)
Nguồn: `apps/api/src/courses/courses.controller.ts`, `apps/api/src/courses/publish-validation.ts`.
- Tập trạng thái: `DRAFT` (mặc định) $\rightarrow$ `PUBLISHED` $\rightarrow$ `ARCHIVED` | `SUSPENDED`.
- **Chuyển trạng thái `DRAFT` $\rightarrow$ `PUBLISHED` (`POST /api/v1/courses/:courseId/publish`):**
  - Chỉ `INSTRUCTOR` sở hữu khóa học (`course.ownerId === user.id`) được phép thực hiện.
  - Phải thỏa mãn hàm kiểm tra `validatePublish(course, lessons)`:
    1. `course.title.trim().length > 0` và `course.description.trim().length > 0`.
    2. Có ít nhất `1` bài học bắt buộc (`lessons.filter(l => l.required).length > 0`).
    3. Mọi bài học bắt buộc (`required === true`) phải có `type` $\in \{\text{VIDEO}, \text{PDF}\}$, đã gắn `activeVersion`, và `activeVersion.mediaAsset` phải thỏa mãn đồng thời 4 điều kiện:
       - `mediaAsset.status === 'READY'`
       - `mediaAsset.kind === lesson.type`
       - `mediaAsset.courseId === course.id`
       - `mediaAsset.ownerId === course.ownerId`
    - Nếu vi phạm bất kỳ điều kiện nào $\rightarrow$ `422 Unprocessable Entity`.
- **Đóng băng cấu trúc (Structure Freeze Invariant):**
  - Thao tác thêm Chương (`POST /api/v1/courses/:courseId/modules`) hoặc thêm Bài học (`POST /api/v1/courses/:courseId/modules/:moduleId/lessons`) chỉ hợp lệ khi:
    - `course.status === 'DRAFT'` VÀ số lượng học viên đang đăng ký `ACTIVE` bằng `0` (`enrollmentCount === 0`).
    - Nếu `course.status !== 'DRAFT'` hoặc `enrollmentCount > 0` $\rightarrow$ `409 Conflict`.
- **Chuyển trạng thái qua `POST /api/v1/courses/:courseId/status`:**
  - `INSTRUCTOR` sở hữu khóa học chỉ được chuyển sang `ARCHIVED`.
  - `ADMIN` được phép chuyển sang `PUBLISHED`, `ARCHIVED`, hoặc `SUSPENDED`. Mọi thay đổi đều phải ghi `AuditLog` (`action = COURSE_STATUS_<STATUS>`) trong cùng transaction.

#### B. Máy trạng thái Học liệu & Hàng đợi Kiểm dịch (`MediaStatus`)
Nguồn: `apps/api/src/courses/media.service.ts`, `apps/api/src/courses/media-validation.ts`, `apps/worker/src/media-processor.ts`.
- Tập trạng thái: `QUARANTINED` (mặc định khi khởi tạo upload) $\rightarrow$ `PROCESSING` $\rightarrow$ `READY` | `FAILED`.
- **Ràng buộc kích thước & định dạng (`initiateMediaUploadSchema`):**
  - `kind = 'VIDEO'` $\iff$ `mimeType = 'video/mp4'` VÀ $0 < \text{sizeBytes} \le 500 \times 1024 \times 1024$ (500 MB).
  - `kind = 'PDF'` $\iff$ `mimeType = 'application/pdf'` VÀ $0 < \text{sizeBytes} \le 50 \times 1024 \times 1024$ (50 MB).
- **Quy trình kiểm dịch (`validateMedia`):**
  1. Đọc luồng byte từ bucket cách ly (`quarantineBucket`), đếm tổng số byte thực tế (`sizeBytes`) và băm `SHA-256` (`sha256`).
  2. Kiểm tra `sizeBytes === expected.sizeBytes`.
  3. Kiểm tra **Magic Bytes** ở phần đầu tệp (header):
     - Với `PDF`: 5 byte đầu tiên `[0..5]` phải khớp chuỗi ASCII `"%PDF-"`.
     - Với `VIDEO` (`MP4`): 4 byte tại vị trí `[4..8]` phải khớp chuỗi ASCII `"ftyp"`.
  4. Quét mã độc qua `MediaScanner` (ClamAV `INSTREAM`) trên chính luồng byte vừa đọc.
  5. Chỉ khi kích thước khớp, magic bytes hợp lệ và ClamAV trả về `'clean'`, tệp mới được sao chép sang `privateBucket`, xóa khỏi `quarantineBucket` và chuyển `status = 'READY'`. Nếu bất kỳ bước nào thất bại $\rightarrow$ `status = 'FAILED'`.

#### C. Máy trạng thái Lần làm bài Trắc nghiệm (`QuizAttemptStatus`)
Nguồn: `apps/api/src/quizzes/quizzes.service.ts`.
- Tập trạng thái: `IN_PROGRESS` $\rightarrow$ `SUBMITTED` | `EXPIRED`.
- Khi bắt đầu làm bài (`startAttempt`):
  - Nếu có một attempt đang `IN_PROGRESS` và chưa quá hạn (`now <= deadlineAt`), trả về lại chính attempt đó (không tạo bản ghi mới).
  - Nếu attempt `IN_PROGRESS` đã quá hạn (`now > deadlineAt`), hệ thống tự động chuyển attempt đó sang `EXPIRED`, sau đó kiểm tra tổng số lần đã dùng (`attemptsUsed`).
  - Nếu `attemptsUsed >= quiz.maxAttempts` $\rightarrow$ `403 Forbidden` (`"Bạn đã sử dụng hết N lượt làm bài cho phép."`).
- Khi lưu câu trả lời (`saveAnswer`):
  - Nếu `attempt.status !== 'IN_PROGRESS'` $\rightarrow$ `409 Conflict`.
  - Nếu `now > attempt.deadlineAt` $\rightarrow$ cập nhật `attempt.status = 'EXPIRED'` và ném `409 Conflict` (`"Đã hết thời gian làm bài. Bài làm đã tự động đóng."`).

---

### 1.3. Quy tắc Nghiệp vụ Đào tạo Tín chỉ & Công thức Tính toán (Domain Rules & Formulas)

#### 1. Quy tắc Đăng ký Lớp học phần Tín chỉ (`registration-rules.ts` & `CoursesController.enroll`)
Khi sinh viên (`role === 'STUDENT'`) gọi `POST /api/v1/courses/:courseId/enroll`:
- Hệ thống khóa dòng dữ liệu lớp học phần bằng `SELECT ... FROM courses WHERE id = :courseId FOR UPDATE`.
- **Tính lũy đẳng (Idempotency):** Nếu đã tồn tại `Enrollment` với `status === 'ACTIVE'` (hoặc phát sinh lỗi trùng khóa duy nhất `P2002` do 2 request song song), hệ thống trả về `201/200` với `{ enrollmentId, created: false }` mà không tạo bản ghi trùng.
- Nếu chưa đăng ký, hệ thống kiểm tra tuần tự 4 quy tắc thông qua `validateClassRegistration(target, existingClasses, MAX_SEMESTER_CREDITS = 24)`:
  1. **Cổng đăng ký học kỳ (`registrationOpen`):** Nếu lớp thuộc một học kỳ có `registrationOpen === false` $\rightarrow$ `409 Conflict` (`"Cổng đăng ký học phần của học kỳ này hiện đang đóng."`).
  2. **Giới hạn sĩ số (`maxStudents`):** Nếu `enrolledCount >= target.maxStudents` $\rightarrow$ `409 Conflict` (`"Lớp học phần <courseCode> đã đủ sĩ số (<enrolledCount>/<maxStudents>)."`).
  3. **Chống trùng lịch học trong cùng học kỳ (`hasScheduleOverlap`):**
     Xét mọi lớp `existing` đang `ACTIVE` của sinh viên có cùng `semesterId` (`existing.semesterId === target.semesterId` và `existing.id !== target.id`). Hai lớp bị coi là trùng lịch khi và chỉ khi cả hai đều có lịch học (`dayOfWeek, startPeriod, endPeriod !== null`), cùng ngày trong tuần (`a.dayOfWeek === b.dayOfWeek`), và khoảng tiết giao nhau:
     $$\text{Overlap}(a, b) \iff (a.\text{dayOfWeek} = b.\text{dayOfWeek}) \land (a.\text{startPeriod} \le b.\text{endPeriod}) \land (b.\text{startPeriod} \le a.\text{endPeriod})$$
     Nếu trùng lịch $\rightarrow$ `409 Conflict` (`"Trùng thời khóa biểu với lớp học phần <courseCode> (<title>) vào Thứ <dayOfWeek> (Tiết <startPeriod>-<endPeriod>)."`).
  4. **Giới hạn tín chỉ tối đa mỗi học kỳ (`MAX_SEMESTER_CREDITS = 24`):**
     Tính tổng tín chỉ các lớp đã đăng ký trong cùng `semesterId`:
     $$\text{currentCredits} = \sum_{c \in \text{sameSemesterClasses}} c.\text{credits}$$
     Nếu $\text{currentCredits} + \text{target.credits} > 24$ $\rightarrow$ `409 Conflict` (`"Vượt quá giới hạn tín chỉ tối đa trong học kỳ (<current + target>/24 tín chỉ)."`).
- **Quy tắc Hủy học phần (`DELETE /api/v1/courses/:courseId/enroll`):**
  - Chỉ `STUDENT` đang có `Enrollment` ở trạng thái `ACTIVE` mới được hủy (nếu chưa đăng ký $\rightarrow$ `404 Not Found`).
  - Nếu học kỳ của lớp đó đã đóng cổng đăng ký (`semester.registrationOpen === false`) $\rightarrow$ `409 Conflict` (`"Cổng đăng ký của học kỳ đã đóng, không thể hủy học phần."`).

#### 2. Quy tắc Theo dõi Tiến độ Học tập Đơn điệu & Chống tua nhanh (`progress.ts`)
Nguồn: `apps/api/src/learning/progress.ts`, `apps/api/src/learning/learning.controller.ts`.
- **Trình tự đơn điệu (`seq`):**
  - Nếu `event.seq <= current.lastSeq`: Sự kiện bị coi là cũ/lặp (stale/out-of-order) $\rightarrow$ giữ nguyên toàn bộ trạng thái hiện tại (`watchedRanges`, `watchedSec`, `resumePosition`, `completedAt`, `lastSeq`), không ghi đè lùi.
- **Kiểm tra hợp lệ & chống gian lận tốc độ xem (`VIDEO_HEARTBEAT`):**
  - Đặt $\Delta_{\text{video}} = \text{endSec} - \text{startSec}$ và $\Delta_{\text{wall}} = \frac{\text{receivedAt} - \text{previousSentAt}}{1000}$.
  - Phải thỏa mãn đồng thời:
    1. $0 \le \text{startSec} < \text{endSec} \le \text{durationSec}$
    2. $0 \le \text{resumeSec} \le \text{durationSec}$
    3. $\Delta_{\text{video}} \le 30$ (mỗi heartbeat tối đa 30 giây).
    4. Nếu tồn tại `previousSentAt`: $\Delta_{\text{wall}} \ge 0$ VÀ $\Delta_{\text{video}} \le \max(5, 2 \times \Delta_{\text{wall}} + 2)$ (cho phép tốc độ phát tối đa $2\times$ cộng biên độ trễ mạng 2 giây, tối thiểu 5 giây).
  - Nếu vi phạm bất kỳ điều kiện nào $\rightarrow$ `applyVideoHeartbeat` trả về `valid: false` $\rightarrow$ Controller ném `409 Conflict` (`"Sự kiện tiến độ video không hợp lệ."`).
- **Hợp nhất đoạn thời gian xem (`mergeRanges`) & Ngưỡng hoàn thành 90%:**
  - Các đoạn $[\text{startSec}, \text{endSec}]$ được sắp xếp tăng dần theo `start` và hợp nhất nếu chồng lấn hoặc kề nhau (`current[1] >= next[0]`).
  - Tổng số giây thực xem: $\text{watchedSec} = \sum_{[s, e] \in \text{mergedRanges}} (e - s)$.
  - Bài học Video được đánh dấu hoàn thành (`completedAt != null`) khi và chỉ khi:
    $$\text{watchedSec} \ge 0.9 \times \text{durationSec}$$
  - **Tính bất biến hoàn thành (Completion Monotonicity):** Một khi `completedAt` đã khác `null`, mọi sự kiện tiếp theo đều giữ nguyên mốc `current.completedAt` (`current.completedAt ?? ...`), không bao giờ bị xóa về `null`.

#### 3. Công thức Chấm điểm Quiz & Bài tập (`quizzes.service.ts`, `assignments.service.ts`)
- **Điểm bài Trắc nghiệm (`submitQuiz`):**
  - Với mỗi câu hỏi $q_i$ có điểm số $p_i$ (`points`), nếu phương án học viên chọn `selectedOptionId` trùng với phương án có `isCorrect === true` thì nhận $p_i$ điểm, ngược lại 0 điểm.
  - Điểm phần trăm (thang 100):
    $$\text{score} = \begin{cases} \text{round}\left(\frac{\sum p_{\text{correct}}}{\sum p_i} \times 100\right) & \text{nếu } \sum p_i > 0 \\ 100 & \text{nếu } \sum p_i = 0 \end{cases}$$
  - Đạt yêu cầu: $\text{passed} \iff \text{score} \ge \text{quiz.passScore}$. Nếu `passed === true`, cập nhật `LessonProgress.completedAt = now` và phát sự kiện Outbox `QUIZ_ATTEMPT_SUBMITTED`.
- **Nộp & Chấm Bài tập tự luận (`submitAssignment`, `gradeSubmission`):**
  - Nếu bài tập có `dueDate` và `now > dueDate` $\rightarrow$ từ chối nộp bài với mã `400 Bad Request` (`"Đã quá hạn nộp bài tập."`).
  - Mỗi lần nộp tạo một bản ghi `AssignmentSubmission` bất biến (immutable) với số phiên bản tăng dần: $\text{revision} = (\text{lastSubmission?.revision} ?? 0) + 1$.
  - Khi giảng viên chấm điểm (`gradeSubmission`): Điểm `score` phải thỏa mãn $0 \le \text{score} \le \text{assignment.maxScore}$ (nếu vượt quá `maxScore` $\rightarrow$ `400 Bad Request`). Nếu $\text{score} \ge \text{assignment.passScore}$, hệ thống tự động đánh dấu hoàn thành bài học (`LessonProgress.completedAt = now`).

#### 4. Công thức Bảng điểm Học phần, Quy đổi Điểm chữ (`A+`..`F`) & GPA/CPA Tích lũy (`grade-conversion.ts`, `gradebook.service.ts`)
- **Hàm làm tròn chuẩn:**
  - $\text{round1}(x) = \frac{\text{ Math.round }(x \times 10)}{10}$ (làm tròn 1 chữ số thập phân).
  - $\text{round2}(x) = \frac{\text{ Math.round }(x \times 100)}{100}$ (làm tròn 2 chữ số thập phân).
- **3 Điểm thành phần của một Lớp học phần (thang 10):**
  1. **Điểm chuyên cần (`attendanceScore10` — trọng số 10%):**
     - Với `StudentTranscript`: $\text{attendanceScore10} = \text{round1}\left(\frac{\text{completedRequired}}{\text{totalRequired}} \times 10\right)$ (nếu $\text{totalRequired} = 0$ thì bằng $10.0$).
     - Với `InstructorCourseGradebook`: $\text{attendancePercent} = \text{round}\left(\frac{\text{completedRequired}}{\text{totalRequired}} \times 100\right)$, $\text{attendanceScore10} = \text{round1}(\text{attendancePercent} / 10)$.
  2. **Điểm thường xuyên / Bài tập (`assignmentScore10` — trọng số 30%):**
     - Nếu lớp học phần có $M > 0$ bài tập: Với mỗi bài tập $j$, lấy điểm cao nhất trong các lần nộp đã chấm của sinh viên $\text{bestRaw}_j$ (nếu chưa nộp hoặc chưa chấm thì bằng $0$), quy đổi sang thang 10: $a_j = \frac{\text{bestRaw}_j}{\text{maxScore}_j} \times 10$. Khi đó:
       $$\text{assignmentScore10} = \text{round1}\left(\frac{1}{M}\sum_{j=1}^{M} a_j\right)$$
     - Nếu lớp học phần không có bài tập nào ($M = 0$): Mặc định lấy $\text{assignmentScore10} = \text{attendanceScore10}$.
  3. **Điểm kiểm tra / Cuối kỳ (`quizScore10` — trọng số 60%):**
     - Nếu lớp học phần có $K > 0$ bài quiz: Với mỗi bài quiz $k$, lấy điểm phần trăm cao nhất trong các lần làm bài đã `SUBMITTED` của sinh viên $\text{bestPct}_k$ (nếu chưa nộp lần nào thì bằng $0$), quy đổi sang thang 10: $q_k = \frac{\text{bestPct}_k}{100} \times 10$. Khi đó:
       $$\text{quizScore10} = \text{round1}\left(\frac{1}{K}\sum_{k=1}^{K} q_k\right)$$
     - Nếu lớp học phần không có bài quiz nào ($K = 0$): Mặc định lấy $\text{quizScore10} = \text{attendanceScore10}$.
- **Điểm tổng kết học phần hệ 10 (`finalScore10`):**
  $$\text{finalScore10} = \text{round1}\left(0.1 \times \text{attendanceScore10} + 0.3 \times \text{assignmentScore10} + 0.6 \times \text{quizScore10}\right)$$
- **Bảng quy đổi chuẩn Đào tạo Đại học (`convertScore10ToGrade`):**

| Khoảng điểm hệ 10 ($s = \text{finalScore10}$) | Điểm chữ (`letterGrade`) | Điểm hệ 4 (`gpa4`) | Kết quả qua môn (`passed`) |
| :--- | :---: | :---: | :---: |
| $9.0 \le s \le 10.0$ | `A+` | `4.0` | `true` (Đạt) |
| $8.5 \le s \le 8.9$ | `A` | `3.7` | `true` (Đạt) |
| $8.0 \le s \le 8.4$ | `B+` | `3.5` | `true` (Đạt) |
| $7.0 \le s \le 7.9$ | `B` | `3.0` | `true` (Đạt) |
| $6.5 \le s \le 6.9$ | `C+` | `2.5` | `true` (Đạt) |
| $5.5 \le s \le 6.4$ | `C` | `2.0` | `true` (Đạt) |
| $5.0 \le s \le 5.4$ | `D+` | `1.5` | `true` (Đạt) |
| $4.0 \le s \le 4.9$ | `D` | `1.0` | `true` (Đạt) |
| $0.0 \le s \le 3.9$ | `F` | `0.0` | `false` (Học lại) |

- **Công thức Tín chỉ & Điểm trung bình tích lũy (`computeCumulativeStats`):**
  Với danh sách các học phần đang đăng ký $\{(c_i, s_{10,i}, g_{4,i}, \text{passed}_i)\}$ trong đó $c_i = \max(0, \text{credits}_i)$:
  - Tổng tín chỉ đăng ký: $\text{totalRegisteredCredits} = \sum_i c_i$.
  - Tín chỉ tích lũy (chỉ tính môn đạt `passed === true`): $\text{accumulatedCredits} = \sum_{i : \text{passed}_i = \text{true}} c_i$.
  - Điểm trung bình tích lũy hệ 4 (`cpa4`):
    $$\text{cpa4} = \begin{cases} \text{round2}\left(\frac{\sum_i g_{4,i} \times c_i}{\text{totalRegisteredCredits}}\right) & \text{nếu } \text{totalRegisteredCredits} > 0 \\ 0 & \text{ngược lại} \end{cases}$$
  - Điểm trung bình tích lũy hệ 10 (`cpa10`):
    $$\text{cpa10} = \begin{cases} \text{round2}\left(\frac{\sum_i s_{10,i} \times c_i}{\text{totalRegisteredCredits}}\right) & \text{nếu } \text{totalRegisteredCredits} > 0 \\ 0 & \text{ngược lại} \end{cases}$$
  - **Phân loại Học lực (`classifyAcademicStanding`):**
    - Nếu $\text{totalRegisteredCredits} = 0 \rightarrow \text{"Chưa xếp loại"}$
    - $\text{cpa4} \ge 3.60 \rightarrow \text{"Xuất sắc"}$
    - $3.20 \le \text{cpa4} < 3.60 \rightarrow \text{"Giỏi"}$
    - $2.50 \le \text{cpa4} < 3.20 \rightarrow \text{"Khá"}$
    - $2.00 \le \text{cpa4} < 2.50 \rightarrow \text{"Trung bình"}$
    - $\text{cpa4} < 2.00 \rightarrow \text{"Yếu"}$

---

## PHẦN 2: BỘ KỊCH BẢN KIỂM THỬ CHI TIẾT DỰA TRÊN ĐẶC TẢ & MÃ NGUỒN (SPECIFICATION-DRIVEN TEST SUITE)

Mỗi kịch bản kiểm thử dưới đây định nghĩa rõ:
- **Điều kiện tiên quyết (Preconditions)**: Trạng thái dữ liệu cần có trước khi thực thi.
- **Đầu vào & Thao tác (Input / Action)**: Endpoint, Method, Headers, Payload (bao gồm các giá trị biên).
- **Đầu ra kỳ vọng theo Đặc tả (Expected Output Contract)**: HTTP Status Code, cấu trúc JSON trả về hoặc thông báo lỗi chính xác theo hợp đồng mã nguồn.
- **Hậu điều kiện Cơ sở dữ liệu & Bất biến (DB Postconditions & Invariants)**: Trạng thái bản ghi trong PostgreSQL, bảng `audit_logs`, `outbox_events`, `notifications` sau khi gọi API.

---

### NHÓM 1: XÁC THỰC, PHIÊN ĐĂNG NHẬP, BẢO MẬT CSRF & PHÂN QUYỀN (AUTH, SESSION & RBAC)

#### `TC-AUTH-01`: Đăng ký tài khoản hợp lệ & Thiết lập phiên bảo mật
- **Tham chiếu mã nguồn:** `AuthController.register`, `AuthService.register`, `registerRequestSchema`.
- **Điều kiện tiên quyết:** Email `NewStudent@vnu.edu.vn` chưa tồn tại trong bảng `users`.
- **Đầu vào:**
  - `POST /api/v1/auth/register`
  - Body: `{ "email": "  NewStudent@vnu.edu.vn ", "password": "ValidPassword123!" }` (độ dài mật khẩu $\ge 12$ ký tự).
- **Đầu ra kỳ vọng:**
  - HTTP `201 Created`.
  - Header `Set-Cookie`: chứa `learnflow_session=<token>; Max-Age=604800; Path=/; HttpOnly; SameSite=Lax`.
  - JSON Body: `{ "user": { "id": "<uuid>", "email": "newstudent@vnu.edu.vn", "role": "STUDENT", "status": "ACTIVE" }, "csrfToken": "<base64url_string>" }`.
- **Hậu điều kiện DB:**
  - Bảng `users` có bản ghi mới với `email = 'newstudent@vnu.edu.vn'`, `role = 'STUDENT'`, `status = 'ACTIVE'`, `password_hash` bắt đầu bằng tiền tố `scrypt$` (tuyệt đối không trùng chuỗi `"ValidPassword123!"`).
  - Bảng `sessions` có bản ghi mới với `id_hash = sha256(cookie_token)` và `csrf_hash = sha256(csrfToken)`.

#### `TC-AUTH-02`: Chống leo thang đặc quyền khi đăng ký (Mass Assignment / Strict Schema — T22)
- **Tham chiếu mã nguồn:** `registerRequestSchema` (`.strict()`).
- **Điều kiện tiên quyết:** Không yêu cầu.
- **Đầu vào:**
  - `POST /api/v1/auth/register`
  - Body: `{ "email": "attacker@vnu.edu.vn", "password": "ValidPassword123!", "role": "ADMIN" }`.
- **Đầu ra kỳ vọng:**
  - HTTP `422 Unprocessable Entity`.
  - Message: `"Dữ liệu đăng ký không hợp lệ."`.
- **Hậu điều kiện DB:** Không có bản ghi nào được tạo cho `attacker@vnu.edu.vn` trong bảng `users`.

#### `TC-AUTH-03`: Kiểm tra biên độ dài mật khẩu & Trùng lặp Email khi đăng ký
- **Tham chiếu mã nguồn:** `registerRequestSchema`, `AuthService.register` (`P2002`).
- **Trường hợp 3A (Biên dưới mật khẩu - 11 ký tự):**
  - Body: `{ "email": "u1@vnu.edu.vn", "password": "12345678901" }` (11 ký tự < `min(12)`).
  - Kỳ vọng: HTTP `422 Unprocessable Entity` (`"Dữ liệu đăng ký không hợp lệ."`).
- **Trường hợp 3B (Biên chuẩn mật khẩu - 12 ký tự):**
  - Body: `{ "email": "u1@vnu.edu.vn", "password": "123456789012" }` (12 ký tự).
  - Kỳ vọng: HTTP `201 Created`.
- **Trường hợp 3C (Email trùng lặp không phân biệt hoa thường):**
  - Body: `{ "email": "U1@VNU.EDU.VN", "password": "123456789012" }`.
  - Kỳ vọng: HTTP `409 Conflict` với message `"Email đã được sử dụng."`.

#### `TC-AUTH-04`: Chống tấn công vét cạn mật khẩu (Brute-Force Rate Limiting — T24)
- **Tham chiếu mã nguồn:** `AuthController.login`, `LoginRateLimiter`.
- **Điều kiện tiên quyết:** Tài khoản `student@learnflow.local` đang tồn tại và cửa sổ rate-limit cho cặp `ip:student@learnflow.local` đang trống.
- **Đầu vào & Thao tác:**
  - Bước 1..5: Gửi liên tiếp 5 request `POST /api/v1/auth/login` từ cùng địa chỉ IP với `{ "email": "student@learnflow.local", "password": "WrongPassword!" }`.
  - Bước 6: Gửi request thứ 6 từ cùng IP với `{ "email": "student@learnflow.local", "password": "Password123456!" }` (kể cả mật khẩu đúng hoặc sai).
- **Đầu ra kỳ vọng:**
  - Bước 1..5: HTTP `401 Unauthorized` (`"Email hoặc mật khẩu không đúng."`).
  - Bước 6: HTTP `429 Too Many Requests` (`"Quá nhiều lần đăng nhập thất bại."`).
- **Hậu điều kiện:** Request thứ 6 bị từ chối ngay tại `rateLimiter.assertAllowed(key)` mà không tạo phiên đăng nhập.

#### `TC-AUTH-05`: Bảo vệ CSRF trên các Endpoint thay đổi dữ liệu (CSRF Protection)
- **Tham chiếu mã nguồn:** `AuthService.assertCsrf`, `AuthController.logout`.
- **Điều kiện tiên quyết:** Người dùng đã đăng nhập, có cookie `learnflow_session` hợp lệ và `csrfToken`.
- **Đầu vào & Thao tác:**
  - Trường hợp 5A: Gọi `POST /api/v1/auth/logout` có cookie `learnflow_session` nhưng **không** gửi header `X-CSRF-Token`.
  - Trường hợp 5B: Gọi `POST /api/v1/auth/logout` có cookie `learnflow_session` và gửi `X-CSRF-Token: invalid_token_value`.
  - Trường hợp 5C: Gọi `POST /api/v1/auth/logout` có cookie `learnflow_session` và gửi đúng `X-CSRF-Token: <csrfToken>`.
- **Đầu ra kỳ vọng:**
  - Trường hợp 5A & 5B: HTTP `403 Forbidden` (`"CSRF token không hợp lệ."`), phiên trong DB vẫn có `revoked_at = NULL`.
  - Trường hợp 5C: HTTP `204 No Content`, cookie bị xóa, bản ghi `sessions` được cập nhật `revoked_at != NULL`. Mọi request dùng lại cookie cũ sau đó trả về `401 Unauthorized`.

#### `TC-AUTH-06`: Quản trị viên khóa tài khoản & Thu hồi quyền truy cập tức thời (Admin User Lock & Audit Log)
- **Tham chiếu mã nguồn:** `AdminUsersController.update`, `AuthService.authenticate`, `AuthService.login`.
- **Điều kiện tiên quyết:**
  - User A (`STUDENT`) đang có phiên đăng nhập hoạt động (cookie $C_A$).
  - User B (`ADMIN`) đang đăng nhập hợp lệ.
- **Đầu vào & Thao tác:**
  1. User A tự gọi `PATCH /api/v1/admin/users/<id_A>` với `{ "role": "ADMIN" }` $\rightarrow$ Kiểm tra phân quyền.
  2. User B (`ADMIN`) gọi `PATCH /api/v1/admin/users/<id_A>` kèm CSRF hợp lệ với `{ "status": "LOCKED" }`.
  3. User A dùng cookie $C_A$ đang có gọi `GET /api/v1/auth/me` hoặc `GET /api/v1/dashboard/student`.
  4. User A thử đăng nhập lại qua `POST /api/v1/auth/login`.
- **Đầu ra kỳ vọng:**
  - Bước 1: HTTP `403 Forbidden` (`"Chỉ quản trị viên được thực hiện thao tác này."`).
  - Bước 2: HTTP `200 OK`, trả về `{ "id": "<id_A>", "status": "LOCKED", ... }`.
  - Bước 3 & Bước 4: Đều bị chặn với HTTP `403 Forbidden` (`"Tài khoản đã bị khóa."`).
- **Hậu điều kiện DB:** Bảng `audit_logs` xuất hiện bản ghi mới với `actor_id = <id_B>`, `action = 'USER_UPDATED'`, `resource_type = 'User'`, `resource_id = <id_A>`, `metadata = { "role": null, "status": "LOCKED" }`.

---

### NHÓM 2: BẢNG TIN HỌC VỤ, HỒ SƠ SINH VIÊN (MSSV) & QUẢN LÝ HỌC KỲ (ACADEMIC PORTAL U1–U2)

#### `TC-ACAD-01`: Truy vấn & Lọc Bảng tin Học vụ theo Danh mục và Thứ tự ưu tiên Ghim (`pinned`)
- **Tham chiếu mã nguồn:** `AnnouncementsController.list`, `AnnouncementsService.listAnnouncements`, `announcementCategorySchema`.
- **Điều kiện tiên quyết:** Trong DB có các thông báo thuộc các danh mục `HOC_VU`, `LICH_THI`, `DANG_KY_HOC`, `THONG_BAO_CHUNG` với các giá trị `pinned = true` và `pinned = false`.
- **Đầu vào & Thao tác:**
  - Trường hợp 1A: `GET /api/v1/announcements` (không truyền query).
  - Trường hợp 1B: `GET /api/v1/announcements?category=DANG_KY_HOC`.
  - Trường hợp 1C: `GET /api/v1/announcements?category=INVALID_CAT`.
- **Đầu ra kỳ vọng:**
  - 1A: HTTP `200 OK`. Danh sách tối đa 30 bản ghi, sắp xếp thỏa mãn bất biến: mọi bản ghi có `pinned === true` đều đứng trước `pinned === false`; trong cùng nhóm `pinned`, bản ghi có `publishedAt` mới hơn đứng trước (`orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }]`).
  - 1B: HTTP `200 OK`. Tất cả phần tử trong `items` đều có `category === 'DANG_KY_HOC'`.
  - 1C: HTTP `422 Unprocessable Entity` (`"Danh mục thông báo không hợp lệ."`).

#### `TC-ACAD-02`: Phân quyền Đăng và Xóa Thông báo Học vụ kèm Nhật ký Kiểm toán (`AuditLog`)
- **Tham chiếu mã nguồn:** `AnnouncementsService.createAnnouncement`, `AnnouncementsService.deleteAnnouncement`.
- **Đầu vào & Thao tác:**
  - Bước 1: `STUDENT` hoặc `INSTRUCTOR` gọi `POST /api/v1/announcements` với payload hợp lệ.
  - Bước 2: `ADMIN` gọi `POST /api/v1/announcements` với `{ "title": "Lịch thi HK1", "summary": "Tóm tắt", "content": "Nội dung chi tiết", "category": "LICH_THI", "pinned": true }`.
  - Bước 3: `ADMIN` gọi `DELETE /api/v1/announcements/<id_vừa_tạo>`.
  - Bước 4: `ADMIN` gọi lại `DELETE /api/v1/announcements/<id_vừa_tạo>` lần 2.
- **Đầu ra kỳ vọng:**
  - Bước 1: HTTP `403 Forbidden` (`"Chỉ Quản trị viên (Phòng Đào tạo) được đăng thông báo học vụ."`).
  - Bước 2: HTTP `201 Created`, trả về `AcademicAnnouncementView`.
  - Bước 3: HTTP `200 OK`, trả về `{ "deleted": true }`.
  - Bước 4: HTTP `404 Not Found` (`"Không tìm thấy thông báo học vụ."`).
- **Hậu điều kiện DB:** Bảng `audit_logs` ghi nhận đủ 2 bản ghi `ANNOUNCEMENT_CREATED` và `ANNOUNCEMENT_DELETED` gắn với `actor_id` của `ADMIN`.

#### `TC-ACAD-03`: Bảo vệ Mã số Sinh viên (`studentCode`) trong Hồ sơ Học vụ
- **Tham chiếu mã nguồn:** `AcademicService.updateMyProfile`, `updateProfileSchema`.
- **Điều kiện tiên quyết:** Tài khoản `STUDENT` đang đăng nhập. Một tài khoản khác đã có `studentCode = '22021001'`.
- **Đầu vào & Thao tác:**
  - Trường hợp 3A (`STUDENT` tự cập nhật thông tin cá nhân cho phép): `PATCH /api/v1/academic/profile` với `{ "fullName": "Nguyễn Văn An", "cohort": "K67-CNTT", "department": "Khoa CNTT" }`.
  - Trường hợp 3B (`STUDENT` cố tình truyền `studentCode`): `PATCH /api/v1/academic/profile` với `{ "fullName": "Nguyễn Văn An", "studentCode": "22029999" }`.
  - Trường hợp 3C (`ADMIN` cập nhật `studentCode` bị trùng với người dùng khác): `PATCH /api/v1/academic/profile` với `{ "studentCode": "22021001" }`.
- **Đầu ra kỳ vọng:**
  - 3A: HTTP `200 OK`, hồ sơ trả về có `fullName`, `cohort`, `department` mới.
  - 3B: HTTP `403 Forbidden` (`"Chỉ Phòng Đào tạo (Admin) mới được cấp hoặc thay đổi Mã số Sinh viên/Giảng viên."`).
  - 3C: HTTP `409 Conflict` (`"Mã số sinh viên / giảng viên đã được sử dụng."`).

#### `TC-ACAD-04`: Tính duy nhất của Học kỳ Hiện tại (`isCurrent`) & Quản lý Học kỳ
- **Tham chiếu mã nguồn:** `AcademicService.createSemester`, `AcademicService.updateSemester`, `createSemesterSchema`.
- **Điều kiện tiên quyết:** Trong DB đang có học kỳ `HK1-2026-2027` với `isCurrent = true`.
- **Đầu vào & Thao tác:**
  - Trường hợp 4A (Kiểm tra regex mã học kỳ): `ADMIN` gọi `POST /api/v1/academic/semesters` với `{ "code": "HK2 2026!", "name": "Học kỳ 2" }` (chứa khoảng trắng và ký tự `!` vi phạm `/^[A-Za-z0-9_-]+$/`).
  - Trường hợp 4B (Tạo học kỳ mới đặt làm học kỳ hiện tại): `ADMIN` gọi `POST /api/v1/academic/semesters` với `{ "code": "HK2-2026-2027", "name": "Học kỳ II năm học 2026-2027", "isCurrent": true, "registrationOpen": true }`.
  - Trường hợp 4C (Tạo trùng mã học kỳ): `ADMIN` gọi lại `POST /api/v1/academic/semesters` với `code: "HK2-2026-2027"`.
- **Đầu ra kỳ vọng:**
  - 4A: HTTP `422 Unprocessable Entity` (`"Dữ liệu tạo học kỳ không hợp lệ."`).
  - 4B: HTTP `201 Created`.
  - 4C: HTTP `409 Conflict` (`"Mã học kỳ đã tồn tại."`).
- **Hậu điều kiện DB (Bất biến Single Current Semester):**
  - Sau Trường hợp 4B, truy vấn `SELECT count(*) FROM semesters WHERE is_current = true` phải trả về đúng bằng `1` (học kỳ `HK1-2026-2027` đã tự động chuyển `is_current = false` trong cùng transaction).
  - Bảng `audit_logs` có bản ghi `SEMESTER_CREATED`.

---

### NHÓM 3: QUẢN LÝ LỚP HỌC PHẦN, ĐÓNG BĂNG CẤU TRÚC & KIỂM DỊCH HỌC LIỆU (COURSE LIFECYCLE & MEDIA QUARANTINE)

#### `TC-COURSE-01`: Ràng buộc Tạo Lớp học phần & Kiểm tra biên Thời khóa biểu (`createCourseSchema`)
- **Tham chiếu mã nguồn:** `createCourseSchema`, `CoursesController.create`.
- **Đầu vào & Thao tác (Thực hiện bởi `INSTRUCTOR`):**
  - Trường hợp 1A (Vi phạm thứ tự tiết học `endPeriod < startPeriod`):
    `POST /api/v1/courses` với `{ "title": "Lập trình Web", "slug": "lt-web-1", "courseCode": "INT3306_1", "credits": 3, "maxStudents": 60, "dayOfWeek": 2, "startPeriod": 6, "endPeriod": 4 }`.
  - Trường hợp 1B (Vi phạm biên `dayOfWeek` ngoài khoảng `2..7` hoặc `credits` ngoài `1..10`):
    `POST /api/v1/courses` với `{ "title": "Lập trình Web", "slug": "lt-web-2", "dayOfWeek": 8, "credits": 11 }`.
  - Trường hợp 1C (Tạo hợp lệ tại biên `startPeriod = endPeriod = 1`, không truyền `semesterId`):
    `POST /api/v1/courses` với `{ "title": "Lập trình Web", "slug": "lt-web-3", "courseCode": "INT3306_3", "credits": 3, "maxStudents": 60, "dayOfWeek": 2, "startPeriod": 1, "endPeriod": 1 }`.
- **Đầu ra kỳ vọng:**
  - 1A & 1B: HTTP `422 Unprocessable Entity` (`"Thông tin khóa học không hợp lệ."`).
  - 1C: HTTP `201 Created`, `status = 'DRAFT'`, `semesterId` tự động được gán bằng `id` của học kỳ có `isCurrent = true`.

#### `TC-COURSE-02`: Quy tắc Xuất bản Khóa học (`validatePublish` — T01)
- **Tham chiếu mã nguồn:** `apps/api/src/courses/publish-validation.ts`, `CoursesController.publish`.
- **Điều kiện tiên quyết:** Giảng viên tạo khóa học `DRAFT` có `description` hợp lệ.
- **Đầu vào & Thao tác:**
  - Trường hợp 2A: Khóa học chưa có bài học nào có `required = true` $\rightarrow$ Gọi `POST /api/v1/courses/:courseId/publish`.
  - Trường hợp 2B: Khóa học có 1 bài học `VIDEO` (`required = true`) nhưng chưa gắn `activeVersion` (hoặc `mediaAsset.status === 'QUARANTINED' | 'PROCESSING' | 'FAILED'`) $\rightarrow$ Gọi `publish`.
  - Trường hợp 2C: Bài học bắt buộc đã gắn `activeVersion` với `mediaAsset.status === 'READY'`, đúng `kind`, `courseId` và `ownerId` $\rightarrow$ Gọi `publish`.
- **Đầu ra kỳ vọng:**
  - 2A: HTTP `422 Unprocessable Entity` (Message chứa `"Khóa học cần ít nhất một bài học bắt buộc."`).
  - 2B: HTTP `422 Unprocessable Entity` (Message chứa `"Bài học bắt buộc ... chưa có phiên bản học liệu."` hoặc `"... chưa có học liệu READY."`).
  - 2C: HTTP `201/200`, trả về `CourseSummary` với `status = 'PUBLISHED'`.

#### `TC-COURSE-03`: Đóng băng cấu trúc khóa học sau khi xuất bản hoặc có sinh viên đăng ký (Structure Freeze — T02)
- **Tham chiếu mã nguồn:** `CoursesController.addModule`, `CoursesController.addLesson`, `CoursesController.attachMediaToLesson`.
- **Điều kiện tiên quyết:** Khóa học $C$ đang ở trạng thái `PUBLISHED` (hoặc ở trạng thái `DRAFT` nhưng đã có ít nhất 1 `Enrollment` `ACTIVE`).
- **Đầu vào & Thao tác:**
  - Giảng viên sở hữu khóa học $C$ gọi `POST /api/v1/courses/:courseId/modules` hoặc `POST /api/v1/courses/:courseId/modules/:moduleId/lessons`.
- **Đầu ra kỳ vọng:**
  - HTTP `409 Conflict` (`"Chỉ có thể sửa nội dung khóa nháp."` hoặc `"Cấu trúc khóa học đã được khóa sau khi có học viên đăng ký."`).
- **Hậu điều kiện DB:** Số lượng chương (`course_modules`) và bài học (`lessons`) của khóa học $C$ không thay đổi.

#### `TC-COURSE-04`: Kiểm dịch Học liệu Tải lên — Kiểm tra Dung lượng, Magic Bytes & Quét Virus ClamAV (T05)
- **Tham chiếu mã nguồn:** `initiateMediaUploadSchema`, `apps/api/src/courses/media-validation.ts`, `apps/worker/src/media-processor.ts`.
- **Đầu vào & Thao tác:**
  - Trường hợp 4A (Vượt ngưỡng dung lượng): Gọi `POST /api/v1/courses/:courseId/media/uploads` với `{ "kind": "PDF", "mimeType": "application/pdf", "sizeBytes": 52428801 }` ($50\text{ MB} + 1\text{ byte}$).
  - Trường hợp 4B (Sai lệch loại tệp & MIME): `{ "kind": "VIDEO", "mimeType": "application/pdf", "sizeBytes": 1024 }`.
  - Trường hợp 4C (Giả mạo phần mở rộng / Sai Magic Bytes): Khởi tạo upload `PDF` hợp lệ, nhưng tải lên tệp nhị phân có 5 byte đầu là `"HELLO"` thay vì `"%PDF-"`, sau đó chạy `MediaProcessor`.
  - Trường hợp 4D (Tệp chứa mẫu chữ ký độc hại EICAR / ClamAV phát hiện `'infected'`): Tải lên tệp có header `"%PDF-"` hợp lệ nhưng chứa payload bị `MediaScanner` đánh dấu `'infected'`.
  - Trường hợp 4E (Tệp chuẩn): Tải lên tệp PDF bắt đầu bằng `"%PDF-1.7..."` đúng `sizeBytes` và `MediaScanner` trả về `'clean'`.
- **Đầu ra kỳ vọng:**
  - 4A & 4B: HTTP `422 Unprocessable Entity` ngay tại bước khởi tạo upload.
  - 4C & 4D: Sau khi Worker xử lý, `MediaAsset.status` chuyển thành `'FAILED'`; tệp **không** được chép sang `privateBucket` và không thể gắn vào bài học (`attachMediaToLesson` trả về `422`).
  - 4E: `MediaAsset.status` chuyển thành `'READY'`, lưu mã băm `sha256`, tệp được chuyển sang `privateBucket` và xóa khỏi `quarantineBucket`.

---

### NHÓM 4: ĐĂNG KÝ HỌC PHẦN TÍN CHỈ, KIỂM TRA TRÙNG LỊCH, GIỚI HẠN 24 TÍN CHỈ & TƯƠNG TRANH (CREDIT REGISTRATION & TIMETABLE — U3)

#### `TC-REG-01`: Đăng ký học phần thành công & Tính lũy đẳng khi gửi trùng / tương tranh (Idempotency — T03)
- **Tham chiếu mã nguồn:** `CoursesController.enroll`.
- **Điều kiện tiên quyết:** Lớp học phần $C_1$ (`PUBLISHED`, `maxStudents = 60`, `enrolledCount = 0`) thuộc học kỳ có `registrationOpen = true`. Sinh viên $S$ chưa đăng ký $C_1$.
- **Đầu vào & Thao tác:**
  - Bước 1: Sinh viên $S$ gửi 2 request `POST /api/v1/courses/<C1_id>/enroll` đồng thời (hoặc liên tiếp).
- **Đầu ra kỳ vọng:**
  - Request hoàn tất đầu tiên trả về `{ "enrollmentId": "<uuid>", "created": true }`.
  - Request thứ hai trả về `{ "enrollmentId": "<uuid>", "created": false }` (cùng `enrollmentId`, không báo lỗi 500).
- **Hậu điều kiện DB:**
  - Bảng `enrollments` chỉ có duy nhất **1** bản ghi cho cặp `(userId, courseId)`.
  - Trường `required_lesson_ids` trong `enrollments` lưu đúng mảng ID các bài học `required = true` tại thời điểm đăng ký (snapshot bất biến).

#### `TC-REG-02`: Chặn đăng ký và chặn hủy học phần khi Cổng đăng ký Học kỳ đang đóng (`registrationOpen = false`)
- **Tham chiếu mã nguồn:** `validateClassRegistration`, `CoursesController.enroll`, `CoursesController.unenroll`.
- **Điều kiện tiên quyết:** Học kỳ `HK1` được Admin cập nhật `registrationOpen = false`. Lớp $C_1$ và $C_2$ thuộc `HK1` (Sinh viên $S$ đã đăng ký $C_1$ trước khi đóng cổng, chưa đăng ký $C_2$).
- **Đầu vào & Thao tác:**
  - Trường hợp 2A: Sinh viên $S$ gọi `POST /api/v1/courses/<C2_id>/enroll`.
  - Trường hợp 2B: Sinh viên $S$ gọi `DELETE /api/v1/courses/<C1_id>/enroll`.
- **Đầu ra kỳ vọng:**
  - 2A: HTTP `409 Conflict` với message `"Cổng đăng ký học phần của học kỳ này hiện đang đóng."`.
  - 2B: HTTP `409 Conflict` với message `"Cổng đăng ký của học kỳ đã đóng, không thể hủy học phần."`.

#### `TC-REG-03`: Chặn đăng ký khi Lớp học phần đã đủ sĩ số tối đa (`enrolledCount >= maxStudents`)
- **Tham chiếu mã nguồn:** `validateClassRegistration` (Rule 2).
- **Điều kiện tiên quyết:** Lớp học phần `INT3306_1` có `maxStudents = 2` và hiện đã có 2 sinh viên khác đăng ký (`enrolledCount = 2`).
- **Đầu vào & Thao tác:** Sinh viên thứ 3 gọi `POST /api/v1/courses/<id>/enroll`.
- **Đầu ra kỳ vọng:**
  - HTTP `409 Conflict` với message chính xác: `"Lớp học phần INT3306_1 đã đủ sĩ số (2/2)."`.

#### `TC-REG-04`: Kiểm tra Biên Thuật toán Trùng Thời khóa biểu (`hasScheduleOverlap`)
- **Tham chiếu mã nguồn:** `hasScheduleOverlap`, `validateClassRegistration` (Rule 3).
- **Điều kiện tiên quyết:** Sinh viên $S$ đã đăng ký lớp `INT3306_1` (`Phát triển ứng dụng Web`) trong học kỳ `HK1` vào **Thứ 2 (`dayOfWeek = 2`), Tiết 1–3 (`startPeriod = 1, endPeriod = 3`)**.
- **Đầu vào & Thao tác (Sinh viên $S$ đăng ký thêm lớp mới trong cùng `HK1`):**
  - **Biên 4A (Giao nhau đúng 1 tiết tại biên cuối — Tiết 3–5, Thứ 2):** `dayOfWeek = 2, startPeriod = 3, endPeriod = 5`.
  - **Biên 4B (Bao trùm hoàn toàn — Tiết 2–2, Thứ 2):** `dayOfWeek = 2, startPeriod = 2, endPeriod = 2`.
  - **Biên 4C (Kề sát nhau nhưng KHÔNG giao nhau — Tiết 4–6, Thứ 2):** `dayOfWeek = 2, startPeriod = 4, endPeriod = 6` ($1 \le 6 \land 4 \le 3$ là `false`).
  - **Biên 4D (Cùng Tiết 1–3 nhưng khác Thứ — Thứ 3):** `dayOfWeek = 3, startPeriod = 1, endPeriod = 3`.
  - **Biên 4E (Cùng Thứ 2, Tiết 1–3 nhưng thuộc Học kỳ khác `HK2`):** `semesterId = HK2`.
- **Đầu ra kỳ vọng:**
  - **4A & 4B:** Bị từ chối với HTTP `409 Conflict`, message: `"Trùng thời khóa biểu với lớp học phần INT3306_1 (Phát triển ứng dụng Web) vào Thứ 2 (Tiết 1-3)."`.
  - **4C, 4D & 4E:** Đăng ký thành công (HTTP `201 Created`, `{ "created": true }`).

#### `TC-REG-05`: Kiểm tra Biên Giới hạn 24 Tín chỉ Tối đa trong một Học kỳ (`MAX_SEMESTER_CREDITS = 24`)
- **Tham chiếu mã nguồn:** `validateClassRegistration` (Rule 4).
- **Điều kiện tiên quyết:** Sinh viên $S$ đã đăng ký các lớp học phần không trùng lịch trong học kỳ `HK1` với tổng số tín chỉ hiện tại là **21 tín chỉ**.
- **Đầu vào & Thao tác:**
  - **Biên 5A (Chạm đúng ngưỡng 24 tín chỉ):** Đăng ký thêm lớp $C_A$ (`credits = 3`, lịch trống) $\rightarrow$ Tổng = $21 + 3 = 24 \le 24$.
  - **Biên 5B (Vượt biên 1 tín chỉ — 25/24):** Khi đang có 21 tín chỉ, đăng ký lớp $C_B$ (`credits = 4`, lịch trống) $\rightarrow$ Tổng = $21 + 4 = 25 > 24$.
- **Đầu ra kỳ vọng:**
  - **5A:** Thành công (`201 Created`).
  - **5B:** Bị từ chối với HTTP `409 Conflict`, message: `"Vượt quá giới hạn tín chỉ tối đa trong học kỳ (25/24 tín chỉ)."`.

#### `TC-REG-06`: Hủy đăng ký học phần & Phục hồi trạng thái (`REVOKED` / Re-enroll)
- **Tham chiếu mã nguồn:** `CoursesController.unenroll`, `CoursesController.enroll`.
- **Điều kiện tiên quyết:** Sinh viên $S$ đang đăng ký lớp $C_1$ trong học kỳ mở cổng (`registrationOpen = true`).
- **Đầu vào & Thao tác:**
  1. Gọi `DELETE /api/v1/courses/<C1_id>/enroll`.
  2. Gọi lại `DELETE /api/v1/courses/<C1_id>/enroll` lần thứ 2.
  3. Gọi lại `POST /api/v1/courses/<C1_id>/enroll` để đăng ký lại.
- **Đầu ra kỳ vọng:**
  - Bước 1: HTTP `200 OK` (`{ "unenrolled": true }`), sĩ số lớp giảm đi 1.
  - Bước 2: HTTP `404 Not Found` (`"Bạn chưa đăng ký lớp học phần này."`).
  - Bước 3: HTTP `201 Created` (`{ "created": true }`).

---

### NHÓM 5: PHÁT HỌC LIỆU RIÊNG TƯ & THEO DÕI TIẾN ĐỘ ĐƠN ĐIỆU (PLAYBACK & PROGRESS TRACKING)

#### `TC-PROG-01`: Kiểm soát Truy cập Phát học liệu (`GET /api/v1/lessons/:lessonId/playback` — T04, T06)
- **Tham chiếu mã nguồn:** `LearningController.playback`.
- **Đầu vào & Thao tác:**
  - Trường hợp 1A: Sinh viên **chưa** đăng ký khóa học gọi `GET /api/v1/lessons/:lessonId/playback`.
  - Trường hợp 1B: Sinh viên đã đăng ký khóa học, nhưng khóa học bị Admin chuyển sang trạng thái `SUSPENDED`.
  - Trường hợp 1C: Sinh viên đã đăng ký khóa học, nhưng khóa học được giảng viên chuyển sang `ARCHIVED` (vẫn cho phép học viên cũ truy cập).
- **Đầu ra kỳ vọng:**
  - 1A: HTTP `403 Forbidden` (`"Bạn chưa đăng ký khóa học này."`).
  - 1B: HTTP `403 Forbidden` (`"Khóa học hiện không khả dụng."`).
  - 1C: HTTP `200 OK`, trả về `{ kind, url, expiresAt, durationSec }` với presigned URL có thời hạn ngắn (TTL 5 phút = 300 giây).

#### `TC-PROG-02`: Hợp nhất Khoảng xem Video (`mergeRanges`) & Đánh dấu Hoàn thành tại biên 90% (T07, T08)
- **Tham chiếu mã nguồn:** `applyVideoHeartbeat`, `mergeRanges`, `watchedSeconds` trong `apps/api/src/learning/progress.ts`.
- **Điều kiện tiên quyết:** Bài học Video có `durationSec = 100` giây (ngưỡng hoàn thành 90% là `90` giây). Sinh viên đã đăng ký khóa học.
- **Đầu vào & Thao tác (Gửi tuần tự các `VIDEO_HEARTBEAT` cách nhau $\ge 15$ giây thời gian thực hoặc qua unit/service test):**
  1. `seq = 1`: `[startSec = 0, endSec = 30, resumeSec = 30]` $\rightarrow$ Tổng xem = 30s (chưa đạt 90s).
  2. `seq = 2`: `[startSec = 20, endSec = 50, resumeSec = 50]` (chồng lấn đoạn `[20, 30]`) $\rightarrow$ Hợp nhất thành `[0, 50]`, tổng xem = 50s (không bị cộng dồn thành 60s).
  3. `seq = 3`: `[startSec = 50, endSec = 79, resumeSec = 79]` $\rightarrow$ Hợp nhất thành `[0, 79]`, tổng xem = 79s (`completed = false`).
  4. `seq = 4`: `[startSec = 79, endSec = 90, resumeSec = 90]` $\rightarrow$ Hợp nhất thành `[0, 90]`, tổng xem = 90s (chạm đúng biên $0.9 \times 100 = 90$).
- **Đầu ra kỳ vọng:**
  - Bước 1..3: `{ "completed": false, "watchedSec": 30 | 50 | 79 }`.
  - Bước 4: `{ "completed": true, "watchedSec": 90, "resumePosition": 90 }`.

#### `TC-PROG-03`: Bỏ qua Sự kiện Cũ (`seq <= lastSeq`) & Bất biến Không lùi Tiến độ (Monotonic Progress — T09)
- **Tham chiếu mã nguồn:** `applyVideoHeartbeat` (`if (event.seq <= current.lastSeq)`).
- **Điều kiện tiên quyết:** Tiếp nối `TC-PROG-02` (bài học đã `completed = true`, `lastSeq = 4`, `resumePosition = 90`).
- **Đầu vào & Thao tác:**
  - Trường hợp 3A (Gửi lại `eventId` đã xử lý): Gửi lại payload của `seq = 4` với cùng `eventId`.
  - Trường hợp 3B (Sự kiện đến muộn có `seq = 2 < lastSeq = 4`): Gửi `eventId` mới nhưng `seq = 2, startSec = 0, endSec = 10, resumeSec = 10`.
  - Trường hợp 3C (Sự kiện mới `seq = 5` tua lại đầu video `resumeSec = 5`): Gửi `seq = 5, startSec = 0, endSec = 5, resumeSec = 5`.
- **Đầu ra kỳ vọng:**
  - 3A & 3B: `resumePosition` vẫn giữ nguyên bằng `90`, `completed` vẫn là `true`, `lastSeq` vẫn là `4`.
  - 3C: `resumePosition` cập nhật thành `5`, nhưng `completed` **vẫn giữ nguyên là `true`** (`completedAt` không bao giờ bị xóa về `null`).

#### `TC-PROG-04`: Chống gian lận Tua nhanh Video (Anti-Cheat Speed Validation)
- **Tham chiếu mã nguồn:** `applyVideoHeartbeat` trong `apps/api/src/learning/progress.ts`.
- **Điều kiện tiên quyết:** Bài học Video có `durationSec = 300`. Sự kiện `seq = 1` vừa được gửi tại thời điểm $T_0$.
- **Đầu vào & Thao tác:**
  - Trường hợp 4A (Khoảng xem trong 1 heartbeat vượt quá 30 giây): Gửi `seq = 2` với `startSec = 0, endSec = 31, resumeSec = 31` ($\Delta_{\text{video}} = 31 > 30$).
  - Trường hợp 4B (Tốc độ xem vượt quá $2\times$ thời gian thực): Tại thời điểm $T_0 + 2\text{ giây}$ ($\Delta_{\text{wall}} = 2\text{s} \implies \text{maxAllowed} = \max(5, 2 \times 2 + 2) = 6\text{s}$), gửi `seq = 2` với `startSec = 10, endSec = 30, resumeSec = 30` ($\Delta_{\text{video}} = 20\text{s} > 6\text{s}$).
- **Đầu ra kỳ vọng:**
  - Cả 4A và 4B đều bị từ chối với HTTP `409 Conflict` (`"Sự kiện tiến độ video không hợp lệ."`).

---

### NHÓM 6: KIỂM TRA TRẮC NGHIỆM, CHỐNG LỘ ĐÁP ÁN & CHẤM ĐIỂM TỰ ĐỘNG (QUIZ ENGINE)

#### `TC-QUIZ-01`: Validate Cấu hình Đề thi & Chống lộ Đáp án (`isCorrect`) ở Phía Sinh viên (T10)
- **Tham chiếu mã nguồn:** `QuizzesService.configureQuiz`, `QuizzesService.getStudentQuizView`, `QuizzesService.startAttempt`.
- **Đầu vào & Thao tác:**
  - Trường hợp 1A (Đề thi không có đáp án đúng): Giảng viên gọi `POST /api/v1/lessons/:lessonId/quiz` với 1 câu hỏi có 2 lựa chọn nhưng cả hai đều `isCorrect: false`.
  - Trường hợp 1B (Kiểm tra rò rỉ đáp án): Giảng viên cấu hình đề thi hợp lệ. Sinh viên gọi `GET /api/v1/lessons/:lessonId/quiz` và `POST /api/v1/quizzes/:quizId/attempts`.
- **Đầu ra kỳ vọng:**
  - 1A: HTTP `400 Bad Request` (`"Câu hỏi \"...\" phải có ít nhất 1 đáp án đúng."`).
  - 1B: HTTP `200/201`. Kiểm tra toàn bộ cây JSON trả về trong `questions[].options[]`: **tuyệt đối không tồn tại thuộc tính `isCorrect`** (`"isCorrect" in option === false`).

#### `TC-QUIZ-02`: Giới hạn Số lần làm bài (`maxAttempts`) & Tự động Thu hồi Lượt làm bài Quá hạn (`EXPIRED` — T11, T14)
- **Tham chiếu mã nguồn:** `QuizzesService.startAttempt`, `QuizzesService.saveAnswer`.
- **Điều kiện tiên quyết:** Bài quiz có `maxAttempts = 1`, `durationMinutes = 15`.
- **Đầu vào & Thao tác:**
  1. Sinh viên gọi `POST /api/v1/quizzes/:quizId/attempts` lần 1 $\rightarrow$ Nhận `attemptId_1` (`status = 'IN_PROGRESS'`).
  2. Khi chưa hết giờ, sinh viên gọi lại `POST /api/v1/quizzes/:quizId/attempts` $\rightarrow$ Kiểm tra tính duy nhất của phiên làm bài đang mở.
  3. Giả lập thời gian hiện tại vượt quá `deadlineAt` (`now > deadlineAt`), sinh viên gọi `PUT /api/v1/quiz-attempts/:attemptId/answers/:questionId`.
  4. Sau khi `attemptId_1` đã kết thúc (`SUBMITTED` hoặc `EXPIRED`), sinh viên gọi `POST /api/v1/quizzes/:quizId/attempts` để xin làm lần 2 (vượt `maxAttempts = 1`).
- **Đầu ra kỳ vọng:**
  - Bước 2: Trả về lại chính `attemptId_1` đang `IN_PROGRESS` (không tăng `attemptNo`).
  - Bước 3: HTTP `409 Conflict` (`"Đã hết thời gian làm bài. Bài làm đã tự động đóng."`), đồng thời trạng thái `attemptId_1` trong DB chuyển sang `'EXPIRED'`.
  - Bước 4: HTTP `403 Forbidden` (`"Bạn đã sử dụng hết 1 lượt làm bài cho phép."`).

#### `TC-QUIZ-03`: Chấm điểm Tự động, Cập nhật Tiến độ Bài học & Tính Lũy đẳng khi Nộp bài (`submitQuiz` — T12, T13, T15)
- **Tham chiếu mã nguồn:** `QuizzesService.submitQuiz`.
- **Điều kiện tiên quyết:** Bài quiz (thuộc bài học bắt buộc $L_Q$) có `passScore = 70`, gồm 2 câu hỏi: Câu 1 (`points = 30`), Câu 2 (`points = 70`). Sinh viên đang có `attempt` `IN_PROGRESS`, chọn sai Câu 1 và chọn đúng Câu 2.
- **Đầu vào & Thao tác:**
  1. Gọi `POST /api/v1/quiz-attempts/:attemptId/submit` lần 1.
  2. Gọi lại `POST /api/v1/quiz-attempts/:attemptId/submit` lần 2.
  3. Thử sửa đáp án sau khi đã nộp qua `PUT /api/v1/quiz-attempts/:attemptId/answers/:questionId`.
- **Đầu ra kỳ vọng:**
  - Bước 1: HTTP `200/201`. Điểm tính theo công thức: $\text{round}(\frac{70}{30 + 70} \times 100) = 70$. Vì $70 \ge \text{passScore}(70) \implies \text{passed} = \text{true}$, `status = 'SUBMITTED'`.
  - Bước 2: Trả về kết quả y hệt Bước 1 (`score = 70, passed = true`), không chấm lại hay tạo thêm sự kiện Outbox.
  - Bước 3: HTTP `409 Conflict` (`"Lượt làm bài đã kết thúc, không thể thay đổi đáp án."`).
- **Hậu điều kiện DB:**
  - `lesson_progress` của bài học $L_Q$ được cập nhật `completed_at != NULL`.
  - Bảng `outbox_events` có đúng 1 bản ghi `event_type = 'QUIZ_ATTEMPT_SUBMITTED'`.

---

### NHÓM 7: BÀI TẬP TỰ LUẬN, QUẢN LÝ PHIÊN BẢN NỘP BÀI, CHẤM ĐIỂM & THÔNG BÁO (ASSIGNMENTS & NOTIFICATIONS)

#### `TC-ASG-01`: Lưu đa phiên bản nộp bài bất biến (`revision`) & Chặn nộp bài quá hạn (`dueDate` — T16, T17)
- **Tham chiếu mã nguồn:** `AssignmentsService.submitAssignment`.
- **Điều kiện tiên quyết:** Bài tập $A$ thuộc khóa học sinh viên đã đăng ký.
- **Đầu vào & Thao tác:**
  - Trường hợp 1A (Còn hạn nộp bài): Sinh viên nộp bài lần 1 (`comment: "Bản thảo 1"`), sau đó nộp tiếp lần 2 (`comment: "Bản hoàn chỉnh 2"`).
  - Trường hợp 1B (Quá hạn `dueDate`): Bài tập có `dueDate < now`. Sinh viên gọi `POST /api/v1/assignments/:assignmentId/submissions`.
- **Đầu ra kỳ vọng:**
  - 1A: Lần 1 trả về `revision = 1`; Lần 2 trả về `revision = 2`. Cả 2 bản ghi đều được giữ nguyên trong DB (không ghi đè bản ghi cũ). Mỗi lần nộp tạo 1 `OutboxEvent` (`ASSIGNMENT_SUBMITTED`) và 1 `Notification` cho giảng viên.
  - 1B: HTTP `400 Bad Request` (`"Đã quá hạn nộp bài tập."`).

#### `TC-ASG-02`: Giảng viên Chấm điểm Bài tập, Kiểm tra Biên `maxScore` & Tự động Hoàn thành Bài học (T18, T19)
- **Tham chiếu mã nguồn:** `AssignmentsService.gradeSubmission`.
- **Điều kiện tiên quyết:** Bài tập $A$ có `maxScore = 50`, `passScore = 30`. Sinh viên đã có bài nộp `submissionId`.
- **Đầu vào & Thao tác:**
  - Trường hợp 2A (Giảng viên khác không sở hữu khóa học chấm bài): Gọi `POST /api/v1/submissions/:submissionId/grade`.
  - Trường hợp 2B (Điểm chấm vượt `maxScore` của bài tập): Giảng viên sở hữu khóa học gửi `{ "score": 55, "feedback": "Tốt" }` ($55 \le 100$ thỏa mãn Zod schema nhưng $55 > \text{assignment.maxScore}(50)$).
  - Trường hợp 2C (Chấm điểm đạt yêu cầu `score >= passScore`): Giảng viên gửi `{ "score": 30, "feedback": "Đạt yêu cầu" }`.
- **Đầu ra kỳ vọng:**
  - 2A: HTTP `403 Forbidden` (`"Chỉ giảng viên sở hữu khóa học được thực hiện thao tác này."`).
  - 2B: HTTP `400 Bad Request` (`"Điểm số không được vượt quá thang điểm tối đa (50)."`).
  - 2C: HTTP `200/201`, bản ghi `AssignmentSubmission` cập nhật `score = 30, gradedAt != null, graderId = instructor.id`.
- **Hậu điều kiện DB:**
  - Do $30 \ge \text{passScore}(30)$, `LessonProgress.completedAt` của sinh viên cho bài học này được cập nhật khác `null`.
  - Bảng `notifications` có thông báo mới cho sinh viên (`type = 'ASSIGNMENT_GRADED'`).

---

### NHÓM 8: SỔ ĐIỂM ĐẠI HỌC, QUY ĐỔI ĐIỂM CHỮ (`A+`..`F`) & TÍNH GPA/CPA TÍCH LŨY (ACADEMIC GRADEBOOK — U4)

#### `TC-GRADE-01`: Kiểm thử Giá trị Biên Bảng Quy đổi Điểm Hệ 10 sang Điểm Chữ & Hệ 4 (`convertScore10ToGrade`)
- **Tham chiếu mã nguồn:** `convertScore10ToGrade` trong `apps/api/src/gradebook/grade-conversion.ts`.
- **Đầu vào & Đầu ra kỳ vọng (Tất cả điểm biên sau khi làm tròn 1 chữ số thập phân):**

| STT | Đầu vào `score10` | `finalScore10` (sau `round1`) | `letterGrade` kỳ vọng | `gpa4` kỳ vọng | `passed` kỳ vọng | Giải thích điểm biên |
| :-: | :---: | :---: | :---: | :---: | :---: | :--- |
| 1 | `10.5` | `10.0` | `A+` | `4.0` | `true` | Chặn trần (Clamp max 10.0) |
| 2 | `9.00` | `9.0` | `A+` | `4.0` | `true` | Biên dưới của `A+` |
| 3 | `8.95` | `9.0` | `A+` | `4.0` | `true` | Làm tròn lên chạm biên `9.0` |
| 4 | `8.94` | `8.9` | `A` | `3.7` | `true` | Biên trên của `A` |
| 5 | `8.50` | `8.5` | `A` | `3.7` | `true` | Biên dưới của `A` |
| 6 | `8.40` | `8.4` | `B+` | `3.5` | `true` | Biên trên của `B+` |
| 7 | `8.00` | `8.0` | `B+` | `3.5` | `true` | Biên dưới của `B+` |
| 8 | `7.90` | `7.9` | `B` | `3.0` | `true` | Biên trên của `B` |
| 9 | `7.00` | `7.0` | `B` | `3.0` | `true` | Biên dưới của `B` |
| 10 | `6.90` | `6.9` | `C+` | `2.5` | `true` | Biên trên của `C+` |
| 11 | `6.50` | `6.5` | `C+` | `2.5` | `true` | Biên dưới của `C+` |
| 12 | `6.40` | `6.4` | `C` | `2.0` | `true` | Biên trên của `C` |
| 13 | `5.50` | `5.5` | `C` | `2.0` | `true` | Biên dưới của `C` |
| 14 | `5.40` | `5.4` | `D+` | `1.5` | `true` | Biên trên của `D+` |
| 15 | `5.00` | `5.0` | `D+` | `1.5` | `true` | Biên dưới của `D+` |
| 16 | `4.90` | `4.9` | `D` | `1.0` | `true` | Biên trên của `D` |
| 17 | `4.00` | `4.0` | `D` | `1.0` | `true` | Biên dưới qua môn (`passed = true`) |
| 18 | `3.94` | `3.9` | `F` | `0.0` | `false` | Biên trên trượt môn (`passed = false`) |
| 19 | `-1.0` | `0.0` | `F` | `0.0` | `false` | Chặn sàn (Clamp min 0.0) |

#### `TC-GRADE-02`: Công thức Tính Điểm Tổng kết Học phần Trọng số 10% - 30% - 60% & Quy tắc Fallback
- **Tham chiếu mã nguồn:** `GradebookService.getStudentTranscript`, `computeWeightedCourseScore`.
- **Trường hợp 2A (Lớp học phần có đầy đủ Chuyên cần, Bài tập và Quiz):**
  - Lớp học phần có 4 bài học bắt buộc, sinh viên hoàn thành 3 bài $\implies \text{attendanceScore10} = \text{round1}(\frac{3}{4} \times 10) = 7.5$.
  - Lớp có 1 bài tập (`maxScore = 100`), sinh viên nộp 2 lần với điểm `60` và `80` (lấy điểm cao nhất `80`) $\implies \text{assignmentScore10} = 8.0$.
  - Lớp có 1 bài quiz, sinh viên làm 2 lần với điểm `70%` và `90%` (lấy điểm cao nhất `90%`) $\implies \text{quizScore10} = 9.0$.
  - **Kỳ vọng:**
    $$\text{finalScore10} = \text{round1}(7.5 \times 0.1 + 8.0 \times 0.3 + 9.0 \times 0.6) = \text{round1}(0.75 + 2.40 + 5.40) = \text{round1}(8.55) = 8.6$$
    Quy đổi: `letterGrade = 'A'`, `gpa4 = 3.7`, `passed = true`.
- **Trường hợp 2B (Lớp học phần chỉ có Video/PDF, KHÔNG có Assignment và KHÔNG có Quiz — Fallback Rule):**
  - Sinh viên hoàn thành $100\%$ bài học bắt buộc $\implies \text{attendanceScore10} = 10.0$.
  - Do `assignments.length === 0` và `quizzes.length === 0`, hệ thống tự động gán $\text{assignmentScore10} = \text{attendanceScore10} = 10.0$ và $\text{quizScore10} = \text{attendanceScore10} = 10.0$.
  - **Kỳ vọng:** $\text{finalScore10} = 10.0$, `letterGrade = 'A+'`, `gpa4 = 4.0`, `passed = true`.
- **Trường hợp 2C (Lớp học phần CÓ bài tập và bài quiz nhưng sinh viên CHƯA nộp bài nào):**
  - Sinh viên hoàn thành $100\%$ bài video $\implies \text{attendanceScore10} = 10.0$.
  - Bài tập chưa nộp $\implies \text{assignmentScore10} = 0.0$; Quiz chưa nộp $\implies \text{quizScore10} = 0.0$.
  - **Kỳ vọng:** $\text{finalScore10} = \text{round1}(10.0 \times 0.1 + 0 + 0) = 1.0$, `letterGrade = 'F'`, `gpa4 = 0.0`, `passed = false`.

#### `TC-GRADE-03`: Tính CPA Hệ 4, CPA Hệ 10 theo Trọng số Tín chỉ & Phân loại Học lực (`computeCumulativeStats`)
- **Tham chiếu mã nguồn:** `computeCumulativeStats`, `classifyAcademicStanding`.
- **Điều kiện tiên quyết:** Sinh viên đăng ký 3 học phần:
  1. Môn 1: `credits = 3`, `finalScore10 = 9.0` (`A+`, `gpa4 = 4.0`, `passed = true`).
  2. Môn 2: `credits = 4`, `finalScore10 = 7.5` (`B`, `gpa4 = 3.0`, `passed = true`).
  3. Môn 3: `credits = 2`, `finalScore10 = 3.0` (`F`, `gpa4 = 0.0`, `passed = false`).
- **Đầu ra kỳ vọng khi gọi `GET /api/v1/gradebook/my-transcript`:**
  - `totalRegisteredCredits` $= 3 + 4 + 2 = 9$.
  - `accumulatedCredits` $= 3 + 4 = 7$ (không cộng 2 tín chỉ của Môn 3 vì `passed = false`).
  - `cpa4` $= \text{round2}\left(\frac{4.0 \times 3 + 3.0 \times 4 + 0.0 \times 2}{9}\right) = \text{round2}\left(\frac{24}{9}\right) = 2.67$.
  - `cpa10` $= \text{round2}\left(\frac{9.0 \times 3 + 7.5 \times 4 + 3.0 \times 2}{9}\right) = \text{round2}\left(\frac{63}{9}\right) = 7.00$.
  - `academicStanding` $= \text{"Khá"}$ (vì $2.50 \le 2.67 < 3.20$).

#### `TC-GRADE-04`: Kiểm tra Biên Phân loại Học lực (`classifyAcademicStanding`)
- **Tham chiếu mã nguồn:** `classifyAcademicStanding`.
- **Đầu vào & Đầu ra kỳ vọng:**
  - `totalRegisteredCredits = 0, cpa4 = 0` $\rightarrow$ `"Chưa xếp loại"`.
  - `totalRegisteredCredits > 0`:
    - `cpa4 = 3.60` $\rightarrow$ `"Xuất sắc"`; `cpa4 = 3.59` $\rightarrow$ `"Giỏi"`.
    - `cpa4 = 3.20` $\rightarrow$ `"Giỏi"`; `cpa4 = 3.19` $\rightarrow$ `"Khá"`.
    - `cpa4 = 2.50` $\rightarrow$ `"Khá"`; `cpa4 = 2.49` $\rightarrow$ `"Trung bình"`.
    - `cpa4 = 2.00` $\rightarrow$ `"Trung bình"`; `cpa4 = 1.99` $\rightarrow$ `"Yếu"`.

#### `TC-GRADE-05`: Phân quyền Truy cập Bảng điểm Cá nhân & Sổ điểm Lớp học phần (`GradebookController`)
- **Tham chiếu mã nguồn:** `GradebookService.getStudentTranscript`, `GradebookService.getCourseGradebook`.
- **Đầu vào & Thao tác:**
  - Trường hợp 5A: `INSTRUCTOR` hoặc `ADMIN` gọi `GET /api/v1/gradebook/my-transcript`.
  - Trường hợp 5B: `STUDENT` gọi `GET /api/v1/gradebook/courses/:courseId`.
  - Trường hợp 5C: `INSTRUCTOR` B (không phải chủ sở hữu lớp học phần của `INSTRUCTOR` A) gọi `GET /api/v1/gradebook/courses/:courseId_of_A`.
  - Trường hợp 5D: `INSTRUCTOR` A (chủ sở hữu) hoặc `ADMIN` gọi `GET /api/v1/gradebook/courses/:courseId_of_A`.
- **Đầu ra kỳ vọng:**
  - 5A: HTTP `403 Forbidden` (`"Chỉ sinh viên mới có bảng điểm cá nhân."`).
  - 5B & 5C: HTTP `403 Forbidden` (`"Bạn không có quyền xem sổ điểm của lớp học phần này."`).
  - 5D: HTTP `200 OK`, trả về `InstructorCourseGradebookResponse` với `studentsCount === rows.length` và `passedCount === rows.filter(r => r.passed).length`.

---

## PHẦN 3: MA TRẬN TRUY VẾT YÊU CẦU — MÃ NGUỒN — KIỂM THỬ TỰ ĐỘNG (TRACEABILITY MATRIX)

Bảng dưới đây ánh xạ các kịch bản kiểm thử trong tài liệu này với các tệp kiểm thử tự động (`*.spec.ts`) hiện có trong kho mã nguồn:

| Mã Kịch bản | Miền Nghiệp vụ | Tệp Logic Nguồn (`apps/api` / `packages/contracts`) | Tệp Kiểm thử Tự động (`Vitest`) |
| :--- | :--- | :--- | :--- |
| `TC-AUTH-01` .. `06` | Auth, Session, CSRF, Rate-Limit, RBAC | `apps/api/src/auth/auth.service.ts`, `login-rate-limiter.service.ts`, `policy.service.ts` | `apps/api/src/auth/auth.spec.ts` |
| `TC-ACAD-01` .. `02` | Bảng tin Học vụ (`U1`) | `apps/api/src/announcements/announcements.service.ts` | `apps/api/src/announcements/announcements.spec.ts` |
| `TC-ACAD-03` .. `04` | Hồ sơ Sinh viên (MSSV) & Học kỳ (`U2`) | `apps/api/src/academic/academic.service.ts` | `apps/api/src/academic/academic.spec.ts` |
| `TC-COURSE-01` .. `04` | Khóa học, Đóng băng cấu trúc, Kiểm dịch Media | `apps/api/src/courses/publish-validation.ts`, `media-validation.ts` | `apps/api/src/courses/courses.spec.ts` |
| `TC-REG-01` .. `06` | Đăng ký Tín chỉ, Trùng lịch, Trần 24 TC (`U3`) | `apps/api/src/courses/registration-rules.ts`, `courses.controller.ts` | `apps/api/src/courses/registration-rules.spec.ts` |
| `TC-PROG-01` .. `04` | Phát học liệu & Tiến độ Video/PDF đơn điệu | `apps/api/src/learning/progress.ts`, `learning.controller.ts` | `apps/api/src/learning/progress.spec.ts` |
| `TC-QUIZ-01` .. `03` | Trắc nghiệm, Chống lộ đáp án, Chấm tự động | `apps/api/src/quizzes/quizzes.service.ts` | `apps/api/src/quizzes/quizzes.spec.ts` |
| `TC-ASG-01` .. `02` | Bài tập, Đa phiên bản, Chấm điểm & Thông báo | `apps/api/src/assignments/assignments.service.ts` | `apps/api/src/assignments/assignments.spec.ts` |
| `TC-GRADE-01` .. `05` | Bảng điểm, Quy đổi `A+..F`, GPA/CPA (`U4`) | `apps/api/src/gradebook/grade-conversion.ts`, `gradebook.service.ts` | `apps/api/src/gradebook/gradebook.spec.ts` |

### Lệnh thực thi kiểm chứng độc lập
```bash
# Chạy toàn bộ bộ kiểm thử đơn vị & hợp đồng nghiệp vụ (Vitest)
pnpm test

# Kiểm tra tính đúng đắn của kiểu dữ liệu & hợp đồng Zod/TypeScript trên toàn monorepo
pnpm typecheck

# Kiểm tra quy tắc mã nguồn tĩnh (ESLint)
pnpm lint
```
