# P3 — Kiến trúc hệ thống

Trạng thái: **REVIEWED**. Stack thực tế giữ theo ADR-0001; nội dung nghiệp vụ là TO-BE.

## Context và containers

```mermaid
flowchart LR
  S[Student] --> W[React Web]
  I[Instructor] --> W
  A[Administrator] --> W
  W --> API[NestJS Modular Monolith]
  API --> PG[(PostgreSQL)]
  API --> R[(Redis/BullMQ)]
  API --> OS[(Private S3 Storage)]
  PG --> DSP[Outbox Dispatcher]
  DSP --> R --> WK[Worker]
  WK --> PG
  WK --> OS
  W -. media bytes .-> EDGE[Storage local / CDN cloud]
  EDGE --> OS
  API -. optional .-> AI[AI Provider]
```

Web chỉ gọi API và storage URL đã cấp; không truy cập DB. API kiểm tra auth/policy và commit transaction. Worker xử lý media/outbox/finalizer độc lập. PostgreSQL là nguồn sự thật; Redis chỉ queue/cache.

## Module boundaries

| Module        | Trách nhiệm                                           | Phụ thuộc được phép        |
| ------------- | ----------------------------------------------------- | -------------------------- |
| Auth/Policy   | session, CSRF, role, ownership/enrollment             | Users, DB                  |
| Courses       | lifecycle, structure/version, publish validation      | Policy, Media metadata     |
| Enrollments   | idempotent enrollment, structure snapshot             | Courses, Outbox            |
| Media         | upload intent/complete, ACL playback, storage adapter | Policy, Courses, Outbox    |
| Progress      | event dedup, interval union, resume/completion        | Enrollments, Courses       |
| Quizzes       | version snapshot, attempts, answers, finalize         | Enrollments, Outbox        |
| Assignments   | revisions, grade conflict                             | Media, Enrollments, Outbox |
| Dashboard     | scoped aggregate/read model                           | Policy, DB, cache          |
| Notifications | outbox dispatch, dedup recipient notification         | DB, queue                  |
| Admin/Audit   | user/course moderation, append-only audit             | Policy, Users/Courses      |

Domain modules không gọi browser/storage trực tiếp. Cross-module mutation qua application service và cùng DB transaction khi cần invariant.

## Control plane và media data plane

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as API
  participant S as Storage/CDN
  B->>A: xin upload/playback
  A->>A: session + role + owner/enrollment + state
  A-->>B: signed URL ngắn hạn/restricted key
  B->>S: PUT/GET bytes trực tiếp
  B->>A: complete metadata / progress event
  A->>S: HEAD metadata khi complete
```

Local dùng S3 presign/MinIO. Cloud CDN cần token/cookie riêng và private origin; không tái sử dụng kết luận local làm evidence CDN.

## Transaction, outbox và retry

- Enrollment, quiz finalize và grade ghi business state + `OutboxEvent` trong một PostgreSQL transaction.
- Dispatcher lấy batch unpublished bằng row locking/skip locked, publish BullMQ rồi đánh dấu. Crash giữa publish/mark có thể phát lại.
- Worker dùng unique key cho effect (`recipientId,eventId,type`), retry exponential tối đa 5, failed jobs giữ để điều tra/retry có kiểm soát.
- Redis outage không làm mất business commit; outbox chờ. API không trả submit success nếu PostgreSQL transaction fail.

## Cache

| Dữ liệu              | Key                                              | TTL    | Invalidation/fallback                                            |
| -------------------- | ------------------------------------------------ | ------ | ---------------------------------------------------------------- |
| Catalog              | `catalog:v1:{queryHash}:{page}`                  | 60s    | publish/archive/suspend xóa namespace/version; DB fallback       |
| Instructor dashboard | `dashboard:v1:{ownerId}:{courseId}:{filterHash}` | 30–60s | enrollment/progress/quiz/grade event invalidate; `asOf` bắt buộc |

Không cache quyền, session, signed URL, answer key, attempt mutable state hoặc score làm nguồn sự thật.

## Deployment và scale strategy

Local: web dev server + API/worker host processes, Compose PostgreSQL/Redis/MinIO. Cloud tham chiếu: static web, API 2–6 replicas, worker 1–4, managed PostgreSQL/Redis, private S3 + CDN. API stateless; session ở DB.

Target đề xuất: API scale khi CPU >65% trong 5 phút, cooldown 3 phút; worker scale theo queue depth và oldest-job-age; pre-scale trước kỳ thi. Tổng connection pool của fleet phải dưới DB budget. Đây là strategy **NOT_MEASURED**, chưa phải autoscaling vận hành.

## Trade-offs

| Quyết định                             | Lý do                                               | Giới hạn                           |
| -------------------------------------- | --------------------------------------------------- | ---------------------------------- |
| Modular monolith                       | Transaction xuyên domain và vận hành đồ án đơn giản | Cần giữ boundary để tránh coupling |
| Poll notification                      | MVP đơn giản, phục hồi dễ                           | Độ trễ đến polling interval        |
| PostgreSQL constraints                 | Race-safe nhiều API replica                         | Cần migration/integration DB thật  |
| Sync quiz grading + async notification | Trả kết quả nhất quán, event bền                    | Transaction cần tối ưu ngắn        |
| Private storage direct bytes           | API không gánh media lớn                            | Signed URL có TTL, không phải DRM  |

## Threat model

| Threat             | Mitigation                                                      | Verification            |
| ------------------ | --------------------------------------------------------------- | ----------------------- |
| Role escalation    | Register DTO bỏ/reject role; admin route + audit                | T22                     |
| IDOR               | Resource query scope actor/owner/enrollment                     | T02/T04/T14/T18/T21/T27 |
| CSRF/session theft | HttpOnly, SameSite, Secure HTTPS; CSRF mutation; rotate/revoke  | T23–T24                 |
| Malicious upload   | allowlist, size, magic bytes, quarantine, scan adapter          | T05                     |
| Answer-key leak    | DTO separation, no shared key type/log/cache                    | T10                     |
| Duplicate submit   | DB state guard/unique/idempotency transaction                   | T03/T12                 |
| Signed URL leakage | short TTL, scoped key, fresh ACL; document residual risk        | T04/TECH-03             |
| Prompt injection   | retrieved text treated as data; ACL before retrieval; citations | T27–T28                 |

## Observability/readiness

Structured logs include requestId and sanitized actor/resource IDs. Metrics: request latency/errors, DB pool, quiz conflict/finalize, outbox lag, queue retries/dead jobs, media failure. Liveness checks process; readiness must verify mandatory config, DB query, Redis PING and storage bucket access. AS-IS readiness only performs shallow checks; tracked as TD-I0-03.
