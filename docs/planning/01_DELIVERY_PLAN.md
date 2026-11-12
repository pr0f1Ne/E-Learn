# P6 — Delivery plan

Trạng thái: **REVIEWED planning**. Ước lượng là range cho 1 developer full-time, chưa phải cam kết; contingency tích hợp 20% tách riêng.

## Mapping design → implementation

| Track         | Đầu ra                      | Implementation nhận đầu vào | Quan hệ                                        |
| ------------- | --------------------------- | --------------------------- | ---------------------------------------------- |
| P0–P7         | Hồ sơ REVIEWED              | I0–I8                       | Design hoàn tất không đồng nghĩa code hoàn tất |
| P0            | Technical backlog           | I0 runtime                  | Prerequisite trước integration thật            |
| P1/P4         | Quyền/session/data/API      | I1                          | Contract trước code auth                       |
| P2 SC-01/02   | Course/enroll               | I2                          | State/invariant trước migration/API            |
| P2 SC-03 + P3 | Media/progress              | I3                          | ACL/data plane trước adapter                   |
| P2 SC-04 + P4 | Quiz transaction            | I4                          | Race rules trước implementation                |
| P2 SC-05/06   | Assignment/outbox/dashboard | I5                          | Revision/dedup trước worker                    |
| P6            | RTM/load/operations         | I6/I7                       | Evidence plan trước nghiệm thu/release         |

## WBS/backlog

| ID    | FR/ENG               | Mục tiêu/tasks chính                                                   | Phụ thuộc         | Owner-role       | Estimate  | Acceptance/evidence                      | Risk                        |
| ----- | -------------------- | ---------------------------------------------------------------------- | ----------------- | ---------------- | --------- | ---------------------------------------- | --------------------------- |
| I0-R  | ENG-01..05           | Env/config, readiness sâu, worker lifecycle, migration, runtime smoke  | P0/P3             | Developer/Ops    | 2–4 ngày  | TD-I0-01..06 pass với raw logs           | Docker/Windows setup        |
| I1-A  | FR-09                | Schema/session, hashing, CSRF/rate-limit, admin/audit, auth UI/seed    | I0-R, P1/P4       | Developer        | 5–8 ngày  | T22–T24 + session tests                  | Security regression         |
| I2-C  | FR-01/02             | Course lifecycle/editor/catalog, enrollment transaction/snapshot, UI   | I1-A, SC-01/02    | Developer        | 7–10 ngày | T01–T03 + E2E slice                      | Frozen structure complexity |
| I3-M  | FR-03/04, ENG-01/03  | S3 adapter, quarantine worker, playback, progress algorithm/player     | I2-C, SC-03       | Developer/Ops    | 9–14 ngày | T04–T09, local D2/D3                     | Media tools/ACL             |
| I4-Q  | FR-05, ENG-02        | Quiz version/editor, attempt/autosave/finalize/finalizer/UI            | I2-C, I1-A, SC-04 | Developer        | 8–12 ngày | T10–T15, TECH-01                         | Race/deadline               |
| I5-X  | FR-06..08, ENG-03/04 | Assignment revisions/grade, outbox/notification, dashboard/cache/UI    | I3-M, I4-Q        | Developer        | 9–13 ngày | T16–T21/T25 + E2E                        | Retry/cache invalidation    |
| I6-V  | FR-01..09, DEMO      | Regression, security, E2E, load/media/progress evidence, accessibility | I5-X              | Developer/Tester | 6–10 ngày | Acceptance reports; D1–D4                | Environment capacity        |
| I7-R  | ENG-01/05            | Images, runbook, backup/restore/rollback, staging configs              | I6-V              | Developer/Ops    | 4–7 ngày  | Clean setup/smoke; cloud status explicit | Credentials/cost            |
| I8-AI | ADV-01               | Feature flag, ACL retrieval, citations, budget/eval                    | MVP gate          | Developer/Tester | 7–12 ngày | T26–T28/D5; LMS regression               | Provider/cost/leakage       |

Tổng MVP I0–I7: khoảng 50–78 ngày công + contingency 10–16 ngày. Có thể song song hóa UI/test fixture sau khi contract ổn định; các milestone chứa transaction chính vẫn đi theo thứ tự phụ thuộc.

## Definition of Ready

- FR/SC, role/ownership, state transition, DTO/error và acceptance đã liên kết.
- Migration/rollback impact và test data được xác định.
- Dependency/runtime sẵn sàng hoặc blocker được ghi rõ.
- Không có quyết định OPEN làm thay đổi schema/API cốt lõi của item.

## Definition of Done implementation

- UI → API → authorization → DB hoạt động bằng dữ liệu thật; loading/empty/error/forbidden có xử lý.
- Migration/seed an toàn, không secret; test positive/negative/ownership/race phù hợp pass.
- Lint/typecheck/build và suite liên quan pass; raw evidence lưu trong `docs/reports/`.
- README/status/OpenAPI implementation status cập nhật; hạn chế ghi rõ.

## Release slices

1. Foundation/Auth (I0–I1).
2. Course discovery/enrollment (I2).
3. Learning/media/progress (I3).
4. Assessments (I4–I5).
5. Acceptance/release prep (I6–I7).
6. Optional AI (I8, quyết định riêng).
