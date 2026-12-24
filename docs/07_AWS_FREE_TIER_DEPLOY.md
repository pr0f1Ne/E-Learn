# 07. Hướng dẫn Deploy LearnFlow lên AWS Hybrid Free Tier ($0)

Tài liệu này hướng dẫn từng bước triển khai **LearnFlow** lên **AWS Free Tier cá nhân (12 tháng miễn phí)** với kiến trúc chuẩn Cloud-Native cho đồ án **Project 8 — Online Education Platform**, giữ chi phí ở mức **\$0.00/tháng**.

---

## 1. Kiến trúc AWS Hybrid Free Tier

```mermaid
flowchart LR
  User["Sinh viên / Giảng viên"] --> EC2Web["EC2 Free Tier (t2.micro/t3.micro)<br/>Nginx (Web SPA + Reverse Proxy SSE)"]
  EC2Web --> EC2Api["Container API (NestJS)<br/>Stateless + Redis Cache + AI Tutor"]
  EC2Api --> Redis["Container Redis (128 MB)<br/>Cache + Rate Limit + SSE Pub/Sub + BullMQ"]
  EC2Api --> RDS["Amazon RDS PostgreSQL 17<br/>(db.t3.micro / db.t4g.micro Free)<br/>Prisma + pgvector (1.397 RAG chunks)"]
  EC2Api --> Gemini["Google Gemini API (Free Tier)<br/>gemini-3.5-flash-lite + embedding"]
  Redis --> Worker["Container Worker (BullMQ + FFmpeg)<br/>HLS ABR + PDF RAG Indexer"]
  EC2Api --> S3["Amazon S3 (Free 5 GB)<br/>Private Bucket (PDF, MP4, HLS)"]
  Worker --> S3
  S3 --> CF["Amazon CloudFront CDN<br/>(Free 1 TB/tháng)"]
  CF --> User
```

**Lý do chọn mô hình này để giữ chi phí = \$0:**
- Thay **MinIO** → **Amazon S3 (Free 5 GB)** + **Amazon CloudFront CDN (Free 1 TB/tháng)**.
- Thay **PostgreSQL local** → **Amazon RDS PostgreSQL 17 Free Tier (`db.t3.micro` hoặc `db.t4g.micro`, 750 giờ/tháng)** có sẵn extension `pgvector`.
- Chạy **Web + API + Worker + Redis nhẹ (128 MB)** trên **1 EC2 Free Tier (`t2.micro` hoặc `t3.micro`, 750 giờ/tháng)** để **tránh các dịch vụ tính phí theo giờ không nằm trong Free Tier** như NAT Gateway, ALB hay ElastiCache.
- Tắt container `ClamAV` (`CLAMAV_ENABLED=false`) để vừa vặn 1 GB RAM (+ 2 GB Swap) của EC2 Free Tier.

---

## 2. Bước 0 — Bật cảnh báo ngân sách \$1 (BẮT BUỘC làm trước tiên)

1. Vào **AWS Billing and Cost Management** → **Budgets** → **Create budget**.
2. Chọn **Zero spend budget** (hoặc Cost budget ngưỡng **\$1.00 / tháng**).
3. Nhập email nhận cảnh báo. AWS sẽ gửi email ngay lập tức nếu có bất kỳ tài nguyên nào phát sinh phí > \$0.01.

> **Mẹo chọn Region:** Chọn **`ap-southeast-1` (Singapore)** để độ trễ từ Việt Nam thấp nhất (~35–50 ms), và đặt **cả S3, RDS, EC2 trong cùng 1 Region `ap-southeast-1`**.

---

## 3. Bước 1 — Tạo Amazon S3 (Free 5 GB) + IAM User + CloudFront CDN (Free 1 TB)

### 3.1. Tạo S3 Bucket
1. Vào **Amazon S3** → **Create bucket** (Region: `ap-southeast-1`).
2. Bucket name (duy nhất toàn cầu): ví dụ `learnflow-media-<tenban>-2026`.
3. Giữ nguyên **Block all public access = ON** (private bucket) → bấm **Create bucket**.

### 3.2. Tạo IAM User chỉ có quyền trên đúng Bucket này
1. Vào **IAM** → **Users** → **Create user** (tên: `learnflow-s3-app`).
2. Chọn **Attach policies directly** → **Create policy** (tab JSON):
   ```json
   {
     "Version": "2012-10-17",
     "Statement": [
       {
         "Effect": "Allow",
         "Action": [
           "s3:ListBucket",
           "s3:GetBucketLocation",
           "s3:PutBucketCORS",
           "s3:GetObject",
           "s3:PutObject",
           "s3:DeleteObject"
         ],
         "Resource": [
           "arn:aws:s3:::learnflow-media-<tenban>-2026",
           "arn:aws:s3:::learnflow-media-<tenban>-2026/*"
         ]
       }
     ]
   }
   ```
3. Gắn policy vừa tạo cho user → mở tab **Security credentials** → **Create access key** (chọn *Application running outside AWS*) → lưu lại `Access key ID` (`S3_ACCESS_KEY`) và `Secret access key` (`S3_SECRET_KEY`).

### 3.3. Gắn Amazon CloudFront CDN (Free 1 TB/tháng)
1. Vào **CloudFront** → **Create distribution**.
2. **Origin domain:** chọn bucket S3 vừa tạo.
3. **Origin access:** chọn **Origin access control settings (recommended)** → **Create new OAC**.
4. **Viewer protocol policy:** `Redirect HTTP to HTTPS`.
5. **Web Application Firewall (WAF):** chọn **Do not enable security protections** *(WAF tốn phí!)*.
6. Tạo xong, bấm nút **Copy policy** màu vàng mà CloudFront hiện lên → dán vào **S3 Bucket → Permissions → Bucket policy** để chỉ cho phép CloudFront đọc từ bucket private.
7. Ghi lại **Distribution domain name** (dạng `https://d1234abcd.cloudfront.net`) để điền vào `CDN_BASE_URL` trong `.env`.

---

## 4. Bước 2 — Tạo Amazon RDS for PostgreSQL 17 (Free Tier)

1. Vào **Amazon RDS** → **Create database** (Region: `ap-southeast-1`).
2. **Engine type:** `PostgreSQL` — **Version:** `17.x` (hỗ trợ sẵn `pgvector`).
3. **Templates:** chọn **Free tier** *(cực kỳ quan trọng để không bị tính phí Multi-AZ/io1!)*.
4. **Settings:**
   - DB instance identifier: `learnflow-db`
   - Master username: `learnflow`
   - Master password: tạo mật khẩu mạnh (không chứa ký tự `@` hay `#` để khỏi lỗi URL).
5. **Instance configuration:** `db.t3.micro` hoặc `db.t4g.micro` (Free Tier).
6. **Storage:** `20 GiB` gp2/gp3, **BỎ CHỌN** *Enable storage autoscaling* để tránh vượt 20 GB Free Tier.
7. **Connectivity:**
   - **Public access:** chọn `No` *(EC2 trong cùng VPC sẽ nối trực tiếp vào RDS)*.
   - **VPC security group:** tạo mới tên `learnflow-rds-sg`.
8. **Additional configuration:**
   - **Initial database name:** `learnflow` *(nhớ điền để RDS tạo sẵn DB `learnflow`!)*.
   - **Bỏ chọn** *Enable Enhanced monitoring* và *Performance Insights* nếu có tùy chọn trả phí.
9. Bấm **Create database** (chờ ~5 phút), sau đó copy **Endpoint** (dạng `learnflow-db.xxxx.ap-southeast-1.rds.amazonaws.com`).

---

## 5. Bước 3 — Tạo Amazon EC2 Free Tier (`t2.micro` / `t3.micro`)

1. Vào **EC2** → **Launch instance** (Region: `ap-southeast-1`).
2. **Name:** `learnflow-app`
3. **OS Image:** `Ubuntu Server 24.04 LTS (HVM)` (Free tier eligible).
4. **Instance type:** `t2.micro` hoặc `t3.micro` (Free tier eligible).
5. **Key pair:** tạo key `.pem` mới (VD: `learnflow-key.pem`) và tải về máy.
6. **Network settings (Security Group `learnflow-ec2-sg`):**
   - Cho phép SSH (`22`) từ *My IP*
   - Cho phép HTTP (`80`) từ `0.0.0.0/0`
   - Cho phép HTTPS (`443`) từ `0.0.0.0/0`
7. **Storage:** `20 GiB gp3` (Free Tier tối đa 30 GB EBS).
8. Bấm **Launch instance**, sau đó quay lại **Security Group của RDS (`learnflow-rds-sg`)** → thêm Inbound Rule:
   - Type: `PostgreSQL (5432)`, Source: chọn Security Group `learnflow-ec2-sg` (chỉ EC2 mới vào được RDS!).

---

## 6. Bước 4 — Triển khai ứng dụng lên EC2 (5 phút)

1. Push toàn bộ code mới nhất từ máy local lên GitHub (`git push`).
2. SSH vào EC2:
   ```bash
   ssh -i learnflow-key.pem ubuntu@<EC2_PUBLIC_IP>
   ```
3. Clone dự án và cấu hình `.env`:
   ```bash
   git clone https://github.com/pr0f1Ne/E-Learn.git
   cd E-Learn
   cp .env.aws.example .env
   nano .env
   ```
   Điền chính xác 6 mục trong `.env`:
   - `WEB_ORIGIN=http://<EC2_PUBLIC_IP>`
   - `DATABASE_URL=postgresql://learnflow:<RDS_PASSWORD>@<RDS_ENDPOINT>:5432/learnflow?schema=public&sslmode=require`
   - `S3_REGION=ap-southeast-1`, `S3_BUCKET=...`, `S3_ACCESS_KEY=...`, `S3_SECRET_KEY=...` (giữ `S3_ENDPOINT=` trống và `S3_FORCE_PATH_STYLE=false`)
   - `CDN_BASE_URL=https://<CLOUDFRONT_DOMAIN>`
   - `SESSION_COOKIE_SECRET=<chuoi-ngau-nhien-64-ky-tu>`
   - `GEMINI_API_KEY=<key-cua-ban>`
4. Chạy script dựng tự động (tạo 2 GB Swap, cài Docker, build & up 4 containers, migrate RDS + bật `pgvector`, cấu hình S3 CORS):
   ```bash
   bash infra/aws-ec2-bootstrap.sh
   ```
5. Nạp dữ liệu demo + 33 PDF lên Amazon S3 + lập chỉ mục RAG `pgvector` vào RDS (chạy 1 lần duy nhất):
   ```bash
   docker compose -f infra/compose.aws-free.yaml exec -T -e NODE_ENV=development api pnpm db:seed
   docker compose -f infra/compose.aws-free.yaml exec -T api pnpm ai:reindex
   ```

---

## 7. Bước 5 — Xác minh trên Cloud trước khi Demo cho Thầy

1. Mở trình duyệt truy cập **`http://<EC2_PUBLIC_IP>`** và đăng nhập với 3 vai trò (`admin@example.test`, `instructor1@example.test`, `student1@example.test`).
2. Kiểm tra sức khỏe toàn bộ hạ tầng AWS:
   ```bash
   curl http://<EC2_PUBLIC_IP>/api/v1/health/ready
   # Kỳ vọng: {"status":"ok","dependencies":{"postgres":"up","redis":"up","storage":"up"}}
   ```
3. Kiểm tra Redis Read Cache (`X-Cache: MISS` → `HIT`):
   ```bash
   curl -I http://<EC2_PUBLIC_IP>/api/v1/courses
   curl -I http://<EC2_PUBLIC_IP>/api/v1/courses
   ```
4. Mở 1 tệp giáo trình PDF trong lớp `INT3306_1` → kiểm tra DevTools Network thấy tệp được tải qua **CloudFront CDN** (`https://<dist>.cloudfront.net/...`).
5. Chạy 2 bài kiểm chứng trực tiếp trên AWS để chụp bảng kết quả cho báo cáo:
   ```bash
   # Đánh giá 14 tình huống AI Tutor (RAG Citation, Access Control, Guardrails, Prompt Injection, Token Cost)
   docker compose -f infra/compose.aws-free.yaml exec -T api pnpm ai:eval

   # Mô phỏng 30 sinh viên thi & nộp Quiz đồng thời trên AWS EC2 + RDS
   docker compose -f infra/compose.aws-free.yaml exec -T -e API_BASE_URL=http://127.0.0.1:3000/api/v1 api pnpm load:quiz
   ```

---

## 8. Bước 6 — Dọn tài nguyên sau khi chấm bài (Đảm bảo hóa đơn \$0.00 mãi mãi)

Sau khi bảo vệ xong môn học, xóa theo thứ tự:
1. **EC2:** Terminate instance `learnflow-app` (tự xóa EBS volume đi kèm).
2. **RDS:** Delete DB `learnflow-db` (**bỏ chọn** *Create final snapshot* và *Retain automated backups* để không bị tính phí lưu snapshot!).
3. **CloudFront:** Disable → Delete distribution.
4. **S3:** Empty bucket → Delete bucket.
5. Kiểm tra lại **AWS Billing → Bills** sau 24h để xác nhận tổng chi phí = **\$0.00**.
