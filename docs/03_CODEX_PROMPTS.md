# LearnFlow — Chuỗi prompt triển khai bằng Codex

> **Ưu tiên hiện tại (21/10/2026): DESIGN_PLANNING.** Đọc `docs/AGENTS.md` và `docs/design/README.md`. Các prompt code I0–I9 bên dưới là backlog lịch sử, chỉ dùng khi người dùng giao implementation/runtime rõ ràng. Hoàn thành hồ sơ thiết kế không đồng nghĩa implementation đã hoàn thành.

## Cách sử dụng

1. Giải nén bộ kit. Mở thư mục `LearnFlow_Codex_Kit` trong VS Code/Codex, hoặc chép `AGENTS.md` và `docs/` vào root repo mới.
2. Đọc SDLC để biết các mặc định. Nếu muốn đổi sang Java/Spring Boot hoặc stack khác, sửa tài liệu trước khi bootstrap; không đổi giữa chừng mà thiếu kế hoạch migration.
3. Dán Prompt 0. Sau khi Codex hoàn tất, kiểm tra output/test rồi lần lượt dán Prompt 1–8. Prompt 9 cho AI là tùy chọn.
4. Mỗi prompt là một milestone, có thể cần nhiều lượt code. Chưa đạt gate thì dùng prompt sửa lỗi ở cuối, không nhảy phase.
5. Các lệnh pnpm/Docker trong README do Codex tạo phải được thực thi và xác minh trên máy bạn. Bộ kit hiện chỉ có đặc tả, chưa có ứng dụng hay script chạy.

Không cần dán toàn bộ SDLC vào mỗi lượt nếu Codex có quyền đọc repo. Giữ AGENTS.md ở root để quy tắc dự án luôn dễ tìm.

## Prompt 0 — Đọc yêu cầu và tạo nền móng

```text
Hãy thực hiện milestone I0 của LearnFlow. Đọc AGENTS.md, docs/01_SDLC.md,
docs/02_TEST_AND_DEMO.md và toàn bộ cấu trúc repo hiện có trước khi sửa.

1. Đối chiếu yêu cầu, phát hiện mâu thuẫn, ghi các giả định; không tự bỏ use case.
2. Tạo docs/IMPLEMENTATION_PLAN.md chia các milestone I0–I8, ánh xạ FR/ENG/test ID.
3. Chọn bộ version tương thích theo tài liệu chính thức; ghi ADR và runtime requirements.
4. Bootstrap pnpm TypeScript workspace: React/Vite web, NestJS API, worker,
   contracts, Prisma DB. Tạo root scripts đúng AGENTS, Docker Compose PostgreSQL,
   Redis, private S3-compatible local storage. Chưa cần viết toàn bộ feature.
5. Tạo env example, ignore secrets, health/readiness, error format/requestId,
   CI lint/typecheck/build/test, seed development an toàn và README setup.
6. Tạo docs/PROJECT_STATUS.md với trạng thái thực tế.

Thực hiện code, không chỉ viết kế hoạch. Chạy install, lint, typecheck, build,
smoke services nếu môi trường cho phép. Nếu không chạy được Docker/network,
ghi BLOCKED cùng lệnh để tôi chạy; không fake kết quả. Chưa triển khai cloud.
```

Gate: workspace build được; env không chứa key thật; PostgreSQL/Redis/storage khởi động; health hoạt động; không tuyên bố LMS hoàn chỉnh.

## Prompt 1 — Auth, quyền và dữ liệu nền

```text
Thực hiện I1, đọc lại AGENTS và PROJECT_STATUS. Giữ nguyên stack đã chốt.
Tạo schema/migration cho users, sessions, courses, modules, lessons/versions,
enrollments và audit. Implement register Student, login/logout/me với session
cookie, CSRF, password hashing, rate limit và server authorization policies.
Admin cấp Instructor/khóa user; user bị khóa phải mất quyền ở request tiếp theo.

Tạo UI login/register và layout ba role, không hard-code role switch.
Seed Admin/I1/I2/S1/S2 cho development; password lấy qua cấu hình seed,
không tạo credential mặc định production. Chỉ hiển thị dữ liệu từ API.
Viết tests FR-09/T22–T24 gồm ownership helpers, logout và session expiry.
Chạy migration, seed, relevant tests và build. Cập nhật README/status.
```

Gate: đăng nhập thật, reload giữ session, trái quyền bị chặn ở API, đăng ký không tự thành Admin.

## Prompt 2 — Course management và Enrollment

```text
Thực hiện I2 cho FR-01/02. Implement course draft/publish/archive/suspend,
module/lesson editor, ownership, validation publish, catalog/search/pagination,
course detail, enrollment idempotent và My learning. Student không xem draft.
Khóa cấu trúc required lessons sau enrollment đầu tiên theo SDLC.
Admin moderation và audit đúng ma trận quyền, không tự mở quyền sửa điểm.

Tạo UI responsive tiếng Việt navy/teal, có loading/empty/error/forbidden.
Dùng DB thật, không giữ enrollment chỉ trong localStorage.
Viết T01–T03 và E2E tạo khóa/đăng ký; request enroll đồng thời chỉ một DB row.
Media chưa implement thì thể hiện pending rõ, không publish asset giả ready.
Có thể dùng fixture asset hợp lệ chỉ trong test để test publish flow.
Cập nhật status và chạy các gate liên quan.
```

Gate: owner quản lý khóa, catalog đúng trạng thái, enrollment bền vững và không trùng.

## Prompt 3 — Media và Progress

```text
Thực hiện I3 cho FR-03/04 và ENG-01/03. Implement private S3 storage adapter,
direct presigned upload, complete validation, quarantine/process worker,
metadata/READY/FAILED và playback URL sau ACL. MP4 Range + PDF là MVP;
không cần HLS ngay. Giới hạn dung lượng/MIME theo SDLC; không proxy file lớn
qua API. Tạo adapter seam và tài liệu cho CDN cloud; không gọi local storage là CDN.

Implement lesson player, resume, watched-interval union, event_id dedup,
sequence/version cho resume, completion monotonic và PDF Đã đọc.
Giới hạn heartbeat theo elapsed server time; hai tab không nhân đôi thời gian.
Tính tiến độ từ required lessons đã khóa, quiz/assignment hiển thị riêng.

Tạo demo media có quyền sử dụng, hoàn thiện publish flow từ I2.
Viết T04–T09 và demo D2 local/D3; test reload, restart, duplicate/out-of-order,
seek skip và cross-course access. Cập nhật bằng chứng và limitations.
```

Gate: học video/PDF thật, upload/processing thật, progress lưu DB, private access được kiểm tra.

## Prompt 4 — Quiz chịu tải đồng thời

```text
Thực hiện I4 cho FR-05 và ENG-02. Implement editor câu hỏi single-choice,
publish snapshot, start attempt transaction, deadline server, answer autosave
với version, submit idempotent, expired-attempt finalizer và score server-side.
Mỗi user/quiz chỉ một active attempt; giới hạn attempts theo SDLC. Không gửi
answer key xuống Student trước thời điểm được phép. DTO instructor/student tách biệt.

UI có countdown theo deadline server, autosave status, reload/resume,
confirm submit và cảnh báo dữ liệu chưa save. Không chấm phía browser.
Race giữa answer save/submit/expire phải có ordering transaction rõ ràng.

Viết T10–T15 bằng integration DB thật, đặc biệt 20 submit cùng attempt với
key giống và khác. Kiểm tra một final result/outbox event, không chỉ HTTP code.
Chuẩn bị load script D1 có unique users/attempts; chạy smoke tải nhỏ trước,
full load để milestone hardening. Ghi status/tests thực tế.
```

Gate: đúng điểm, đúng hạn, không lộ đáp án, không cấp dư attempt hoặc finalize trùng.

## Prompt 5 — Bài tập, dashboard và notifications

```text
Thực hiện I5 cho FR-06/07/08. Assignment upload qua media pipeline; nộp trước
hạn bằng revision immutable, resubmit trước hạn, grade đúng revision, feedback,
conflict khi giảng viên chấm bản cũ. Chỉ giảng viên sở hữu khóa được chấm.

Dashboard lấy số liệu DB, có asOf/filter/empty state. In-app notifications
cho enrollment, quiz finalized, assignment graded. Outbox commit cùng business
transaction; dispatcher/worker at-least-once, dedup DB, retry/backoff và failed jobs.
Dùng polling được; không thêm WebSocket/email nếu chưa cần.

Cache catalog/dashboard khi có TTL/invalidation/keys rõ; không cache quyền,
attempt hoặc điểm làm nguồn thật. Viết T16–T21/T25 và E2E xuyên ba vai trò.
Test worker dừng rồi restart, replay job; một notification duy nhất.
Chạy toàn bộ regression liên quan và cập nhật docs/status.
```

Gate: đủ tám use case, thông báo không mất/trùng, dashboard không mock.

## Prompt 6 — Nghiệm thu chức năng và sửa thiếu sót

```text
Thực hiện I6 phần functional verification. Đọc toàn bộ RTM trong
02_TEST_AND_DEMO; đối chiếu từng FR-01..09 với code và test thực tế.
Không coi màn hình tồn tại là feature hoàn thành.

Chạy lint/typecheck/build/unit/integration/E2E. Bổ sung coverage cho các rủi ro
ownership, role escalation, expired sessions, media ACL, late/duplicate quiz,
progress ordering và grade revision. Kiểm tra empty/error/loading/mobile/keyboard.
Hoàn thiện OpenAPI và README cài từ môi trường sạch.

Tự sửa lỗi tìm thấy trong scope, chạy lại test liên quan; không thay kỳ vọng
đúng để hợp code sai. Tạo docs/reports/functional-acceptance.md gồm FR → test →
kết quả → bằng chứng. Nếu có blocker, ghi rõ chưa hoàn tất; không che failed checks.
```

Gate: FR bắt buộc có bằng chứng; setup sạch tái lập được; không có bug nghiêm trọng chưa nêu.

## Prompt 7 — Tải, media và chiến lược scale

```text
Thực hiện I6 phần engineering verification. Chạy D1 race cùng attempt và
load 100 VU theo SDLC; stress 300 VU là exploratory nếu đủ tài nguyên.
Đo p95/error, kiểm tra DB lost commits/duplicates; ghi máy, replica, dataset,
commit, command và raw output. Không bịa số khi không chạy được.

Chạy D2 local và D3. Chỉ rõ đường bytes media, Range/expiry/ACL; không gọi
local test là CDN test. Kiểm tra query/index/pool, outbox lag và worker retry.
Tối ưu dựa trên measurement rồi chỉ chạy lại phép đo giải quyết rủi ro còn lại.

Viết D4 autoscaling strategy: API/worker thresholds, min-max/cooldown,
DB connection budget, pre-scale trước thi, graceful shutdown; session không
ở RAM. Có thể chứng minh hai API replicas nếu môi trường cho phép.
Tạo docs/reports/engineering-acceptance.md tách PASS/FAIL/NOT RUN.
```

Gate: D1/D2 local/D3 có kết quả thật; D4 có strategy; CDN cloud ghi riêng.

## Prompt 8 — Chuẩn bị triển khai và bàn giao

```text
Thực hiện I7 ở mức chuẩn bị deploy reviewable, chưa tạo tài nguyên trả phí
hoặc publish khi tôi chưa chỉ định môi trường. Tạo Docker production images,
health/readiness, environment checklist, migration/backup/restore/rollback
runbook, logs/metrics, private S3+CDN signed access configuration examples.
CloudFront dùng quyền riêng đúng provider, không tái sử dụng S3 presign sai cơ chế.

Ghi rõ secrets cần tôi cấu hình, không yêu cầu gửi secret qua chat. Tạo
hướng dẫn CDN evidence và autoscaling verification; thiếu cloud thì NOT RUN.
Kiểm tra startup từ README, migration sạch và smoke toàn luồng với seed.
Bàn giao docs/reports/final-handover.md: phần hoàn tất, lệnh chạy, test đã chạy,
hạn chế, chi phí cần xác nhận và phần cloud chưa verify. Không tuyên bố production
ready khi chưa có bằng chứng. Cập nhật PROJECT_STATUS làm điểm tiếp tục.
```

Gate: bộ mã nguồn local có thể chạy + báo cáo nghiệm thu + runbook; production là trạng thái riêng.

## Prompt 9 — AI tutor tùy chọn sau MVP

```text
Thực hiện I8 chỉ khi các use case LMS bắt buộc đã đạt gate.
Thêm feature flag AI_TUTOR_ENABLED=false mặc định, provider adapter và budget
limits. Index PDF/transcript được giảng viên cho phép với course/document/version/page.
Enforce ACL trước retrieval và kiểm tra lại nguồn còn active; không index answer
keys/bài nộp. RAG trả lời tiếng Việt có citation mở được qua API phân quyền.
Thiếu nguồn thì abstain; provider lỗi thì unavailable; không giả response AI.

Chống prompt injection từ tài liệu bằng tách instruction/data; kiểm tra cross-course
ở tầng retrieval thay vì chỉ prompt. Triển khai eval 40 câu theo SDLC §14 và D5,
ghi n/N citation correctness/groundedness/abstention/ACL. Nếu không có key, chạy
contract tests với stub có nhãn và ghi live evaluation NOT RUN.
Chạy regression LMS để xác minh AI lỗi không làm hỏng học/thi/nộp bài.
```

## Prompt khắc phục khi gate chưa đạt

```text
Đọc AGENTS.md và docs/PROJECT_STATUS.md. Đây là lỗi/kết quả test thực tế:
[DÁN LOG ĐÃ LOẠI SECRET]

Tìm nguyên nhân gốc từ code/config, kiểm tra các luồng chịu ảnh hưởng.
Sửa trong scope milestone hiện tại, giữ tiêu chí nghiệp vụ, thêm regression
có ý nghĩa cho lỗi. Chạy lại phép kiểm tra liên quan và build nếu cần.
Không viết lại toàn repo, không đổi stack, không bỏ test để “pass”.
Cập nhật status bằng lệnh/kết quả thật; nếu chưa tái hiện được, nói rõ dữ kiện thiếu.
```

## Prompt tiếp tục ở phiên Codex mới

```text
Tiếp tục LearnFlow từ repo hiện tại. Đọc AGENTS.md, README, docs/PROJECT_STATUS.md,
IMPLEMENTATION_PLAN và báo cáo nghiệm thu mới nhất; kiểm tra git status.
Xác định milestone đang dở bằng code và evidence, không dựa lời tuyên bố cũ.
Hoàn tất milestone đó với gate tương ứng, giữ mọi thay đổi người dùng.
Không dựng lại từ đầu. Cuối lượt ghi cập nhật để phiên tiếp theo tiếp tục được.
```
