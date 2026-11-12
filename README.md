# LearnFlow

LearnFlow là nền tảng học trực tuyến gồm React/Vite (web), NestJS (API), PostgreSQL, Redis, MinIO private storage, ClamAV và worker xử lý học liệu.

## 1. Yêu cầu trước khi chạy

- Node.js **24 LTS** (`>=24.15.0 <25`)
- pnpm **11**
- Docker Desktop đang chạy, chế độ Linux containers
- Windows PowerShell (các lệnh bên dưới dùng PowerShell)

Kiểm tra nhanh:

```powershell
node --version
corepack pnpm --version
docker info
```

Nếu PowerShell báo `pnpm is not recognized`, bật Corepack rồi mở lại PowerShell:

```powershell
corepack enable
corepack prepare pnpm@11.25.0 --activate
```

`docker info` phải hiển thị phần **Server**. Nếu không có, hãy mở Docker Desktop và chờ Engine hoạt động trước khi tiếp tục.

## 2. Cài đặt lần đầu

Từ thư mục gốc dự án:

```powershell
Copy-Item .env.example .env
pnpm install --frozen-lockfile
```

Mở `.env` và đặt mật khẩu seed local (không dùng mật khẩu thật). Ví dụ:

```dotenv
SEED_ADMIN_PASSWORD=LearnFlowLocal2026!
SEED_DEMO_PASSWORD=LearnFlowLocal2026!
```

Không commit file `.env` và không dùng các mật khẩu này cho môi trường public.

## 3. Khởi động hạ tầng và dữ liệu local

Chạy lần lượt:

```powershell
docker compose --env-file .env -f infra/compose.yaml up -d --wait
pnpm db:migrate
pnpm storage:init
pnpm db:seed
```

Ý nghĩa:

- `docker compose ... up -d --wait`: chạy PostgreSQL, Redis, MinIO và ClamAV.
- `pnpm db:migrate`: áp dụng migration có sẵn bằng `prisma migrate deploy`; không reset database.
- `pnpm storage:init`: tạo bucket private `learnflow-private` và cấu hình storage local.
- `pnpm db:seed`: tạo/cập nhật 5 tài khoản mẫu. Lệnh này yêu cầu hai biến password seed ở trên.

> Không dùng `prisma migrate dev` để chạy dự án hằng ngày. Lệnh này tạo shadow database và có thể gặp lịch sử migration local cũ. Chỉ dùng `pnpm --filter @learnflow/db db:migrate:dev` khi chủ động tạo migration mới.

## 4. Chạy ứng dụng

```powershell
pnpm dev
```

Giữ cửa sổ này mở. Lệnh khởi động đồng thời Web, API và Worker.

Mở URL Web được Vite in ra trong terminal, thông thường là:

```text
http://localhost:5173
```

Nếu cổng 5173 đang được dùng, Vite tự chuyển sang cổng khác, ví dụ `http://localhost:5174`.

Các endpoint kiểm tra API:

```text
http://localhost:3000/api/v1/health/live
http://localhost:3000/api/v1/health/ready
```

Readiness phải trả HTTP 200 và hiển thị `postgres`, `redis`, `storage` là `up`.

## 5. Tài khoản demo

Mật khẩu là giá trị bạn đã đặt trong `.env`.

| Vai trò | Email | Mật khẩu |
| --- | --- | --- |
| Admin | `admin@example.test` | `SEED_ADMIN_PASSWORD` |
| Instructor | `instructor1@example.test` | `SEED_DEMO_PASSWORD` |
| Instructor | `instructor2@example.test` | `SEED_DEMO_PASSWORD` |
| Student | `student1@example.test` | `SEED_DEMO_PASSWORD` |
| Student | `student2@example.test` | `SEED_DEMO_PASSWORD` |

## 6. Kiểm tra chất lượng

Sau khi hạ tầng Docker đã chạy, dùng:

```powershell
pnpm test
pnpm test:integration
pnpm lint
pnpm typecheck
pnpm build
```

Smoke runtime đã xác minh được luồng Instructor upload PDF → ClamAV scan → asset READY → publish → Student enrollment → private playback → cập nhật progress. Integration test cần quyền truy cập PostgreSQL local.

## 7. Cổng và dịch vụ local

| Dịch vụ | Địa chỉ |
| --- | --- |
| Web | `http://localhost:5173` (hoặc cổng Vite thông báo) |
| API | `http://localhost:3000` |
| PostgreSQL | `localhost:15432` |
| Redis | `localhost:16379` |
| MinIO S3 API | `http://localhost:19000` |
| MinIO Console | `http://localhost:19001` |
| ClamAV | `localhost:3310` |

## 8. Dừng hoặc chạy lại

Dừng ứng dụng Node bằng `Ctrl+C` tại terminal đang chạy `pnpm dev`.

```powershell
docker compose -f infra/compose.yaml down
```

Lệnh trên dừng containers nhưng giữ dữ liệu local trong Docker volumes. Không thêm `-v` trừ khi bạn chủ động muốn xóa toàn bộ dữ liệu local.

Để chạy lại sau đó:

```powershell
docker compose --env-file .env -f infra/compose.yaml up -d --wait
pnpm db:migrate
pnpm storage:init
pnpm dev
```

Chỉ chạy `pnpm db:seed` khi cần tạo/cập nhật lại tài khoản demo.

## 9. Xử lý lỗi thường gặp

### `pnpm` không được nhận diện

Chạy lại phần cài đặt Corepack trong mục 1, sau đó mở PowerShell mới.

### `ECONNREFUSED`, migration lỗi hoặc readiness 500

Kiểm tra Docker Desktop đã chạy và xác minh:

```powershell
docker info
docker compose -f infra/compose.yaml ps
```

Sau khi các dịch vụ healthy, chạy lại `pnpm db:migrate`, `pnpm storage:init` và khởi động lại `pnpm dev`.

### Không đăng nhập được tài khoản demo

Kiểm tra `.env` có cả `SEED_ADMIN_PASSWORD` và `SEED_DEMO_PASSWORD`, sau đó chạy:

```powershell
pnpm db:seed
```

## Tài liệu liên quan

- [Trạng thái dự án](docs/PROJECT_STATUS.md)
- [Công việc tiếp theo](docs/CONG_VIEC_TIEP_THEO.md)
- [Kế hoạch triển khai](docs/IMPLEMENTATION_PLAN.md)
