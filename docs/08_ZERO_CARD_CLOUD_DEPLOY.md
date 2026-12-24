# 08. Hướng dẫn Deploy LearnFlow lên Multi-Cloud Free (0đ — KHÔNG CẦN THẺ THANH TOÁN)

Tài liệu này hướng dẫn từng bước triển khai **LearnFlow** lên môi trường **Cloud thật 100% miễn phí (\$0)** mà **không cần thẻ tín dụng/Visa** (chỉ cần tài khoản **GitHub**), đáp ứng trọn vẹn mọi tiêu chí của đồ án **Project 8 — Online Education Platform**.

---

## 1. Kiến trúc Multi-Cloud Managed Services

```mermaid
flowchart LR
  User["Trình duyệt (Sinh viên / Giảng viên)"] --> Vercel["Vercel (Free)<br/>Global Edge CDN + Static Web + Proxy /api/*"]
  Vercel --> Render["Render Web Service (Free)<br/>Stateless Docker Container (NestJS API)"]
  Render --> Redis["Redis Cloud (Free 30 MB)<br/>Cache X-Cache + Rate Limit + SSE Pub/Sub"]
  Render --> SupaDB["Supabase PostgreSQL 17 (Free 500 MB)<br/>Prisma ORM + pgvector (1.397 RAG chunks)"]
  Render --> SupaS3["Supabase Storage S3 + CDN (Free 1 GB)<br/>Private Bucket (34 PDF + Upload)"]
  Render --> Gemini["Google AI Studio (Free Tier)<br/>gemini-3.5-flash-lite + embedding"]
  SupaS3 --> User
```

| Tầng | Dịch vụ (0đ, 0 thẻ) | Link đăng ký bằng GitHub |
| :--- | :--- | :--- |
| **DB + Object Storage/CDN** | **Supabase** (500 MB Postgres `pgvector` + 1 GB S3 Storage) | https://supabase.com |
| **Managed Redis Cache** | **Redis Cloud** (30 MB Free, không giới hạn lệnh) | https://cloud.redis.io |
| **Backend Container PaaS** | **Render** (Web Service Docker Free, vùng Singapore) | https://dashboard.render.com |
| **Frontend Edge CDN** | **Vercel** (Hobby Free, auto CI/CD GitHub) | https://vercel.com |
| **AI Tutor & Embeddings** | **Google AI Studio** (Gemini Free Tier) | https://aistudio.google.com |

---

## 2. Bước 1 — Tạo Supabase (Database `pgvector` + S3 Storage — 3 phút)

1. Vào https://supabase.com → **Start your project** → đăng nhập bằng **GitHub**.
2. Bấm **New Project**:
   - **Name:** `learnflow`
   - **Database Password:** tự đặt mật khẩu mạnh *(chỉ dùng chữ cái + số, tránh `@`, `#`, `%` để khỏi phải mã hóa URL)* và **lưu lại**.
   - **Region:** chọn **`Southeast Asia (Singapore)`**.
   - Bấm **Create new project** (chờ ~1–2 phút).
3. **Lấy chuỗi kết nối Database (`DATABASE_URL`):**
   - Bấm nút **Connect** trên thanh trên cùng → chọn tab **Connection String** → mục **Method** chọn **`Session pooler`** *(cổng `5432` — **BẮT BUỘC** chọn Session pooler thay vì Direct connection vì Render & mạng IPv4 cần pooler IPv4!)*.
   - Copy chuỗi có dạng:
     `postgresql://postgres.<ref>:<PASSWORD>@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres`
   - Thêm `?sslmode=require` vào cuối chuỗi.
4. **Tạo Bucket S3 Private & lấy S3 Keys:**
   - Menu trái chọn **Storage** → bấm **New bucket** → đặt tên **`learnflow-private`**, giữ **Public bucket = OFF** (private) → bấm **Save**.
   - Menu trái chọn **Project Settings (bánh răng)** → **Storage**:
     - Copy **Endpoint** (`S3_ENDPOINT`), dạng `https://<ref>.storage.supabase.co/storage/v1/s3`.
     - Copy **Region** (`S3_REGION`), dạng `ap-southeast-1`.
     - Kéo xuống mục **S3 Access Keys** → bấm **New access key** → đặt tên `learnflow-api` → copy ngay **`Access key ID` (`S3_ACCESS_KEY`)** và **`Secret access key` (`S3_SECRET_KEY`)**.

---

## 3. Bước 2 — Tạo Redis Cloud (Free 30 MB — 2 phút)

1. Vào https://cloud.redis.io → đăng nhập bằng **GitHub / Google**.
2. Bấm **New database** (chọn gói **Free 30 MB**, chọn Cloud: `AWS`, Region: `ap-southeast-1 / Singapore`) → **Create database**.
3. Mở database vừa tạo:
   - Copy **Public endpoint** (dạng `redis-12345.c1.ap-southeast-1-1.ec2.redns.redis-cloud.com:12345`).
   - Kéo xuống mục **Security** → copy **Default user password**.
   - Ghép thành `REDIS_URL`:
     `redis://default:<PASSWORD>@<PUBLIC_ENDPOINT>`

---

## 4. Bước 3 — Nạp DB Migration + Dữ liệu Demo + 34 PDF + RAG lên Cloud (từ máy local — 3 phút)

Chạy bước này **1 lần duy nhất từ máy tính của bạn** (tận dụng RAM/CPU máy local để migrate, upload 33 PDF lên Supabase Storage S3 và tạo 1.397 vector chunks RAG vào Supabase PostgreSQL!):

1. Tạm tạo 1 file `.env.cloud` (không commit lên Git vì `.gitignore` đã chặn `.env.*`) từ `.env.cloud.example`, điền đủ `DATABASE_URL`, `REDIS_URL`, `S3_*`, `GEMINI_API_KEY` vừa lấy ở Bước 1–2.
2. Mở PowerShell tại `D:\Elearn\LearnFlow_Codex_Kit`, nạp biến từ `.env.cloud` rồi chạy 3 lệnh:
   ```powershell
   Get-Content .env.cloud | ForEach-Object { if ($_ -match '^\s*([^#=]+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1].Trim(), $matches[2].Trim(), 'Process') } }
   pnpm storage:init
   pnpm db:migrate
   pnpm db:seed
   pnpm ai:reindex
   ```
3. Sau khi thấy `Hoàn tất lập chỉ mục RAG: 1397 chunks.` là toàn bộ dữ liệu học vụ, 34 PDF và RAG `pgvector` đã nằm gọn trên Cloud!

---

## 5. Bước 4 — Deploy Backend API lên Render (Free — 4 phút)

Repo đã có sẵn file [render.yaml](file:///D:/Elearn/LearnFlow_Codex_Kit/render.yaml):

1. Vào https://dashboard.render.com → đăng nhập bằng **GitHub**.
2. Bấm **New +** → chọn **Blueprint** → chọn repo **`pr0f1Ne/E-Learn`** → bấm **Connect**.
3. Render sẽ tự đọc `render.yaml` và hỏi nhập các biến môi trường (`DATABASE_URL`, `REDIS_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `GEMINI_API_KEY`, tạm điền `WEB_ORIGIN=https://placeholder.vercel.app`).
4. Bấm **Apply** → chờ Render build `Dockerfile.api` (~4–6 phút).
5. Khi trạng thái chuyển sang **Live**, copy URL Backend (VD: `https://learnflow-api.onrender.com`) và kiểm tra:
   - Mở `https://learnflow-api.onrender.com/api/v1/health/ready`
   - Kỳ vọng: `{"status":"ok","dependencies":{"postgres":"up","redis":"up","storage":"up"}}` ✅

> **Lưu ý:** Nếu tên `learnflow-api` đã có người dùng trên Render và Render sinh URL dạng `https://learnflow-api-xxxx.onrender.com`, hãy sửa đúng URL đó vào dòng `destination` trong [vercel.json](file:///D:/Elearn/LearnFlow_Codex_Kit/vercel.json) rồi `git push` trước khi làm Bước 5!

---

## 6. Bước 5 — Deploy Frontend lên Vercel (Free — 2 phút)

Repo đã có sẵn file [vercel.json](file:///D:/Elearn/LearnFlow_Codex_Kit/vercel.json) tự build monorepo pnpm và rewrite `/api/*` sang Render:

1. Vào https://vercel.com → đăng nhập bằng **GitHub**.
2. Bấm **Add New…** → **Project** → chọn repo **`pr0f1Ne/E-Learn`** → bấm **Import**.
3. Giữ nguyên **Root Directory = `./`** (Vercel tự đọc `vercel.json`) → bấm **Deploy** (~1–2 phút).
4. Nhận link Web HTTPS chính thức (VD: `https://e-learn-xxxx.vercel.app`).
5. Quay lại **Render → `learnflow-api` → Environment** → cập nhật `WEB_ORIGIN=https://e-learn-xxxx.vercel.app` → bấm **Save Changes** (Render tự redeploy trong 30 giây).

---

## 7. Bước 6 — Mẹo giữ Backend luôn thức khi thuyết trình

Render Free sẽ tự ngủ sau 15 phút không có traffic (lần mở đầu mất ~30–40s để khởi động lại):
- **Cách 1 (Nhanh nhất):** Trước khi lên trình bày 2 phút, mở link `https://<ten-app>.vercel.app/api/v1/health/ready` trên trình duyệt.
- **Cách 2 (Tự động 24/7 miễn phí):** Đăng ký tài khoản miễn phí tại https://cron-job.org (không cần thẻ) → tạo 1 job gọi `GET https://<render-url>/api/v1/health/live` mỗi **10 phút**.

---

## 8. Checklist Demo cho Thầy trên Link Cloud thật (`https://<app>.vercel.app`)

1. **Health & Multi-Cloud:** Mở `/api/v1/health/ready` → chứng minh API (Render) nối thành công tới **Supabase Postgres**, **Redis Cloud** và **Supabase S3 Storage**.
2. **Redis Read Cache (`X-Cache: HIT`):** Mở DevTools → Network → tải lại danh mục khóa học `/api/v1/courses` → chỉ rõ response header `X-Cache: HIT`.
3. **Media Delivery (S3 + CDN):** Mở lớp `INT3306_1` → tab **Files** → mở 1 giáo trình PDF → chỉ rõ tệp được tải trực tiếp bằng Presigned URL từ **Supabase S3 CDN**, không đi qua băng thông API.
4. **AI Tutor & 12/12 AI Learning Flow:**
   - Hỏi giáo trình môn Web → nhận câu trả lời kèm **trích dẫn tên PDF + số trang** (bật **JSON Trace** cho thầy xem).
   - Hỏi câu ngoài phạm vi (`"Dự báo thời tiết"` hoặc `"Cơ học lượng tử trong môn Web"`) + câu **Prompt Injection** → chứng minh Guardrail từ chối `0 token`.
   - Đăng nhập Admin (`admin@example.test`) → mở `/api/v1/ai/metrics` xem bảng **Observability & Token Economics** (`avgLatencyMs`, `p95LatencyMs`, `totalInputTokens`, `totalOutputTokens`, `totalEstimatedCostUsd`).
5. **Concurrent Quiz Load Test (chạy từ local trỏ thẳng lên Cloud hoặc local):**
   - `pnpm ai:eval` → `14/14 PASS`
   - `pnpm load:quiz` → `30/30 SUBMITTED` (0 lỗi, 0 trùng bản ghi).
