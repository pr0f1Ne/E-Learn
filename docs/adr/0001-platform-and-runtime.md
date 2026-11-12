# ADR 0001 — Nền tảng và runtime

- Trạng thái: Accepted
- Ngày: 19/10/2026

## Bối cảnh

LearnFlow cần một modular monolith TypeScript, tiến tới PostgreSQL, Redis/BullMQ và object storage riêng tư. Runtime phải nằm trên nhánh LTS và các dependency phải được pin để build tái lập.

## Quyết định

- Node.js 24 LTS (tối thiểu 24.15), pnpm 11 và TypeScript 6.
- React 19 + Vite 8 cho web; NestJS 12 cho API; process Node riêng cho worker.
- Prisma ORM 7 với PostgreSQL 17. Prisma 8 chưa dùng vì đang ở trạng thái release candidate tại thời điểm quyết định.
- Redis 8 cho queue/cache và MinIO làm S3-compatible storage local. Bucket local là private; nó không chứng minh CDN cloud.
- ESM/NodeNext cho packages server, Bundler module resolution cho web.

## Hệ quả

Máy phát triển cần Node 24.15+; Node 20 đã EOL nên không được chọn. Prisma 7 cần driver adapter rõ ràng. Việc nâng major phải có ADR/migration riêng và chạy lại toàn bộ gate.

## Nguồn xác minh

- Node.js release schedule: https://nodejs.org/en/about/previous-releases
- Nest migration/runtime requirements: https://docs.nestjs.com/migration-guide
- Prisma requirements/release status: https://docs.prisma.io/docs/orm/reference/system-requirements và https://www.prisma.io/docs/orm/release-status
