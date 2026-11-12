# P7 — Design review

Trạng thái: **REVIEWED nội bộ** ngày 21/10/2026; chưa BASELINED bởi người dùng.

## Phạm vi review

Đối chiếu `01_SRS` → UC/SC → architecture → data/OpenAPI → UX → delivery/test/risk, đồng thời so với source AS-IS và baseline SDLC/test. Kiểm tra orphan requirement, quyền, state, transaction, error/retry, evidence status và thuật ngữ.

## Findings và xử lý

| ID    | Severity | Evidence/tác động                                                                                      | Xử lý                                                                                                    | Trạng thái                                  |
| ----- | -------- | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| DR-01 | High     | Kế hoạch cũ ưu tiên code I1, trái AGENTS v2 design-first                                               | Đồng bộ status/implementation plan/prompt/README theo P track                                            | RESOLVED                                    |
| DR-02 | High     | OpenAPI ban đầu thiếu dashboard/read notification/moderation/tutor trong khi SRS có FR-07/08/09/ADV-01 | Thêm routes và responses tương ứng                                                                       | RESOLVED                                    |
| DR-03 | High     | Có nguy cơ coi integration/E2E exit 0 rỗng là PASS                                                     | P0/P6/status giữ NOT_RUN và nêu oracle                                                                   | RESOLVED                                    |
| DR-04 | High     | Admin role dễ bị hiểu là có quyền đọc/chấm dữ liệu riêng                                               | SRS/SC-07/UX ghi rõ moderation/audit metadata, không mặc định đọc submission/chấm                        | RESOLVED                                    |
| DR-05 | High     | Race quiz có thể chỉ mô tả idempotency key                                                             | SC-04/P4 thêm attempt lock, state guard, partial unique, transaction/outbox và save-vs-finalize ordering | RESOLVED                                    |
| DR-06 | Medium   | Local MinIO/CDN và scale strategy dễ bị gộp evidence                                                   | Architecture/P6 tách local/cloud và NOT_MEASURED                                                         | RESOLVED                                    |
| DR-07 | Medium   | Required structure freeze chưa chỉ rõ dữ liệu                                                          | P4 chọn enrollment snapshot `structure_version` + `required_lesson_ids`                                  | RESOLVED (ASSUMED A-05 liên quan lifecycle) |
| DR-08 | Medium   | Worker lifecycle/readiness AS-IS yếu                                                                   | P0 technical backlog TD-I0-03/04; không sửa runtime trong design track                                   | OPEN IMPLEMENTATION                         |
| DR-09 | Medium   | Retention/backup chưa có quyết định nghiệp vụ                                                          | A-08 và operations nêu target đề xuất/NOT_VERIFIED                                                       | OPEN DECISION                               |
| DR-10 | Low      | Mermaid chưa render nên có thể có lỗi layout                                                           | Source review bằng mắt; ghi visual QA NOT_RUN                                                            | OPEN VERIFICATION                           |
| DR-11 | Medium   | OpenAPI là design contract nhưng dễ bị hiểu là implemented                                             | Header/version/index ghi TO-BE; chỉ health route implemented                                             | RESOLVED                                    |

## Consistency checks

| Chủ đề                                                       | Kết quả            |
| ------------------------------------------------------------ | ------------------ |
| FR-01..09 có UC/SC, entity/API, UX, backlog và test          | PASS design review |
| ADV-01 được optional, feature-flag và có eval                | PASS               |
| Course states DRAFT/PUBLISHED/ARCHIVED/SUSPENDED nhất quán   | PASS               |
| Media states QUARANTINED/PROCESSING/READY/FAILED nhất quán   | PASS               |
| Attempt states IN_PROGRESS/SUBMITTED/EXPIRED và deadline UTC | PASS               |
| Progress union intervals, 90%, monotonic, resume seq/version | PASS               |
| Assignment revision/grade conflict                           | PASS               |
| Outbox atomic + at-least-once + consumer dedup               | PASS               |
| Cache không là nguồn ACL/score                               | PASS               |
| AS-IS/TO-BE/evidence phân tách                               | PASS               |

## Câu hỏi mở không chặn thiết kế

| ID    | Default hiện tại                              | Owner-role/next action | Impact nếu đổi                        |
| ----- | --------------------------------------------- | ---------------------- | ------------------------------------- |
| OQ-01 | Một role/user                                 | Product Owner trước I1 | Schema/policy/UI role switch          |
| OQ-02 | Archive cho learner cũ tiếp tục, Suspend chặn | Product Owner trước I2 | Course policy/cache/ACL               |
| OQ-03 | Retention production chưa chốt                | PO/Ops trước I7        | Storage/backup/privacy cost           |
| OQ-04 | Poll notification 30s                         | PO/Developer trước I5  | Load/UX; không đổi business invariant |

## Gate P7

Không còn mâu thuẫn nghiêm trọng chưa công khai trong phạm vi review. Bộ hồ sơ đạt **REVIEWED**, chưa BASELINED.

| Kiểm tra tài liệu 21/10/2026                         | Kết quả                                                            |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| Prettier parse/format toàn bộ artifact P0–P7 và YAML | PASS                                                               |
| Link Markdown nội bộ trong design/planning/reviews   | PASS                                                               |
| Coverage ID FR-01..09, SC-01..08, T01..T28           | PASS                                                               |
| OpenAPI schema/semantic validator                    | NOT_RUN — workspace không có package validator/YAML parser độc lập |
| Mermaid render/visual QA                             | NOT_RUN                                                            |
