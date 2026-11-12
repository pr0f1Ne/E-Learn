# P6 — Test strategy và RTM

Trạng thái: **REVIEWED design**. T01–T28 đều PLANNED/NOT_RUN trừ unit contract nền I0 không ánh xạ FR.

## Chiến lược

| Lớp                     | Mục tiêu/oracle                                                                         | Môi trường                           |
| ----------------------- | --------------------------------------------------------------------------------------- | ------------------------------------ |
| Unit                    | Progress union/completion, deadline/score, policy pure functions                        | Deterministic clock, không DB        |
| Integration             | Constraint/transaction/ACL/outbox/storage semantics                                     | PostgreSQL/Redis/MinIO isolated thật |
| API security            | Role + same-role wrong-owner IDOR, CSRF, rate, key leakage                              | Seed I1/I2/S1/S2, 2 course           |
| E2E                     | Instructor publish → Student enroll/learn/quiz/submit → Instructor grade → notification | Browser + full local stack           |
| Load/race               | Shared-attempt invariant và independent-user latency                                    | TECH-01 riêng TECH-02; DB assertions |
| Usability/accessibility | Keyboard/focus/errors/mobile/autosave understanding                                     | 360px/desktop, manual + automated    |
| Fault injection         | DB/Redis/worker restart/replay                                                          | Isolated test environment            |

Pass yêu cầu HTTP response đúng **và** DB/final state/outbox count đúng. Expected conflict không tính unexpected error. Suite rỗng là NOT_RUN.

## RTM

| Requirement | Scenario/UC   | Data/API/UX                             | Backlog   | Tests               | Evidence hiện tại |
| ----------- | ------------- | --------------------------------------- | --------- | ------------------- | ----------------- |
| FR-01       | UC-01/SC-01   | Course/Module/Lesson; course workspace  | I2-C      | T01–T02             | NOT_RUN           |
| FR-02       | UC-02/SC-02   | Enrollment; enroll/My learning          | I2-C      | T03                 | NOT_RUN           |
| FR-03       | UC-03/SC-03   | MediaAsset; upload/playback/player      | I3-M      | T04–T06             | NOT_RUN           |
| FR-04       | UC-03/SC-03   | ProgressEvent/LessonProgress; lesson UI | I3-M      | T07–T09             | NOT_RUN           |
| FR-05       | UC-04/SC-04   | QuizAttempt/Answer; attempt UI          | I4-Q      | T10–T15, TECH-01/02 | NOT_RUN           |
| FR-06       | UC-05/SC-05   | SubmissionRevision/Grade; assignment UI | I5-X      | T16–T18             | NOT_RUN           |
| FR-07       | UC-06/SC-06   | aggregate/cache; dashboard              | I5-X      | T19/T25             | NOT_RUN           |
| FR-08       | UC-07/SC-06   | Outbox/Notification; notification UI    | I5-X      | T20–T21             | NOT_RUN           |
| FR-09       | UC-08/SC-07   | User/Session/Audit; auth/admin          | I1-A      | T22–T24             | NOT_RUN           |
| ENG-01      | SC-03/TECH-03 | Private storage/CDN separation          | I3-M/I7-R | T04–T06/D2          | NOT_RUN           |
| ENG-02      | SC-02/04      | PostgreSQL constraints/transactions     | I2-C/I4-Q | T03/T11/T12         | NOT_RUN           |
| ENG-03      | SC-01/05/06   | Worker/outbox                           | I3-M/I5-X | T05/T20             | NOT_RUN           |
| ENG-04      | SC-06         | Catalog/dashboard cache                 | I5-X      | T25                 | NOT_RUN           |
| ENG-05      | TECH-02/04    | Scale/readiness strategy                | I6-V/I7-R | D1/D4               | NOT_RUN           |
| ADV-01      | UC-09/SC-08   | AI document/chunk/tutor API             | I8-AI     | T26–T28/D5          | NOT_RUN           |

## Test data và boundaries

Seed test: Admin A; Instructor I1/I2; Student S1/S2; C1 thuộc I1/S1 enrolled, C2 thuộc I2/S2 enrolled. Mỗi course có video 100s, PDF, quiz 10 câu, assignment. Seed test tách development, cleanup chỉ DB test.

- Progress: 89.9/90/100 giây; overlapping/duplicate/out-of-order; seq cũ; two tabs.
- Quiz: trước/đúng/sau deadline; attempt max−1/max/max+1; same/different idempotency key; save vs submit/expire.
- Grade: −1/0/100/101; revision N vs N+1; empty feedback.
- Upload: 0/max/max+1 bytes, fake MIME/magic, executable/ZIP không giải nén.
- Pagination: 0/1/max/max+1; invalid UUID; hidden resource returns policy-consistent 404/403.

## TECH scenarios

- TECH-01: 20 concurrent submits cùng attempt, keys giống và khác; oracle một final state, score, outbox.
- TECH-02: 100 unique users/attempts, ramp 1 phút, steady 5 phút, autosave 10 giây, submit 10 giây cuối; record p50/p95/p99/error/DB loss.
- TECH-03: direct upload/download, 206 Range, expired URL, private origin; cloud HIT/token evidence tách riêng.
- TECH-04: stop worker/Redis/DB, verify readiness/recovery; không trả business success khi DB commit thất bại.

## Evidence record

Mỗi report ghi commit (nếu repo Git), OS/CPU/RAM, service versions/replicas/pool, dataset, exact command, expected/observed, result PASS/FAIL/BLOCKED/NOT_RUN và raw output path. Target performance không phải capacity đã chứng minh.
