# 05. Hướng dẫn Triển khai (Deployment) & Vận hành Hệ thống

Tài liệu này hướng dẫn cấu hình môi trường, triển khai dịch vụ nền tảng và vận hành hệ thống **LearnFlow** ở cả môi trường phát triển cục bộ (Local Development) và môi trường sản phẩm (Docker Production).

---

## 1. Thành phần Hạ tầng (`infra/compose.yaml`)

| Dịch vụ | Image | Cổng mặc định (Host) | Vai trò |
| :--- | :--- | :---: | :--- |
| **PostgreSQL** | `postgres:17.6-alpine` | `15432` | Cơ sở dữ liệu quan hệ chính (Prisma ORM). |
| **Redis** | `redis:8.2.2-alpine` | `16379` | Rate-Limiter phân tán, SSE Pub/Sub, hàng đợi BullMQ. |
| **MinIO S3** | `coollabsio/minio` | `19000` (API) / `19001` (Console) | Lưu trữ đối tượng riêng tư (`learnflow-private`) cho PDF, MP4, HLS. |
| **ClamAV** | `clamav/clamav:stable` | `3310` | Quét mã độc tự động cho tệp học liệu tải lên từ vùng cách ly. |

---

## 2. Biến Môi trường (`.env`)

Sao chép `.env.example` thành `.env` tại thư mục gốc và cấu hình các giá trị quan trọng:

- `DATABASE_URL`: Chuỗi kết nối PostgreSQL (`postgresql://learnflow:local-dev-only@localhost:15432/learnflow?schema=public`).
- `REDIS_URL`: Chuỗi kết nối Redis (`redis://localhost:16379`).
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_FORCE_PATH_STYLE=true`: Thông số kết nối MinIO / S3 tương thích.
- `WEB_ORIGIN`: Nguồn gốc frontend được phép CORS (`http://localhost:5173` ở dev).
- `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`: Thông tin khởi tạo tài khoản mẫu (chỉ dùng cho môi trường phát triển/kiểm thử; kịch bản seed tự chặn khi `NODE_ENV=production`).

---

## 3. Quy trình Triển khai & Kiểm tra Sức khỏe (Health Checks)

### Môi trường Phát triển (Local)
```bash
docker compose -f infra/compose.yaml up -d
pnpm install
pnpm storage:init
pnpm db:migrate
pnpm db:seed
pnpm dev
```

### Đóng gói Production
```bash
pnpm build
```
Hoặc chạy bằng các tệp Dockerfile trong thư mục `infra/`:
- `infra/Dockerfile.api`: Chạy NestJS API production (`node dist/main.js`).
- `infra/Dockerfile.web`: Build Vite tĩnh và phục vụ qua Nginx (`infra/nginx.conf`).
- `infra/Dockerfile.worker`: Tích hợp sẵn `ffmpeg` cho tiến trình băm video HLS ABR & quét ClamAV.

### Endpoint Kiểm tra Vận hành
- **Liveness Probe**: `GET http://localhost:3000/api/v1/health/live` -> `{"status":"ok","service":"api",...}`
- **Readiness Probe**: `GET http://localhost:3000/api/v1/health/ready` -> Kiểm tra đồng thời kết nối PostgreSQL, Redis và MinIO bucket `learnflow-private`.

---

## 4. Lưu ý Vận hành & Xử lý Sự cố
- **Tài nguyên RAM với ClamAV**: Container `clamav/clamav:stable` tiêu thụ ~1 GB RAM khi nạp cơ sở dữ liệu chữ ký virus. Trên máy phát triển có RAM hạn chế, có thể chạy trước `postgres redis minio` để migrate/seed rồi khởi động `clamav` sau.
- **Khởi tạo lại Bucket S3 & PDF mẫu**: Chạy lại `pnpm storage:init && pnpm db:seed` (kịch bản hoàn toàn idempotent — chỉ tải bù những bài PDF chưa có tệp `READY` trên MinIO).
- **Bảo mật Production**: Không bao giờ commit `.env` lên Git; bắt buộc đổi `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`, `S3_SECRET_KEY` và chạy sau reverse proxy HTTPS có `Secure` cookie.
