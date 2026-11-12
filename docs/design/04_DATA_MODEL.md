# P4 — Mô hình dữ liệu và transaction

Trạng thái: **REVIEWED design TO-BE**. AS-IS Prisma ngày 21/10/2026 chỉ có `User`; chưa áp dụng mô hình dưới đây.

## ERD logic

```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o{ COURSE : owns
  COURSE ||--o{ MODULE : contains
  MODULE ||--o{ LESSON : contains
  LESSON ||--o{ LESSON_VERSION : versions
  MEDIA_ASSET ||--o{ LESSON_VERSION : supplies
  USER ||--o{ ENROLLMENT : enrolls
  COURSE ||--o{ ENROLLMENT : receives
  ENROLLMENT ||--o{ LESSON_PROGRESS : tracks
  LESSON ||--o{ LESSON_PROGRESS : measured
  QUIZ ||--o{ QUIZ_VERSION : versions
  QUIZ_VERSION ||--o{ QUESTION : contains
  QUESTION ||--o{ OPTION : offers
  USER ||--o{ QUIZ_ATTEMPT : takes
  QUIZ_VERSION ||--o{ QUIZ_ATTEMPT : snapshots
  QUIZ_ATTEMPT ||--o{ ATTEMPT_ANSWER : saves
  ASSIGNMENT ||--o{ SUBMISSION : receives
  SUBMISSION ||--o{ SUBMISSION_REVISION : versions
  SUBMISSION_REVISION ||--o| GRADE : graded
  USER ||--o{ NOTIFICATION : receives
  OUTBOX_EVENT ||--o{ NOTIFICATION : causes
```

## Data dictionary cốt lõi

Mọi ID là UUID; thời gian là `timestamptz` UTC. Các cột audit phổ biến `created_at`, `updated_at` được thêm khi phù hợp.

| Entity             | Trường/ràng buộc chính                                                                             | Index/retention                                    |
| ------------------ | -------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| User               | email normalized unique; password_hash; role; status                                               | email; không xóa cứng khi có học tập               |
| Session            | id_hash PK; user_id FK; expires_at; revoked_at; csrf_hash                                          | user/expires; dọn session hết hạn                  |
| Course             | slug unique; owner_id; status; structure_version                                                   | status/created, owner/status                       |
| Module             | course_id, position unique                                                                         | course/position                                    |
| Lesson             | module_id, position unique; type; required; active_version_id                                      | module/position                                    |
| LessonVersion      | lesson_id, version unique; media_asset_id; duration                                                | Immutable sau publish                              |
| MediaAsset         | owner/course; object_key unique; kind,size,mime,checksum,status                                    | status/created; orphan cleanup sau 24h theo policy |
| Enrollment         | user_id+course_id unique; structure_version; required_lesson_ids snapshot; status                  | course/status, user/status                         |
| LessonProgress     | enrollment_id+lesson_id unique; intervals JSON; resume_position; resume_seq; version; completed_at | enrollment                                         |
| ProgressEvent      | event_id unique; enrollment/lesson/session; seq; payload; received_at                              | enrollment/lesson/received                         |
| Quiz/QuizVersion   | course/lesson; version; duration,max_attempts,pass_score,closes_at                                 | Published version immutable                        |
| Question/Option    | quiz_version; stable question id/position; option text; is_correct server-only                     | version/position                                   |
| QuizAttempt        | user,quiz,version,attempt_no unique; status,times,score                                            | partial unique active(user,quiz); user/quiz        |
| AttemptAnswer      | attempt+question unique; option; version;saved_at                                                  | attempt                                            |
| Assignment         | course; title; due_at; max_score=100                                                               | course/due                                         |
| Submission         | assignment+user unique                                                                             | assignment                                         |
| SubmissionRevision | submission+revision unique; media_asset; submitted_at                                              | submission/latest                                  |
| Grade              | submission_revision unique; grader; score CHECK 0..100; feedback not blank                         | graded_at                                          |
| Notification       | user,event,type unique; payload; read_at                                                           | user/read/created                                  |
| OutboxEvent        | type,aggregate,payload,occurred,published,attempts,last_error                                      | unpublished/occurred                               |
| AuditLog           | actor,action,resource,request_id,occurred,metadata sanitized                                       | actor/time, resource/time; append-only             |
| IdempotencyRecord  | actor,route,key unique; request_hash,response_ref,status,expires                                   | expires cleanup                                    |

## State constraints

- `Course.status`: DRAFT/PUBLISHED/ARCHIVED/SUSPENDED.
- `Enrollment.status`: ACTIVE/REVOKED.
- `MediaAsset.status`: QUARANTINED/PROCESSING/READY/FAILED.
- `QuizAttempt.status`: IN_PROGRESS/SUBMITTED/EXPIRED; score 0..100 khi final.
- Một partial unique index bảo đảm một IN_PROGRESS/user/quiz. Raw migration phải được integration-test.
- `Option.is_correct` không xuất qua Student projection/contracts.

## Transaction specifications

| Operation       | Boundary/locking                             | Guards                                                      | Success/conflict                                                      |
| --------------- | -------------------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- |
| Enroll          | transaction + unique(user,course)            | course PUBLISHED, Student active                            | Insert snapshot+outbox; unique race reread same row                   |
| Start attempt   | transaction, lock quiz/user attempt set      | enrollment active, opens/closes, count < max                | Create next attempt; partial unique race returns existing/409         |
| Save answer     | lock/read attempt; optimistic answer version | owner, IN_PROGRESS, now < deadline, option belongs question | Upsert newer version; stale/late 409/422                              |
| Submit/expire   | lock attempt `FOR UPDATE`                    | final state idempotent; deadline rule                       | Compute server score + state + one outbox; repeats return same result |
| Grade revision  | transaction + expected latest revision       | owner instructor, revision current, score/feedback valid    | Grade + outbox; stale latest 409                                      |
| Outbox dispatch | batch lock skip locked                       | unpublished                                                 | At-least-once publish; replay safe via consumer unique                |

## Data privacy và retention

Không log password/session token/signed URL/answer cá nhân/submission content. Audit giữ metadata tối thiểu. Bài nộp/grade không tự xóa trong MVP. Chính sách retention production, quyền xóa dữ liệu và backup duration là A-08 OPEN, cần chốt trước I7.
