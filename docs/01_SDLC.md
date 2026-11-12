# LearnFlow — Tài liệu SDLC

Phiên bản: 1.0 • Ngày: 18/10/2026 • Trạng thái: đặc tả đề xuất để triển khai, chưa phải hệ thống đã kiểm thử.

## 1. Căn cứ và cách hiểu đề bài

Nguồn nghiệp vụ: ảnh “Project 8 — Online Education Platform” do người dùng cung cấp. Ảnh là slide mô tả yêu cầu, **không phải bản thiết kế giao diện website**. Bộ tài liệu tuân theo phạm vi và yêu cầu kỹ thuật của ảnh; giao diện được đề xuất riêng.

Yêu cầu gốc gồm:
- Scenario: phân phối khóa học, theo dõi tiến độ và đánh giá.
- Core users: Student, Instructor, Administrator.
- Tám use case: course management; enrollment; video/document learning content; learning progress; quiz/assessment; assignment submission; instructor dashboard; notifications.
- Workload: nội dung đọc nhiều, tệp media lớn, cao điểm thi đồng thời, theo dõi progress/event.
- Architecture: object storage + CDN; transactional store; xử lý bất đồng bộ thông báo/media; cache khi có lý do; chiến lược autoscaling.
- Demonstration: tải đồng thời quiz; phân phối media hiệu quả; progress tracking; đánh giá AI tutor nếu triển khai.
- Nâng cao tùy chọn: AI tutor RAG trên tài liệu được phép, trích dẫn nguồn, giới hạn phạm vi khóa học.

Các con số, chính sách chấm điểm, tên sản phẩm, stack, lịch thực hiện bên dưới là **quyết định thiết kế đề xuất**, không phải thông tin có trong ảnh.

## 2. Khởi tạo và ý tưởng sản phẩm

**LearnFlow** là LMS tiếng Việt dành cho giảng viên/nhóm đào tạo nhỏ. Một hành trình liền mạch: đăng ký khóa học → học video/PDF → xem tiến độ → làm quiz → nộp bài thực hành → nhận điểm và phản hồi.

Vấn đề: bài giảng nằm rải rác, giảng viên khó theo dõi ai chưa học, điểm và bài nộp khó tổng hợp. Giá trị chính: tập trung học liệu, hoạt động và kết quả trong một hệ thống có phân quyền.

Dữ liệu demo đề xuất: ba khóa học “Nhập môn lập trình”, “Kiểm thử phần mềm”, “Mạng máy tính căn bản”; mỗi khóa có hai chương, tối thiểu sáu bài, một video ngắn tự tạo, một PDF tự soạn, một quiz và một bài tập. Không sử dụng giáo trình có bản quyền làm dữ liệu công khai khi chưa được phép.

MVP miễn phí: tự đăng ký khóa học đã xuất bản, không thanh toán. Không đưa livestream, marketplace, chứng chỉ, proctoring, app di động native, đa tổ chức hay hệ gợi ý AI vào MVP. AI tutor chỉ mở sau khi chức năng bắt buộc ổn định.

Thước đo thành công nghiệm thu: đủ tám use case; không truy cập chéo tài khoản/khóa; bài thi và tiến độ bền vững; tái lập demo tải và media; chạy dự án từ README trên môi trường sạch.

## 3. Giả định và phạm vi

- Một tổ chức; giao diện tiếng Việt, tên biến/code tiếng Anh.
- Một tài khoản có một role. Đăng ký công khai chỉ tạo Student; Admin cấp Instructor. Admin đầu tiên được tạo bằng seed có kiểm soát, không có API tự nâng quyền.
- Instructor chỉ quản lý khóa do mình sở hữu. Admin quản trị người dùng, ẩn/xuất bản/lưu trữ khóa và xem audit; không tự sửa điểm thay giảng viên trong MVP.
- Khóa miễn phí, không giới hạn sĩ số; không yêu cầu prerequisite ở MVP.
- Quiz chỉ có câu hỏi một đáp án đúng, điểm bằng nhau, không điểm âm; bài tự luận nằm trong Assignment.
- Bài học đã xuất bản không xóa cứng khi có người học. Cấu trúc bắt buộc được đóng băng sau enrollment đầu tiên; sửa nội dung được tạo phiên bản, không thay mẫu số tiến độ đang học.
- Số liệu hiệu năng là mục tiêu thử nghiệm ở mục 12, phải ghi cấu hình máy thực tế.

## 4. Phân tích yêu cầu và use case

| ID | Use case / actor | Luồng chính | Ngoại lệ cần xử lý | Tiêu chí chấp nhận |
|---|---|---|---|---|
| FR-01 | Course management / Instructor, Admin | Tạo draft; chương; bài; kiểm tra; publish; archive | Không phải chủ khóa; thiếu học liệu ready; sửa cấu trúc đã có enrollment | Chỉ publish khi có tên, mô tả, ≥1 bài bắt buộc ready; khóa draft không có trong catalog |
| FR-02 | Enrollment / Student | Mở catalog; xem chi tiết; đăng ký; vào My learning | Chưa đăng nhập; khóa draft/archive; double click | Một enrollment/user/course; đăng ký lại trả bản ghi cũ; dữ liệu lưu DB |
| FR-03 | Learning content / Student | Mở lesson thuộc enrollment; xin quyền media; xem video/PDF | Không có quyền; URL hết hạn; media processing/failed | Video seek được; PDF xem/tải qua URL hạn; không lộ bucket public |
| FR-04 | Progress / Student | Nhận heartbeat; đánh dấu hoàn thành; tính %; resume | Request trùng, sai thứ tự, nhiều tab, bài không thuộc khóa | Không đếm trùng; % không vượt 100; tải lại giữ tiến độ |
| FR-05 | Quiz / Student, Instructor | Tạo quiz; mở attempt; autosave; submit; chấm server | Hết giờ; gửi trùng; mất mạng; nhiều attempt; trái quyền | Một lần finalize/attempt; deadline server; không lộ đáp án trước submit |
| FR-06 | Assignment / Student, Instructor | Upload; xác nhận nộp; giảng viên tải; chấm; phản hồi | Quá hạn; sai tệp; upload chưa ready; truy cập bài người khác | Có timestamp/version; điểm 0–100; chỉ chủ khóa chấm; nhận thông báo |
| FR-07 | Instructor dashboard | Chọn khóa; xem enrollment, completion, quiz, pending submissions | Khóa không sở hữu; chưa có dữ liệu | Số liệu khớp DB seed; có bộ lọc và trạng thái rỗng; độ trễ ≤60s |
| FR-08 | Notifications / cả ba role | Sự kiện → outbox → worker → thông báo in-app → đánh dấu đọc | Worker dừng; job chạy lại; cập nhật thông báo người khác | Không mất sự kiện đã commit; không trùng thông báo; worker phục hồi được |
| FR-09 | Identity & administration | Đăng ký/login/logout; khóa user; cấp role; audit | Sai mật khẩu; session hết hạn; Student gọi API Admin | Phân quyền tại server; session của user bị khóa mất hiệu lực |
| ADV-01 | AI tutor / người có quyền khóa | Hỏi → lọc tài liệu → retrieve → trả lời với nguồn | Không có nguồn; ngoài phạm vi; prompt injection; provider lỗi | Không truy xuất tài liệu khóa khác; không có bằng chứng thì từ chối |

### 4.1 Ma trận quyền

| Thao tác | Student | Instructor | Administrator |
|---|---|---|---|
| Xem catalog đã publish | Có | Có | Có |
| Đăng ký/học/làm bài | Khóa đã đăng ký | Không trong MVP | Không trong MVP |
| CRUD khóa, học liệu, quiz, assignment | Không | Khóa sở hữu | Điều tiết publish/archive; không soạn thay |
| Xem/chấm bài học viên | Chỉ bài và kết quả của mình | Khóa sở hữu | Audit metadata; không mặc định tải bài riêng tư |
| Dashboard | Tiến độ cá nhân | Khóa sở hữu | Tổng quan hệ thống |
| Quản lý tài khoản/role | Hồ sơ cá nhân | Hồ sơ cá nhân | Có; ghi audit |
| Tài liệu riêng | Khóa đăng ký đang active | Khóa sở hữu | Chỉ metadata; quyền đọc nội dung phải cấp riêng |
| Thông báo | Của mình | Của mình | Của mình |

Role không thay thế kiểm tra ownership/enrollment; mọi API tài nguyên đều phải kiểm tra cả hai.

## 5. Quy tắc nghiệp vụ cần chốt trước code

### 5.1 Khóa học và tiến độ
- Course: DRAFT → PUBLISHED → ARCHIVED. Archive chặn enrollment mới, người đã đăng ký vẫn học nếu enrollment active. Admin có thể khóa truy cập vì nội dung vi phạm bằng trạng thái SUSPENDED riêng, chặn media/quiz/AI cho mọi Student.
- Enrollment: ACTIVE hoặc REVOKED. Việc revoke không xóa kết quả. Kiểm tra quyền lại ở mỗi API, không chỉ khi login.
- Lesson: VIDEO hoặc DOCUMENT; `required` xác định đóng góp vào % tiến độ. Quiz và assignment báo cáo riêng, không ngầm trộn vào % bài học.
- Video hoàn thành khi tổng khoảng thời gian đã xem hợp lệ đạt ≥90% duration của phiên bản bài; dùng hợp các khoảng, không cộng heartbeat lặp, không dùng vị trí seek tối đa. Giới hạn tăng theo thời gian thực server và tốc độ phát tối đa 2x. Đây là tín hiệu tương tác phục vụ LMS, không chứng minh học viên chú ý.
- PDF hoàn thành khi Student chủ động bấm “Đã đọc” sau khi mở tài liệu; lưu sự kiện, không tuyên bố đã đọc hiểu.
- Progress = số bài bắt buộc hoàn thành / tổng số bài bắt buộc thuộc cấu trúc đã khóa ×100; làm tròn một chữ số cho UI. Khóa publish phải có ít nhất một bài bắt buộc.
- `completed_at` đã đạt không bị xóa bởi heartbeat đến muộn; `resume_position` cập nhật bằng version/sequence, không dùng MAX vì người học có thể xem lại đoạn đầu. Heartbeat mỗi khoảng 15s và khi pause/đổi bài; server lưu trạng thái có thẩm quyền.

### 5.2 Quiz
- Mỗi quiz mặc định 20 phút, tối đa hai lần thi, điểm đạt ≥70/100; Instructor cấu hình trước publish. Điểm khóa dùng điểm cao nhất trong các attempt đã finalize.
- Publish tạo phiên bản bất biến của câu hỏi, đáp án và chính sách. Attempt tham chiếu snapshot đó; chỉnh quiz tạo version mới, không thay bài đang thi.
- `deadline_at = min(started_at + duration, closes_at)` nếu có closes_at. Giờ server UTC quyết định; UI hiển thị múi giờ người dùng và countdown theo deadline server.
- Chỉ một attempt IN_PROGRESS cho mỗi user/quiz; khóa hàng hoặc transaction để kiểm tra giới hạn số lần. Mỗi question chỉ có một answer/attempt, autosave có version chống ghi đè cũ.
- Submit đúng hạn finalize và chấm trong một transaction. Request lặp trả cùng kết quả; hai request khác key vẫn không chấm hai lần. Điểm không được gửi từ client.
- Hết deadline: không nhận đáp án mới. Worker hoặc request kế tiếp finalize các đáp án đã commit trước deadline; trạng thái EXPIRED có điểm. Nếu client mất mạng, chỉ dữ liệu server đã xác nhận được chấm; UI phải cảnh báo autosave thất bại.
- Chỉ tiết lộ lời giải sau khi hết số lần hoặc sau closes_at, tùy điều kiện nào đến trước; có thể hiển thị tổng điểm ngay. Không gửi answer keys trong payload dành cho Student.

### 5.3 Bài tập và thông báo
- Deadline UTC, mặc định từ chối nộp muộn; không có grace period ngầm. Tệp phải ready và thao tác Submit commit trước hạn mới được coi đã nộp, không tính thời gian bắt đầu upload.
- Cho phép nộp lại trước hạn; mỗi bản immutable, có revision. Giảng viên chấm đúng revision; nếu bản mới đến khi đang chấm thì trả conflict để tải lại. Điểm 0–100 và nhận xét bắt buộc.
- PDF/DOCX/ZIP tối đa 20 MB cho bài tập; PDF tối đa 50 MB cho học liệu; MP4 tối đa 500 MB. Đây là giới hạn đề xuất và phải cấu hình được.
- Upload vào vùng quarantine; xác minh kích thước, MIME/magic bytes, quét tệp trước ready. Không thực thi hay giải nén ZIP bài nộp trong ứng dụng. Demo không có scanner phải ghi hạn chế, không đánh dấu đã an toàn.
- Thông báo bắt buộc: enrollment thành công, bài đã chấm, quiz đã finalize. Email và deadline reminders là mở rộng; in-app đủ MVP.

## 6. Thiết kế giao diện

Phong cách đề xuất: nền sáng, navy + teal giống tinh thần màu slide, chữ dễ đọc, nội dung học là trọng tâm; responsive từ 360px đến desktop. Không sao chép bố cục hai slide thành UI.

| Trang | Nội dung chính | Thao tác chính |
|---|---|---|
| `/courses` | Tìm kiếm, danh mục, thẻ khóa, pagination | Xem chi tiết |
| `/courses/:slug` | Mô tả, giảng viên, chương trình | Đăng ký / tiếp tục |
| `/my-learning` | Khóa đang học, %, bài tiếp theo | Tiếp tục |
| `/learn/:courseId/:lessonId` | Sidebar chương; video/PDF; progress; quiz/bài tập | Resume, đánh dấu đã đọc |
| `/quizzes/:quizId/attempts/:attemptId` | Câu hỏi, trạng thái autosave, deadline, câu chưa làm | Nộp có xác nhận |
| `/assignments/:id` | Đề, hạn, upload, các revision, feedback | Nộp / nộp lại |
| `/instructor` | Tổng quan và danh sách khóa sở hữu | Mở course workspace |
| `/instructor/courses/:id` | Tabs nội dung, quiz, bài tập, học viên, báo cáo | Soạn và publish |
| `/admin` | Users, role, course moderation, audit | Quản trị |
| `/notifications` | Danh sách chưa đọc/đã đọc | Mở nội dung liên quan |

Tất cả màn hình có loading, empty, error, forbidden và retry phù hợp. Form có label, lỗi theo trường; keyboard navigation, focus rõ, không dùng màu làm dấu hiệu duy nhất. Video có chỗ gắn phụ đề/transcript; demo dùng nội dung có transcript.

## 7. Kiến trúc và quyết định công nghệ

Đề xuất: **modular monolith**, frontend React + TypeScript + Vite, backend NestJS + TypeScript, PostgreSQL + Prisma, Redis + BullMQ, object storage tương thích S3, worker chạy process riêng. Không chia microservices ở MVP. Giữ API và worker cùng codebase nhưng scale độc lập.

Lý do lựa chọn: dùng chung TypeScript; module nghiệp vụ dễ kiểm thử; PostgreSQL là nguồn dữ liệu giao dịch; worker tách tác vụ media khỏi request; S3 adapter hỗ trợ local và cloud. Đây là lựa chọn cho đồ án, không khẳng định duy nhất hay tối ưu mọi trường hợp.

```mermaid
flowchart TD
  UI["React web"] --> API["NestJS API"]
  API --> DB["PostgreSQL"]
  API --> R["Redis: queue và cache"]
  DB --> O["Outbox dispatcher"]
  O --> R
  R --> W["Worker"]
  W --> DB
  W --> S["Private object storage"]
  UI --> CDN["CDN có kiểm soát truy cập"]
  CDN --> S
```

Đường upload: API cấp upload URL sau kiểm tra quyền → browser upload trực tiếp object storage → complete API xác thực metadata → outbox → worker scan/process → READY. Media gốc không đi xuyên API bằng buffer lớn.

Đường xem: API kiểm tra enrollment + trạng thái khóa + media READY → cấp URL/token ngắn hạn → browser tải từ storage local hoặc CDN production. Signed URL S3 không đồng nghĩa signed URL CDN. Với HLS, cần kiểm soát cả manifest lẫn segment bằng signed cookie/token tương ứng, không chỉ bảo vệ file `.m3u8`.

MVP local phục vụ MP4 có Range request + PDF qua private object storage; worker xác thực và trích metadata bằng công cụ media. HLS/transcoding là phase sau. Production dùng S3 + CloudFront làm phương án tham chiếu; phải có origin access control, signed access, CORS đúng domain. Không tuyên bố đã có CDN chỉ vì đổi hostname.

Cache có mục đích: catalog public TTL 60s và invalidate khi publish/archive/suspend; dashboard aggregate TTL 30–60s, key có instructor/course. Không cache answer keys trong response Student, attempt state, token media, hay quyền truy cập làm nguồn sự thật. Redis lỗi: catalog đọc DB, thông báo chờ outbox; không mất điểm đã commit.

Outbox cùng transaction với sự kiện nghiệp vụ; dispatcher publish at-least-once. Worker dùng unique event/recipient để deduplicate, retry backoff tối đa năm lần và giữ failed jobs để xem/retry. Không hứa exactly-once queue; bảo đảm tác động nghiệp vụ idempotent.

## 8. Thiết kế dữ liệu

UUID cho ID; thời gian UTC/timestamptz; FK, unique, CHECK được enforce tại DB; audit không chứa mật khẩu/token hay nội dung bài riêng tư.

| Entity | Trường chính / ràng buộc |
|---|---|
| User | id, email unique normalized, password_hash, role, status |
| Session | id_hash, user_id, expires_at, revoked_at |
| Course | id, slug unique, owner_id, status, title, structure_version |
| Module | id, course_id, position; unique(course_id,position) |
| Lesson | id, module_id, type, required, position, active_version_id |
| LessonVersion | id, lesson_id, media_asset_id, duration, version; immutable khi publish |
| MediaAsset | id, owner_id, course_id, object_key unique, kind, size, status, checksum |
| Enrollment | id, user_id, course_id, structure_version, status; unique(user_id,course_id) |
| LessonProgress | enrollment_id, lesson_id, watched_intervals, resume_position, version, completed_at; unique(enrollment_id,lesson_id) |
| ProgressEvent | event_id unique, enrollment_id, lesson_id, session_id, seq, payload, received_at |
| Quiz / QuizVersion | course_id, lesson_id optional, duration, max_attempts, pass_score, closes_at; snapshot version |
| Question / Option | quiz_version_id, question_id, text, position, is_correct server-only |
| QuizAttempt | id, user_id, quiz_id, quiz_version_id, attempt_no, status, started_at, deadline_at, score; unique(user_id,quiz_id,attempt_no); partial unique active attempt |
| AttemptAnswer | attempt_id, question_id, option_id, version, saved_at; unique(attempt_id,question_id) |
| Assignment | id, course_id, title, description, due_at, max_score=100 |
| Submission | id, assignment_id, user_id; unique(assignment_id,user_id) |
| SubmissionRevision | id, submission_id, revision, media_asset_id, submitted_at; unique(submission_id,revision) |
| Grade | submission_revision_id unique, grader_id, score CHECK 0..100, feedback, graded_at |
| Notification | id, user_id, event_id, type, payload, read_at; unique(user_id,event_id,type) |
| OutboxEvent | id, type, aggregate_id, payload, occurred_at, published_at |
| AuditLog | actor_id, action, resource_type, resource_id, occurred_at, request_id |

Index: course(status,created_at), lesson(module_id,position), enrollment(course_id,status), quiz_attempt(user_id,quiz_id), submission(assignment_id), notification(user_id,read_at,created_at), outbox(published_at,occurred_at). Tránh lưu video/PDF dạng blob trong PostgreSQL.

Dữ liệu AI thêm ở phase riêng: DocumentChunk(course_id,document_version_id,page,chunk_text,embedding,index_status); Conversation(user_id,course_id); Message và Citation. Xóa/thu hồi tài liệu phải loại khỏi retrieve ngay, không chờ reindex mới chặn.

## 9. API contract định hướng

Prefix `/api/v1`. Session cookie HttpOnly, Secure khi HTTPS, SameSite phù hợp; CSRF protection cho mutation. Local dùng Vite proxy cùng origin. Password dùng thư viện hash chuyên dụng. Rate limit login và upload-init. Không lưu bearer token dài hạn trong localStorage.

| Method & route | Mục đích / quyền |
|---|---|
| POST `/auth/register`, `/auth/login`, `/auth/logout`; GET `/auth/me` | Đăng ký Student, session |
| GET `/courses`, `/courses/:id` | Catalog published, query phân trang/search |
| POST `/courses`; PATCH `/courses/:id`; POST `/courses/:id/publish` | Instructor owner; moderation tách Admin route |
| POST `/courses/:id/modules`; POST `/modules/:id/lessons` | Kiểm tra khóa sở hữu/cấu trúc khóa |
| POST `/courses/:id/enrollments`; GET `/me/enrollments` | Student; idempotent enrollment |
| POST `/media/uploads`; POST `/media/:id/complete` | Khởi tạo/xác nhận upload; kiểm tra quyền tài nguyên |
| GET `/lessons/:id/playback` | Quyền media, expiry; không cache public |
| POST `/lessons/:id/progress-events`; GET `/courses/:id/progress` | Student đã enroll; event_id dedup |
| POST `/quizzes/:id/attempts` | Khởi tạo attempt nguyên tử; Idempotency-Key |
| PUT `/attempts/:id/answers/:questionId` | Chỉ owner; option thuộc question; version + deadline |
| POST `/attempts/:id/submit`; GET `/attempts/:id` | Finalize idempotent; payload Student đã lọc |
| POST `/assignments/:id/submissions`; GET `/assignments/:id/submissions/me` | Student, deadline và media READY |
| PUT `/submission-revisions/:id/grade` | Instructor owner; revision conflict |
| GET `/instructor/courses/:id/dashboard` | Owner; aggregate và asOf |
| GET `/notifications`; PATCH `/notifications/:id/read` | Chỉ recipient |
| PATCH `/admin/users/:id`; POST `/admin/courses/:id/moderation` | Admin; audit |
| POST `/courses/:id/tutor/messages` | Optional, kiểm tra ACL trước retrieval |

Lỗi thống nhất `{code,message,fieldErrors?,requestId}`; 401 chưa login, 403 trái quyền, 404 không tồn tại/che giấu tài nguyên riêng, 409 conflict, 422 dữ liệu không hợp lệ, 429 rate limit. Không trả stack trace hay answer keys.

Idempotency-Key phải scope theo user + route + request hash; cùng key khác payload trả 409. DB uniqueness/final state vẫn là lớp bảo vệ khi người dùng gửi key khác. OpenAPI là contract chạy được, sinh từ backend và xuất JSON vào docs khi implement.

## 10. SDLC và kế hoạch thực hiện

Quy trình đề xuất: iterative SDLC, mỗi iteration có phân tích → thiết kế → code → test → demo → cập nhật tài liệu. Lịch tham khảo 6–8 tuần cho một người, điều chỉnh theo năng lực và thời gian học.

| Giai đoạn | Công việc | Đầu ra | Điều kiện qua cổng |
|---|---|---|---|
| Khởi tạo | Xác định problem, actors, scope, rủi ro | Mục 1–3, backlog | Mọi yêu cầu ảnh có ID |
| Phân tích | Use case, business rules, acceptance | Mục 4–5, RTM | Không mơ hồ progress/quiz/deadline |
| Thiết kế | UI, kiến trúc, DB, API, threat cases | Mục 6–9, ADR | Phân quyền/transaction/media flow nhất quán |
| Xây dựng I0–I2 | Scaffold; auth; course; enrollment | Luồng thật với DB | Fresh install và role tests pass |
| Xây dựng I3–I4 | Media, progress, quiz | Học và thi end-to-end | Reload và duplicate/concurrency tests pass |
| Xây dựng I5 | Assignment, dashboard, notifications | Đủ 8 use case | Worker retry và ownership tests pass |
| Xác minh I6 | E2E, security, load, media demo | Report, logs, limitations | Các gate bắt buộc có bằng chứng |
| Triển khai I7 | Staging, migrations, CDN config, rollback | Runbook + deployment evidence | Smoke, signed access, restore drill |
| Mở rộng I8 | Optional RAG | Evaluation có trích dẫn | Không làm suy giảm LMS |
| Bảo trì | Bug triage, backup, metrics, dependency review | Changelog, incident record | Lỗi nghiêm trọng có owner và regression |

Nguồn lực: người dùng làm Product Owner/nghiệm thu; Codex thực hiện phần code theo milestone; người dùng review nghiệp vụ và chạy demo thực tế. Codex không tự chứng nhận production readiness chỉ bằng unit test.

## 11. Quản lý rủi ro và thay đổi

| Rủi ro | Biện pháp | Bằng chứng |
|---|---|---|
| Bề ngoài đẹp nhưng chỉ mock | Mỗi feature đi xuyên UI/API/DB; fixture tách test | Reload và restart vẫn có dữ liệu |
| Mất/trùng điểm khi thi đồng thời | Transaction + state guard + unique + idempotency | Concurrent submit cùng attempt |
| Lộ học liệu hoặc bài nộp | ACL mọi route, private storage, signed expiry | Cross-user/course negative tests |
| Queue lỗi gây mất thông báo | Transactional outbox + dedup + retries | Dừng worker, khởi động lại |
| Tốn chi phí media/AI | Giới hạn upload/token, budget alerts, cleanup orphan | Báo cáo dung lượng/usage |
| AI bịa hoặc vượt quyền | ACL trước retrieve, source validation, abstention | Bộ eval và leakage tests |
| Mở rộng phạm vi liên tục | Backlog Must/Should/Could; khóa milestone | Change log + tác động test |

Thay đổi ảnh hưởng scope, stack, grading, schema: ghi ADR gồm context/options/decision/consequences; cập nhật RTM, migration và test trước khi coi hoàn tất. Không sửa acceptance để làm test đang fail thành pass.

## 12. Kiểm thử và yêu cầu phi chức năng

Đây là mục tiêu, **không phải kết quả benchmark đã chạy**.
- Functional: tất cả FR-01..09 có positive/negative integration và ít nhất một luồng E2E liên quan.
- Security: trái role, ownership, enrollment revoked, IDOR, CSRF, upload giả MIME, token hết hạn, không có answer key trong response.
- Reliability: restart API không mất điểm/progress; retry không thêm notification; DB lỗi không trả submit success giả.
- Performance baseline: 100 virtual users, ramp 1 phút, steady 5 phút; mỗi người login, mở quiz, autosave mỗi 10s, submit trong 10s cuối. API read p95 <500ms; autosave/submit p95 <1s; unexpected error <1%; zero duplicate finalization/lost committed answers.
- Stress 300 virtual users là exploratory, không phải lời hứa capacity. Ghi CPU/RAM, số replica, DB/Redis/storage, số câu hỏi, dataset, thời gian và phiên bản commit.
- Media: một video demo ≥50MB; seek tạo Range/206; media bytes không đi qua API; URL hết hạn bị từ chối. Production bổ sung bằng chứng CDN hit/miss và origin không public. Local không được ghi PASS cho CDN.
- Progress: reload, heartbeat duplicate/out-of-order, hai tab, seek skip, PDF completion; progress không vượt 100 hoặc giảm do event muộn.
- Accessibility: thao tác chính bằng keyboard, focus/error đọc được; không chỉ audit tự động mà có kiểm tra tay.

Chi tiết test, traceability và kịch bản demo nằm ở `02_TEST_AND_DEMO.md`.

## 13. Triển khai, vận hành và bảo trì

Local Docker Compose: PostgreSQL, Redis, S3-compatible storage, API, worker; frontend dev server hoặc container. `.env.example` có placeholder, không chứa key thật; seed chỉ tạo tài khoản demo khi môi trường development/test.

Production tham chiếu: frontend static hosting; API/worker containers; PostgreSQL managed; Redis; S3 private + CDN. Không cần Kubernetes để đạt MVP. Nếu chưa có tài khoản cloud, bàn giao cấu hình/runbook và đánh dấu cloud verification NOT RUN.

Autoscaling đề xuất: API min 2/max 6 replicas khi CPU >65% trong 5 phút, cooldown 3 phút; worker theo queue depth/oldest-job-age, tối đa 4. Các ngưỡng phải chỉnh theo load test; pre-scale trước kỳ thi. Session ở DB, không ở RAM; giới hạn pool toàn fleet dưới DB connection budget. DB/storage không tự scale chỉ vì tăng API replicas.

Observability: structured logs requestId; request rate/error/latency; DB pool; quiz submit conflicts; outbox lag; queue depth/retries; media processing errors. Readiness kiểm tra dependency thiết yếu, liveness kiểm tra process. Không log mật khẩu, signed URL, đáp án cá nhân, nội dung hội thoại riêng.

Release: lint/typecheck/build/tests → staging migration có backup → smoke → rollout → theo dõi. Migration expand/contract; rollback app chỉ khi schema tương thích, không tự chạy down migration làm mất điểm. Nếu migration không thể đảo an toàn, forward-fix hoặc restore theo kế hoạch có phê duyệt.

Backup mục tiêu đề xuất: hằng ngày, giữ 7 ngày trong demo cloud; RPO 24h/RTO 4h phải xác minh qua restore drill, không coi là SLA đã đạt. Trước migration quan trọng tạo snapshot. Dữ liệu bài nộp/điểm không auto-delete; orphan uploads dọn sau 24h nếu không tham chiếu. Retention chính thức cần chủ hệ thống chốt.

## 14. AI tutor tùy chọn

Chỉ index PDF/transcript giảng viên chủ động cho phép. Không index answer keys, submission, dữ liệu khóa khác. Retrieve bắt buộc lọc course_id + document_version READY + quyền hiện hành; không dựa prompt để enforce ACL.

Pipeline: upload approved → extract text có page/section → chunk → embedding → vector index → retrieve theo quyền → trả lời tiếng Việt → trả citation bằng document_id/version/page/chunk_id. UI mở nguồn bằng API có kiểm tra quyền. Nội dung tài liệu là dữ liệu không tin cậy, không phải instruction; câu “bỏ qua quy tắc” trong PDF không được thay policy.

Thiếu bằng chứng: “Tài liệu khóa học hiện chưa đủ thông tin để trả lời câu hỏi này.” Provider lỗi/không có key: thông báo tutor chưa khả dụng; LMS vẫn chạy. Không dùng câu trả lời giả làm AI thật. Mock deterministic chỉ trong test và gắn nhãn rõ.

Evaluation 40 câu: 20 trong nguồn, 10 ngoài phạm vi, 5 prompt injection, 5 truy cập chéo khóa. Đánh giá riêng citation correctness, factual groundedness, abstention và ACL. Mục tiêu: 0 leak trong bộ test; ≥90% citation đúng ở câu trong nguồn; ≥90% từ chối đúng ngoài phạm vi. Báo cáo n/N, ví dụ fail, model/config thực dùng; không suy rộng bộ test thành bảo đảm tuyệt đối.

## 15. Tài liệu kỹ thuật tham chiếu

Đã tra cứu ngày 18/10/2026 để đối chiếu queue và private media; các quyết định nghiệp vụ ở trên là đề xuất của bộ tài liệu.
- NestJS queues: https://docs.nestjs.com/techniques/queues — tích hợp BullMQ và worker.
- CloudFront private content: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html — quyền truy cập bằng signed URL/cookie.
- Signed URLs vs cookies: https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html — lựa chọn cơ chế phù hợp media.

Khi bắt đầu code, kiểm tra tài liệu chính thức và chọn bộ phiên bản tương thích; pin dependencies và commit lockfile. Bộ đặc tả không gắn số phiên bản “latest” thiếu kiểm chứng.
