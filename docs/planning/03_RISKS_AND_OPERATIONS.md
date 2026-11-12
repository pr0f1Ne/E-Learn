# P6 — Rủi ro và kế hoạch vận hành

Trạng thái: **REVIEWED planning**, chưa có staging/cloud evidence.

## Risk register

| ID   | Rủi ro                                  | Xác suất/Tác động | Mitigation                                                  | Owner-role                  | Trigger/evidence |
| ---- | --------------------------------------- | ----------------- | ----------------------------------------------------------- | --------------------------- | ---------------- |
| R-01 | UI đẹp nhưng dữ liệu mock               | M/H               | Vertical slice + reload/restart DB evidence                 | Developer/Tester            | API/DB assertion |
| R-02 | Duplicate/lost quiz finalization        | M/Critical        | DB lock/state/unique/idempotency/outbox                     | Developer                   | T11–T15/TECH-01  |
| R-03 | IDOR/private media leak                 | M/Critical        | Scoped query + fresh ACL + short TTL/private origin         | Developer/Security reviewer | T04/T14/T18/T27  |
| R-04 | Malicious/oversize upload               | M/H               | Quarantine, allowlist, magic bytes, scanner adapter, limits | Developer/Ops               | T05              |
| R-05 | Worker retry gây trùng/mất notification | M/H               | Transactional outbox + consumer unique + dead jobs          | Developer/Ops               | T20              |
| R-06 | Cache bypass policy/stale moderation    | L/H               | Không cache ACL; invalidation + TTL + DB fallback           | Developer                   | T25              |
| R-07 | DB pool cạn khi scale API               | M/H               | Fleet connection budget, metrics, load test/pre-scale       | Ops                         | TECH-02 metrics  |
| R-08 | Chi phí media/AI                        | M/M               | Upload/token quotas, lifecycle, AI feature flag/budget      | PO/Ops                      | Usage report     |
| R-09 | AI bịa/leak/injection                   | M/H               | ACL retrieval, approved docs, citation, abstain/eval        | Developer/Tester            | T26–T28          |
| R-10 | Env/runtime không tái lập               | H/H hiện tại      | TD-I0-01..06, clean setup evidence                          | Developer/Ops               | I0-R gate        |

## Release environments

| Environment | Mục đích                                | Dữ liệu                    | Gate                                         |
| ----------- | --------------------------------------- | -------------------------- | -------------------------------------------- |
| Local       | Development/feature integration         | Seed giả có quyền dùng     | Compose health + migration + relevant tests  |
| Test/CI     | Repeatable automated suites             | Isolated ephemeral dataset | lint/type/build/unit/integration/E2E         |
| Staging     | Migration/smoke/load/rollback rehearsal | Synthetic, không PII thật  | backup + migrate + smoke + restore drill     |
| Production  | Chỉ khi được chỉ định                   | Controlled                 | Approval, secrets, monitoring, rollback plan |

## Migration, backup và rollback

- Expand/contract: thêm nullable/table/index concurrent khi phù hợp → deploy code tương thích → backfill có checkpoint → enforce constraint → dọn ở release sau.
- Trước migration quan trọng: backup/snapshot, ghi version/checksum và test restore ở staging. Không tự chạy destructive down migration.
- Rollback app chỉ khi schema backward-compatible; nếu data migration không đảo an toàn, forward-fix hoặc restore theo runbook có phê duyệt.
- Mục tiêu đề xuất RPO 24h/RTO 4h, backup hằng ngày giữ 7 ngày chỉ trở thành cam kết sau restore drill. Hiện NOT_VERIFIED.

## Observability và incident flow

Metrics: rate/error/latency, DB pool/query, quiz conflicts/finalize, outbox oldest age/unpublished, queue depth/retry/dead, media processing, storage errors. Logs JSON có requestId, không chứa secret/signed URL/answer/submission text.

Incident: detect alert → triage scope/security/data integrity → contain (pause worker/moderate course/rate limit) → preserve evidence → recover/replay idempotently → validate DB invariants → postmortem + regression. Người vận hành không sửa điểm trực tiếp ngoài quy trình audit.

## Readiness và graceful shutdown

Liveness chỉ process. Readiness kiểm tra config bắt buộc, DB query, Redis PING và storage bucket. Khi shutdown: ngừng nhận request/job, chờ transaction/job bounded, đóng HTTP/DB/Redis, sau timeout thoát và job được retry. AS-IS chưa đạt; TD-I0-03/04.

## Cost model không gán giá

Cost drivers: web egress, API compute, PostgreSQL storage/IO/backup, Redis memory, object storage dung lượng/request/egress, CDN request/egress, media processing CPU, AI embedding/vector/token. Budget alert và quota được chốt trước I7/I8; chưa tra giá provider cụ thể.
