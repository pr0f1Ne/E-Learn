# P2 — Use cases và scenarios

Trạng thái: **REVIEWED** ngày 21/10/2026. Tất cả component/API là TO-BE trừ health routes.

## UC summary

| UC                   | Actor              | Trigger/precondition            | Main flow                                                      | Postcondition                                 | Nhánh lỗi chính                                    | Acceptance   |
| -------------------- | ------------------ | ------------------------------- | -------------------------------------------------------------- | --------------------------------------------- | -------------------------------------------------- | ------------ |
| UC-01 Manage course  | Instructor owner   | Login, role Instructor          | Create draft → modules/lessons → attach READY assets → publish | Course Published, catalog invalidated         | Non-owner; thiếu required READY; structure frozen  | T01–T02      |
| UC-02 Enroll         | Student            | Login, course Published         | View detail → enroll transaction → notification                | Unique Active enrollment + structure snapshot | Double click; archive/suspend; revoked             | T03, T20     |
| UC-03 Learn media    | Student            | Active enrollment/course        | Get playback → browser tải storage → progress event            | Resume/completion persisted                   | Expired URL; wrong course; duplicate/seek/two tabs | T04–T09      |
| UC-04 Take quiz      | Student            | Active enrollment, quiz open    | Start → autosave → reload/resume → submit/finalize             | Immutable result + outbox                     | Concurrent start/submit; deadline; stale answer    | T10–T15      |
| UC-05 Assignment     | Student/Instructor | Active enrollment/owner         | Upload → submit revision → resubmit → grade revision           | Grade + notification                          | Late/unready file; stale revision; IDOR            | T16–T18, T20 |
| UC-06 Dashboard      | Instructor owner   | Login                           | Filter course → aggregate/cache → render                       | Counts + asOf                                 | Non-owner; stale cache; empty                      | T19, T25     |
| UC-07 Notifications  | Recipient          | Business event committed        | Dispatch outbox → queue → dedup insert → poll/read             | One notification/event/type                   | Worker stopped/replayed; wrong recipient           | T20–T21      |
| UC-08 Administration | Admin              | Login Admin                     | Assign role/lock user/moderate course → audit                  | Policy effective next request                 | Self-escalation; stale session/URL                 | T22–T25      |
| UC-09 Tutor optional | Authorized user    | Feature enabled + approved docs | ACL → retrieve → answer/citation or abstain                    | Cited response/audit-safe failure             | Cross-course, revoked source, injection/provider   | T26–T28      |

## SC-01 — Soạn và publish khóa

| Bước | Actor                        | Rule/data/state                    | Component/API                | Kết quả/nhánh lỗi              | Test/evidence |
| ---- | ---------------------------- | ---------------------------------- | ---------------------------- | ------------------------------ | ------------- |
| 1    | Instructor                   | role + owner                       | `POST /courses`              | Course DRAFT                   | Planned/T01   |
| 2    | Instructor                   | positions unique                   | modules/lessons endpoints    | Structure version draft        | Planned/T02   |
| 3    | Instructor                   | asset must READY                   | media pipeline               | Active lesson version          | Planned/T05   |
| 4    | Instructor                   | ≥1 required ready + metadata valid | `POST /courses/{id}/publish` | PUBLISHED + cache invalidation | Planned/T01   |
| Alt  | Other Instructor             | ownership fails                    | Any mutation                 | 403/404, no change             | T02           |
| Alt  | Owner after first enrollment | required structure frozen          | Structure mutation           | 409                            | T02           |

## SC-02 — Tìm, enroll và mở bài

| Bước | Actor                            | Rule/data/state                         | Component/API                    | Kết quả/nhánh lỗi                           | Test/evidence |
| ---- | -------------------------------- | --------------------------------------- | -------------------------------- | ------------------------------------------- | ------------- |
| 1    | Student                          | only PUBLISHED catalog                  | `GET /courses`                   | Paginated results                           | Planned       |
| 2    | Student                          | authenticated                           | `POST /courses/{id}/enrollments` | Transaction creates/returns same enrollment | T03           |
| 3    | API                              | unique(user,course), snapshot structure | DB + outbox                      | One row + notification event                | T03/T20       |
| 4    | Student                          | Active enrollment, not Suspended        | lesson/playback API              | Content allowed                             | T04           |
| Alt  | Concurrent requests              | unique conflict reread                  | Enrollment service               | Same identity, no duplicate                 | T03           |
| Alt  | Draft/Archived/Suspended/Revoked | state guard                             | Policy layer                     | Reject; no content token                    | T03/T23/T25   |

## SC-03 — Media và progress

| Bước | Actor                                | Rule/data/state                      | Component/API                        | Kết quả/nhánh lỗi                | Test/evidence |
| ---- | ------------------------------------ | ------------------------------------ | ------------------------------------ | -------------------------------- | ------------- |
| 1    | Student                              | ACL + READY                          | `GET /lessons/{id}/playback`         | Short-lived signed URL           | T04           |
| 2    | Browser                              | direct bytes                         | Storage/CDN Range GET                | 206 seek; API không proxy bytes  | T06/TECH-03   |
| 3    | Browser                              | eventId, sessionId, seq, intervals   | `POST /lessons/{id}/progress-events` | Dedup + union + versioned resume | T07–T09       |
| 4    | API                                  | ≥90% video / explicit PDF read       | Progress transaction                 | completion monotonic; % ≤100     | T08           |
| Alt  | Seek/duplicate/out-of-order/two tabs | elapsed cap + unique event + seq CAS | Progress service                     | Không cộng sai/rollback          | T07–T09       |
| Alt  | URL expired/course mismatch          | storage signature/API ACL            | Playback                             | 403/404                          | T04           |

## SC-04 — Quiz autosave và finalize

| Bước | Actor                      | Rule/data/state                                      | Component/API                      | Kết quả/nhánh lỗi                          | Test/evidence |
| ---- | -------------------------- | ---------------------------------------------------- | ---------------------------------- | ------------------------------------------ | ------------- |
| 1    | Student                    | max attempts + one IN_PROGRESS                       | `POST /quizzes/{id}/attempts`      | Row lock/unique allocates snapshot attempt | T11           |
| 2    | Student                    | owner, version, before deadline                      | `PUT /attempts/{id}/answers/{qid}` | Upsert newer answer                        | T13–T14       |
| 3    | Student                    | reload                                               | `GET /attempts/{id}`               | Server-confirmed answers, no key           | T10/T15       |
| 4    | Student/worker             | idempotency + state guard                            | submit/expire transaction          | One score/result/outbox                    | T12/T15       |
| Alt  | Save races submit          | finalize locks attempt; answer checks state/deadline | DB transaction                     | Winner defines state; late save rejected   | T12–T13       |
| Alt  | Same key/different payload | actor+route+hash scope                               | Idempotency store                  | 409                                        | T12           |
| Alt  | Network failure            | client shows unsaved state                           | UI/API                             | Only confirmed answer graded               | T15           |

## SC-05 — Nộp và chấm bài

| Bước | Actor                 | Rule/data/state                              | Component/API                          | Kết quả/nhánh lỗi     | Test/evidence |
| ---- | --------------------- | -------------------------------------------- | -------------------------------------- | --------------------- | ------------- |
| 1    | Student               | PDF/DOCX/ZIP ≤20MB, quarantine               | Media upload APIs                      | READY or FAILED       | T05           |
| 2    | Student               | READY + submit commit before dueAt           | `POST /assignments/{id}/submissions`   | Immutable revision N  | T16           |
| 3    | Student               | before deadline                              | Same route                             | Revision N+1          | T17           |
| 4    | Owner Instructor      | expected latest revision + 0..100 + feedback | `PUT /submission-revisions/{id}/grade` | Grade + outbox atomic | T17–T18       |
| Alt  | Stale grading screen  | latest revision differs                      | Grade service                          | 409 reload required   | T17           |
| Alt  | Other user/instructor | ownership fails                              | Policy                                 | 403/404; bytes hidden | T18           |

## SC-06 — Outbox, notification và dashboard

| Bước | Actor                       | Rule/data/state                     | Component/API        | Kết quả/nhánh lỗi         | Test/evidence |
| ---- | --------------------------- | ----------------------------------- | -------------------- | ------------------------- | ------------- |
| 1    | API                         | business + outbox same transaction  | DB                   | Durable event             | T20           |
| 2    | Dispatcher                  | unpublished ordered batch           | DB → BullMQ          | At-least-once job         | T20           |
| 3    | Worker                      | unique(user,event,type)             | Notification handler | One notification          | T20           |
| 4    | Instructor                  | owner scoped aggregate              | Dashboard API/cache  | Data + asOf               | T19           |
| Alt  | Worker crash/replay         | bounded retry/dedup                 | Queue/DB             | Recover without duplicate | T20           |
| Alt  | Cached stale after mutation | event invalidates key; TTL fallback | Redis                | Bounded staleness ≤60s    | T25           |

## SC-07 — Admin khóa user/điều tiết khóa

| Bước | Actor                             | Rule/data/state                       | Component/API                    | Kết quả/nhánh lỗi                     | Test/evidence   |
| ---- | --------------------------------- | ------------------------------------- | -------------------------------- | ------------------------------------- | --------------- |
| 1    | Admin                             | privileged mutation + CSRF            | `PATCH /admin/users/{id}`        | LOCKED/role change + audit            | T22–T24         |
| 2    | Locked user                       | status checked each protected request | Auth policy                      | Session denied/revoked                | T23             |
| 3    | Admin                             | moderation only                       | `/admin/courses/{id}/moderation` | SUSPENDED/ARCHIVED + cache invalidate | T25             |
| Alt  | Existing signed URL               | valid until short TTL                 | Storage                          | Known bounded revocation delay        | TECH-03         |
| Alt  | Admin requests private submission | no default content privilege          | Policy                           | Denied absent explicit policy         | Security review |

## SC-08 — Tutor tùy chọn

| Bước | Actor                      | Rule/data/state                       | Component/API   | Kết quả/nhánh lỗi               | Test/evidence |
| ---- | -------------------------- | ------------------------------------- | --------------- | ------------------------------- | ------------- |
| 1    | User                       | feature flag + current course ACL     | Tutor API       | Authorized request              | T27           |
| 2    | Retriever                  | courseId + approved READY doc version | Vector store    | Scoped chunks only              | T27           |
| 3    | Provider                   | retrieved text is untrusted data      | Prompt boundary | Vietnamese answer + citations   | T28           |
| Alt  | No evidence/revoked source | retrieval empty/filtered              | Tutor           | Abstain                         | T26           |
| Alt  | Provider unavailable       | adapter failure                       | Tutor           | 503/unavailable; LMS unaffected | Contract test |

## State machines

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PUBLISHED: publish [valid + required READY]
  PUBLISHED --> ARCHIVED: owner/admin archive
  PUBLISHED --> SUSPENDED: admin moderation
  SUSPENDED --> PUBLISHED: admin restore
  ARCHIVED --> [*]
```

```mermaid
stateDiagram-v2
  [*] --> QUARANTINED
  QUARANTINED --> PROCESSING: complete verified
  PROCESSING --> READY: validation succeeds
  PROCESSING --> FAILED: validation/scan fails
```

```mermaid
stateDiagram-v2
  [*] --> IN_PROGRESS
  IN_PROGRESS --> SUBMITTED: submit before deadline
  IN_PROGRESS --> EXPIRED: deadline finalizer
  SUBMITTED --> [*]
  EXPIRED --> [*]
```

## Sequence: quiz race

```mermaid
sequenceDiagram
  participant C as Client(s)
  participant A as API
  participant D as PostgreSQL
  C->>A: answer save / submit (concurrent)
  A->>D: BEGIN + lock QuizAttempt
  D-->>A: current state/deadline
  alt save wins while IN_PROGRESS
    A->>D: upsert answer if version newer
    A->>D: COMMIT
  else submit/expire wins
    A->>D: finalize score + outbox, state guard
    A->>D: COMMIT
  end
  A-->>C: confirmed version/result or 409/422
```

## Activity: hành trình học

```mermaid
flowchart TD
  A[Đăng nhập] --> B[Catalog]
  B --> C{Course Published?}
  C -- Có --> D[Enroll transaction]
  C -- Không --> X[Không cho enroll]
  D --> E[Playback ACL]
  E --> F[Browser tải media trực tiếp]
  F --> G[Gửi progress events]
  G --> H{Đạt completion rule?}
  H -- Chưa --> F
  H -- Có --> I[Cập nhật progress monotonic]
```

Mermaid source đã review bằng mắt; render/visual QA: **NOT_RUN**.
