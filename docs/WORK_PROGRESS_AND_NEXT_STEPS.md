# LearnFlow — Tiến trình làm việc và các bước triển khai tiếp theo

Ngày cập nhật gần nhất: **22/10/2026**, múi giờ Asia/Saigon.
Thư mục dự án: `D:\Elearn\LearnFlow_Codex_Kit`.

## 1. Kết luận hiện tại

Dự án đã hoàn thiện phần source/config của nền móng I0 và build thành công ngày 22/10/2026. I0 chỉ còn smoke runtime và áp dụng migration thật; các bước này đang bị chặn vì Docker Desktop daemon chưa chạy. Các chức năng LMS nghiệp vụ chưa được triển khai.

Báo cáo này tổng hợp lịch sử làm việc và bằng chứng kiểm tra mới nhất. Kết quả ngày 22/10 được chạy trực tiếp trên workspace hiện tại; các mục runtime bị chặn được ghi `BLOCKED`, không ghi nhận là PASS.

## 2. Tiến trình đã thực hiện

| Giai đoạn       | Công việc                                                                                           | Kết quả                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Đọc yêu cầu     | Đọc README, AGENTS, SDLC, kế hoạch test/demo, chuỗi prompt và trạng thái ban đầu                    | Xác định bộ kit ban đầu chỉ có tài liệu, chưa có ứng dụng                       |
| Chốt phạm vi    | Chọn I0 làm bước đầu; lập kế hoạch I0–I8 và ánh xạ FR/ENG/test                                      | Có `docs/IMPLEMENTATION_PLAN.md`                                                |
| Chọn nền tảng   | Kiểm tra runtime, tham chiếu tài liệu chính thức và pin dependency                                  | Có ADR và một lockfile pnpm                                                     |
| Bootstrap       | Tạo web, API, worker, shared contracts và DB package                                                | Có workspace TypeScript                                                         |
| Giao diện       | Tạo landing page tiếng Việt với màu navy/teal và trạng thái kết nối API                             | Có UI khởi đầu; chưa có màn hình nghiệp vụ                                      |
| API             | Tạo prefix `/api/v1`, request ID, error envelope, liveness và readiness                             | Có mã nguồn và log startup; HTTP smoke chưa có kết quả xác nhận                 |
| Dữ liệu/hạ tầng | Tạo schema User tối thiểu, seed guard, Compose PostgreSQL/Redis/MinIO và initializer bucket private | Prisma generate và Compose config đã pass; hạ tầng chạy thật còn thiếu evidence |
| Kiểm chứng      | Sửa lỗi dependency, type, build và glob test chạy trùng qua symlink                                 | Các gate code cuối phiên đã pass                                                |
| Bàn giao        | Viết README, CI, ADR và cập nhật trạng thái                                                         | I0 được ghi PARTIAL PASS                                                        |

## 3. Các thành phần đã có

| Đường dẫn                               | Nội dung                                               | Mức hoàn thiện                                   |
| --------------------------------------- | ------------------------------------------------------ | ------------------------------------------------ |
| `apps/web/`                             | React/Vite, landing page responsive tiếng Việt         | Nền móng UI                                      |
| `apps/api/`                             | NestJS, health routes, request ID, định dạng lỗi       | Nền móng API                                     |
| `apps/worker/`                          | Entry point, log và signal handlers                    | Skeleton; chưa có BullMQ/outbox handlers         |
| `packages/contracts/`                   | Service status schema và kiểu lỗi API                  | Contract nền, 1 unit test                        |
| `packages/db/`                          | Prisma client factory, schema User, seed guard         | Chưa có migration đã áp dụng hoặc tài khoản demo |
| `infra/compose.yaml`                    | PostgreSQL, Redis, MinIO và private bucket initializer | Cấu hình đã kiểm tra cú pháp                     |
| `.github/workflows/ci.yml`              | Cấu hình lint/typecheck/test/build                     | Chưa có evidence chạy trên GitHub Actions        |
| `README.md`                             | Cài đặt và lệnh chạy Windows/Linux                     | Cần cập nhật sau khi smoke runtime hoàn tất      |
| `docs/adr/0001-platform-and-runtime.md` | Quyết định nền tảng và runtime                         | Đã ghi                                           |

Stack đang pin: Node 24.15+ thuộc nhánh 24, pnpm 11.25.0, TypeScript 6.0.3, React 19.3.1, Vite 8.3.4, NestJS 12.2.0, Prisma 7.10.1. Không cần nâng phiên bản để tiếp tục công việc hiện tại.

## 4. Kết quả kiểm tra đã ghi nhận ngày 19/10/2026

| Lệnh/kiểm tra                                       | Kết quả                      | Giới hạn bằng chứng                                               |
| --------------------------------------------------- | ---------------------------- | ----------------------------------------------------------------- |
| `pnpm install`                                      | PASS                         | Đã tạo lockfile và cài dependency                                 |
| `pnpm peers check`                                  | PASS                         | Không còn cảnh báo peer dependency                                |
| `pnpm db:generate`                                  | PASS                         | Sinh Prisma Client 7.10.1; chưa chứng minh kết nối DB             |
| `pnpm format:check`                                 | PASS                         | Lần kiểm tra cuối phiên                                           |
| `pnpm lint`                                         | PASS                         | Lần kiểm tra cuối phiên                                           |
| `pnpm typecheck`                                    | PASS                         | Các workspace package                                             |
| `pnpm test`                                         | PASS                         | 1 file, 1 test contract; chưa bao phủ nghiệp vụ                   |
| `pnpm build`                                        | PASS                         | Web/API/worker/contracts/DB build được                            |
| `pnpm test:integration`                             | NOT RUN về coverage          | Runner được gọi và báo không có test; exit 0 do `passWithNoTests` |
| `pnpm test:e2e`                                     | NOT RUN về coverage          | Runner được gọi và báo không có test; exit 0 do `passWithNoTests` |
| `docker compose -f infra/compose.yaml config`       | PASS                         | Xác nhận cấu hình hợp lệ, chưa xác nhận image/service chạy        |
| `docker compose -f infra/compose.yaml up -d --wait` | BLOCKED                      | Không kết nối được Docker Desktop Linux engine pipe               |
| API startup                                         | PASS ở mức khởi động process | Log Nest ghi nhận ứng dụng khởi động thành công                   |
| HTTP liveness/readiness                             | Chưa xác minh                | Các lần gọi không có response được xác nhận; không ghi PASS       |
| Migration, DB persistence, seed tài khoản           | NOT RUN                      | Chưa có evidence thực thi thành công                              |

Thư mục hiện chưa là Git repository (`git status` báo không có repository), nên chưa có commit hash để gắn bằng chứng. Raw log kiểm tra trước đây nằm trong lịch sử chat; chưa được lưu thành file evidence riêng.

## 5. Các điểm cần xử lý để đóng I0

Những mục sau được phát hiện khi đọc source ngày 21/10/2026; chưa thực hiện sửa trong lượt xuất báo cáo này.

1. **Nạp biến môi trường thống nhất:** API hiện đọc `process.env` nhưng chưa nạp `.env`; Prisma/seed dùng `dotenv/config` theo thư mục làm việc của package. Cần chọn rõ cách nạp `.env` từ root cho API, worker, Prisma CLI và seed, rồi xác minh các lệnh README trên môi trường sạch.
2. **Đồng bộ credential:** `.env.example` và Compose đang có các giá trị mặc định khác nhau cho PostgreSQL/MinIO. Cần đồng bộ qua biến môi trường và bổ sung các biến Compose cần thiết vào env example, không ghi secret thật vào Git.
3. **Siết readiness:** hiện `not_checked` không làm readiness thất bại; PostgreSQL/Redis mới được kiểm tra TCP, storage chấp nhận cả HTTP 4xx. Cần kiểm tra cấu hình bắt buộc, query DB, Redis PING và quyền truy cập bucket; trả 503 khi dependency thiết yếu chưa sẵn sàng.
4. **Worker lifecycle:** timer hiện dùng `.unref()`, nên không giữ process sống khi không còn handle khác. Cần xác minh vòng đời worker và graceful shutdown trước khi bổ sung queue handlers.
5. **Migration và seed:** tạo migration đầu tiên, áp dụng lên DB local và xác nhận schema. Seed hiện chưa tạo user; seed demo có hashing được hoàn thiện trong I1.
6. **Evidence runtime:** kiểm tra bucket private, HTTP health, migration và startup cả workspace; lưu lệnh/output vào báo cáo. Không dùng exit code 0 của suite rỗng làm bằng chứng integration/E2E.

## 6. Thứ tự triển khai tiếp theo

### Bước 1 — Hoàn tất I0: môi trường và smoke thật

- Khởi động Docker Desktop và kiểm tra engine hoạt động.
- Sửa các mục cấu hình/readiness/lifecycle ở phần 5.
- Tạo `.env` local nếu chưa có, đồng bộ credential, giữ file ngoài source control.
- Chạy Compose, kiểm tra trạng thái service và log initializer bucket.
- Sinh Prisma Client, tạo/áp dụng migration đầu tiên.
- Chạy API/web/worker và xác nhận liveness/readiness; dừng dependency để xác nhận readiness trả 503.
- Chạy lại gate code sau các thay đổi và lưu evidence.

Lệnh hạ tầng và kiểm tra tham chiếu, chạy từ root dự án sau khi cấu hình môi trường đã được sửa:

```powershell
Set-Location D:\Elearn\LearnFlow_Codex_Kit
pnpm install --frozen-lockfile
docker compose --env-file .env -f infra/compose.yaml up -d --wait
docker compose --env-file .env -f infra/compose.yaml ps -a
docker compose --env-file .env -f infra/compose.yaml logs minio-init
pnpm db:generate
pnpm db:migrate
pnpm dev
```

Ở terminal khác:

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/health/live
Invoke-RestMethod http://localhost:3000/api/v1/health/ready
```

Điều kiện hoàn tất: dependency chạy thật, migration thành công, bucket private, health phản ánh đúng trạng thái và web/API/worker khởi động được theo README.

### Bước 2 — I1: đăng nhập và phân quyền

- Bổ sung schema/migration users, sessions, courses, modules, lessons/versions, enrollments và audit.
- Register chỉ tạo Student; login/logout/me dùng session server và cookie HttpOnly.
- Password hashing, CSRF, rate limit, quyền theo role và ownership; user bị khóa mất quyền ở request tiếp theo.
- UI đăng nhập/đăng ký, layout theo role thật, seed Admin/I1/I2/S1/S2 qua cấu hình development/test.
- Kiểm thử T22–T24, logout/session expiry và ownership helpers.

Điều kiện hoàn tất: đăng nhập bền qua reload, logout vô hiệu session, API chặn sai quyền và không có tự nâng role.

### Bước 3 — I2: khóa học và đăng ký học

Triển khai draft/publish/archive/suspend, editor chương/bài, catalog tìm kiếm/phân trang, enrollment idempotent và My learning. Khóa cấu trúc bài bắt buộc sau enrollment đầu tiên. Chạy T01–T03, gồm 20 request enrollment đồng thời chỉ tạo một row. Publish phải từ chối học liệu chưa READY; luồng upload/publish đầy đủ được hoàn thiện ở I3.

### Bước 4 — I3: học liệu riêng tư và tiến độ

Triển khai direct upload S3, quarantine/validation/worker, MP4 Range/PDF, playback URL sau kiểm tra quyền. Lưu tiến độ bằng event dedup, hợp khoảng xem, sequence/version và completion monotonic. Chạy T04–T09 và demo local D2/D3; giữ CDN cloud ở trạng thái xác minh riêng.

### Bước 5 — I4: quiz và xử lý đồng thời

Triển khai snapshot bất biến, cấp attempt bằng transaction, autosave version, deadline UTC, submit idempotent và expired finalizer. Chấm phía server và không gửi answer key trong Student DTO. Chạy T10–T15; 20 submit cùng attempt phải tạo một final result và một outbox event.

### Bước 6 — I5: bài tập, dashboard và thông báo

Triển khai revision bài nộp bất biến, deadline, chấm đúng revision và conflict khi chấm bản cũ. Dashboard đọc DB; notification qua transactional outbox và worker dedup/retry. Cache catalog/dashboard có TTL/invalidation rõ ràng. Chạy T16–T21/T25 và E2E xuyên các vai trò.

### Bước 7 — I6: nghiệm thu chức năng và kỹ thuật

Đối chiếu FR-01..09 với test/evidence; chạy unit/integration/E2E, kiểm tra mobile/keyboard/error states. Chạy D1 race và tải 100 VU, D2 media local, D3 progress; viết D4 autoscaling strategy. Lưu môi trường, dataset, lệnh và raw output; chỉ ghi số đo thực tế.

### Bước 8 — I7: chuẩn bị triển khai

Tạo image production, checklist môi trường, migration/backup/restore/rollback runbook, observability và cấu hình private S3/CDN. Xác minh setup sạch. Việc tạo tài nguyên cloud hoặc publish cần môi trường triển khai được chỉ định; trạng thái production được đánh giá bằng evidence riêng.

### Bước 9 — I8: AI tutor tùy chọn

Sau khi MVP đạt gate, bổ sung tutor với feature flag tắt mặc định, retrieval theo quyền khóa/tài liệu và citation có thể kiểm chứng. Chạy T26–T28 cùng bộ eval 40 câu; thiếu provider thì hiển thị unavailable và ghi live evaluation NOT RUN.

## 7. Cách tiếp tục ở phiên sau

```text
Tiếp tục LearnFlow tại D:\Elearn\LearnFlow_Codex_Kit.
Đọc AGENTS.md, README.md, docs/PROJECT_STATUS.md,
docs/WORK_PROGRESS_AND_NEXT_STEPS.md và docs/IMPLEMENTATION_PLAN.md.
Kiểm tra trạng thái source thực tế, hoàn tất các mục I0 còn thiếu,
ưu tiên nạp env thống nhất, readiness đúng dependency, worker lifecycle,
Docker smoke và migration. Chạy kiểm tra, lưu evidence và cập nhật trạng thái.
Sau khi I0 đạt gate, triển khai I1 theo docs/03_CODEX_PROMPTS.md.
```

Tài liệu gốc để đối chiếu: `docs/01_SDLC.md`, `docs/02_TEST_AND_DEMO.md`, `docs/03_CODEX_PROMPTS.md`. Sau mỗi milestone, cập nhật `docs/PROJECT_STATUS.md` với lệnh đã chạy, kết quả thật, evidence và bước kế tiếp.

## 8. Nhật ký thiết kế ngày 21/10/2026

Sau khi `docs/AGENTS.md` v2 được thêm, chế độ làm việc chuyển sang DESIGN_PLANNING. Đã tạo bộ hồ sơ P0–P7 trong `docs/design/`, `docs/planning/`, `docs/reviews/`; review chéo FR → scenario → architecture → data/API → UX → backlog → test. Implementation vẫn I0 PARTIAL_PASS, không có test/runtime evidence mới. Bước tiếp theo là review các giả định mở và chỉ chuyển sang I0 runtime/I1 khi người dùng giao implementation rõ ràng.

## 9. Nhật ký triển khai ngày 22/10/2026

Người dùng đã yêu cầu bắt đầu build dự án. Đã đồng bộ `.env.example` với Compose, nạp root env cho API/worker/Prisma, thay readiness giả bằng PostgreSQL query/Redis PING/S3 HeadBucket, chuyển worker sang BullMQ lifecycle và thêm initial User migration. Đã thêm unit test cho liveness/readiness.

Kết quả mới: `pnpm lint`, `pnpm typecheck`, `pnpm test` (2 files/4 tests), `pnpm build`, `prisma validate`, migration diff và Compose config đều PASS. `docker info` BLOCKED vì Docker Desktop Linux engine pipe không tồn tại; vì vậy migration deploy và HTTP runtime smoke chưa được thực hiện.

Các bước tiếp theo theo thứ tự:

1. Khởi động Docker Desktop và chạy Compose.
2. Áp dụng migration, xác minh bucket private và readiness thật.
3. Đóng I0 thành PASS, sau đó triển khai I1 auth/data theo design contract.

## 10. I0 runtime PASS và khởi động I1 — 22/10/2026

Docker Desktop đã được khởi động và engine 29.8.1 hoạt động. Vì upstream MinIO đã ngừng phân phối image công khai, Compose local chuyển sang image Coollabs build từ source MinIO chính thức và pin digest; bucket được khởi tạo bằng AWS SDK thay cho image `mc`. Các cổng host đổi sang `15432`, `16379`, `19000/19001` để không đụng PostgreSQL đang có trên máy.

I0 đã PASS: ba container healthy, initial migration áp dụng thành công, bucket private, readiness 200 khi dependency khỏe và 503 khi Redis dừng, sau đó phục hồi 200; BullMQ worker reconnect thành công.

I1 đã bắt đầu. Migration `i1_auth_and_learning_core` bổ sung session, course/module/lesson/version, enrollment và audit. Backend có register/login/me/logout, scrypt password, HttpOnly session, CSRF, rate-limit và admin role/status mutation có audit. Smoke xác nhận đăng ký kèm `role: ADMIN` bị 422, đăng ký hợp lệ luôn là Student, session giữ qua `/me`, logout thiếu CSRF bị 403, logout hợp lệ 204 và session cũ trả 401.

Gate code sau thay đổi: lint/typecheck/build PASS; unit test 4 files/6 tests PASS. I1 còn `IN PROGRESS` cho đến khi có seed đủ role, integration T22–T24, auth UI/layout ba role và ownership helpers.

## 11. Hoàn tất I1 — 22/10/2026

I1 đã chuyển sang PASS. Seed idempotent tạo Admin, I1/I2 và S1/S2 từ password cấu hình, có guard production. `PolicyService` kiểm tra Admin, course owner và enrollment owner; Admin không mặc nhiên vượt ownership dữ liệu học tập.

Integration T22–T24 chạy trên PostgreSQL thật và PASS: public register không nâng role; Admin đổi role/status có audit; session cũ bị chặn ngay sau lock; CSRF rotation làm token cũ vô hiệu; logout revoke session; session quá hạn bị từ chối. Unit suite đạt 5 files/9 tests, integration đạt 1 file/3 tests; lint, typecheck và build đều PASS.

UI đăng nhập/đăng ký đã được kiểm tra trực quan trên local preview. Session Student giữ qua reload; dashboard Student, Instructor và Admin hiển thị đúng vai trò. Bước tiếp theo là I2 course lifecycle/editor/catalog/enrollment cùng T01–T03.
