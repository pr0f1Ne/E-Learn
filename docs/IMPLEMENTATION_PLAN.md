# LearnFlow — Kế hoạch triển khai

> Từ 21/10/2026, `docs/AGENTS.md` v2 đặt design/planning track P0–P7 làm đầu vào ưu tiên. I0–I8 dưới đây là backlog implementation và chỉ được thực hiện khi người dùng giao code/runtime rõ ràng. Xem `docs/design/README.md`.

## Design prerequisites

| Implementation                       | Design input bắt buộc                |
| ------------------------------------ | ------------------------------------ |
| I0 runtime                           | P0 baseline + P3 readiness/lifecycle |
| I1 auth                              | P1 quyền + P4 session/data/API       |
| I2 course/enroll                     | SC-01/02 + state/data/API            |
| I3 media/progress                    | SC-03 + architecture data plane      |
| I4 quiz                              | SC-04 + transaction/state            |
| I5 assignment/dashboard/notification | SC-05/06 + outbox/cache              |
| I6 verification                      | P6 RTM/test strategy                 |
| I7 release                           | P3 deployment + P6 operations        |
| I8 AI                                | SC-08 + evaluation plan              |

## Giả định và điểm đã đối chiếu

- Tám use case FR-01..08 cùng identity/admin FR-09 đều bắt buộc; ADV-01 là tùy chọn sau MVP.
- I0 chỉ dựng nền móng vận hành, không dùng mock để tuyên bố feature đã hoàn tất.
- PostgreSQL là nguồn dữ liệu giao dịch; Redis không lưu quyền/điểm có thẩm quyền; MinIO local không được gọi là CDN.
- Seed I0 không tạo mật khẩu thô. Tài khoản demo và hashing chỉ được thêm trong I1 khi `SEED_ADMIN_PASSWORD` được cung cấp qua môi trường development/test.
- Docker/cloud có thể không sẵn sàng; mọi mục chưa chạy phải ghi NOT RUN/BLOCKED.

## Milestone và truy vết

| Milestone | Phạm vi                                     | Yêu cầu                      | Test/demo chính      | Gate                            |
| --------- | ------------------------------------------- | ---------------------------- | -------------------- | ------------------------------- |
| I0        | Workspace, CI, health, DB/storage skeleton  | Nền ENG-01..05               | Build/smoke          | Build pass, infra healthy       |
| I1        | Auth, session, CSRF, role/admin, schema nền | FR-09                        | T22–T24              | Server authorization pass       |
| I2        | Course, module, lesson, enrollment          | FR-01, FR-02                 | T01–T03              | Owner + idempotent enrollment   |
| I3        | Private media và progress                   | FR-03, FR-04; ENG-01, ENG-03 | T04–T09; D2, D3      | ACL, Range, durable progress    |
| I4        | Quiz snapshot/autosave/finalize             | FR-05; ENG-02                | T10–T15; D1 smoke    | Race-safe grading               |
| I5        | Assignment, dashboard, notifications/cache  | FR-06..08; ENG-03, ENG-04    | T16–T21, T25         | Đủ 8 use case                   |
| I6        | Functional + engineering verification       | FR-01..09; DEMO-01..04       | Full suite; D1–D4    | Evidence thật, gaps rõ          |
| I7        | Deployment preparation/runbook              | ENG-01, ENG-05               | staging/cloud checks | Local reproducible; cloud riêng |
| I8        | AI tutor feature-flagged                    | ADV-01                       | T26–T28; D5          | Citation/ACL evaluation         |

Mỗi milestone triển khai theo lát dọc UI → API → policy/ownership → DB → test, cập nhật `PROJECT_STATUS.md`, và không chuyển gate khi test bắt buộc chưa đạt.
