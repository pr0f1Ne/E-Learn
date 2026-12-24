#!/usr/bin/env bash
set -euo pipefail

# =====================================================================
# LearnFlow — Script dựng nhanh trên AWS EC2 Ubuntu 24.04 Free Tier
# Tự động tạo 2 GB Swap (chống OOM khi build trên t2.micro/t3.micro 1 GB RAM),
# cài Docker Compose, chạy Migration, khởi động dịch vụ và kiểm tra health.
# =====================================================================

echo "=== [1/5] Kiểm tra & tạo 2 GB Swap cho EC2 Free Tier (1 GB RAM) ==="
if ! swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo "✓ Đã tạo 2 GB Swap."
else
  echo "✓ Swap đã tồn tại."
fi

echo "=== [2/5] Kiểm tra Docker & Docker Compose ==="
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
  echo "✓ Đã cài Docker. Nếu lệnh docker bên dưới báo lỗi quyền, hãy đăng xuất SSH rồi vào lại và chạy lại script."
fi

if [ ! -f ".env" ]; then
  echo "⚠ Chưa thấy file .env tại thư mục gốc!"
  cp .env.aws.example .env
  echo "Đã tạo sẵn .env từ .env.aws.example."
  echo "Hãy mở chỉnh sửa thông tin RDS, S3, CloudFront và GEMINI_API_KEY bằng lệnh:"
  echo "  nano .env"
  echo "Sau đó chạy lại: bash infra/aws-ec2-bootstrap.sh"
  exit 1
fi

echo "=== [3/5] Build & khởi động stack AWS Free Tier (Web + API + Worker + Redis) ==="
docker compose -f infra/compose.aws-free.yaml up -d --build

echo "=== [4/5] Chạy Prisma Migration & Khởi tạo CORS cho Amazon S3 ==="
docker compose -f infra/compose.aws-free.yaml exec -T api pnpm --filter @learnflow/db db:migrate
docker compose -f infra/compose.aws-free.yaml exec -T api pnpm --filter @learnflow/api storage:init

echo "=== [5/5] Kiểm tra Readiness Probe (/api/v1/health/ready) ==="
for i in $(seq 1 15); do
  if curl -fsS http://127.0.0.1/api/v1/health/ready; then
    echo ""
    echo "✓ LearnFlow đã hoạt động trên AWS EC2!"
    echo "---------------------------------------------------------------"
    echo "Để nạp dữ liệu mẫu + 33 giáo trình PDF lên S3 + lập chỉ mục RAG pgvector (chạy 1 lần cho demo):"
    echo "  docker compose -f infra/compose.aws-free.yaml exec -T -e NODE_ENV=development api pnpm db:seed"
    echo "  docker compose -f infra/compose.aws-free.yaml exec -T api pnpm ai:reindex"
    exit 0
  fi
  sleep 2
done

echo "✗ API chưa phản hồi sau 30s. Xem log bằng lệnh:"
echo "  docker compose -f infra/compose.aws-free.yaml logs --tail=100 api"
exit 1
