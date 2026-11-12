# P5 — UX specification

Trạng thái: **REVIEWED** ngày 21/10/2026. Wireframe trong tài liệu là **PROTOTYPE — dữ liệu minh họa**, không phải bằng chứng backend hoạt động.

## Nguyên tắc

UI tiếng Việt, nền sáng, navy/teal, responsive từ 360px. Mọi thao tác có label, focus rõ, dùng được bằng keyboard và không dùng màu làm tín hiệu duy nhất. Success chỉ xuất hiện sau xác nhận server. Các màn hình protected có loading, empty, error, forbidden và retry phù hợp.

## Sitemap theo role

```mermaid
flowchart TD
  PUB[Public] --> CAT[/courses]
  PUB --> LOGIN[/login, /register]
  CAT --> DETAIL[/courses/:slug]
  ST[Student] --> MY[/my-learning]
  ST --> LEARN[/learn/:courseId/:lessonId]
  ST --> QUIZ[/quizzes/:quizId/attempts/:attemptId]
  ST --> ASG[/assignments/:id]
  IN[Instructor] --> IH[/instructor]
  IH --> IC[/instructor/courses/:id]
  AD[Admin] --> ADMIN[/admin]
  ST --> N[/notifications]
  IN --> N
  AD --> N
```

## Screen inventory và API mapping

| Màn hình         | Quyền/mục đích               | Dữ liệu/API chính                                 | Actions/validation                                 | States và mobile                                                 |
| ---------------- | ---------------------------- | ------------------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------- |
| Login/Register   | Public; tạo session/Student  | `/auth/login`, `/auth/register`, `/auth/me`       | Email/password; không có role selector             | Inline field errors, 429; form một cột                           |
| Catalog          | Public; tìm course Published | `GET /courses`                                    | Search debounce, pagination                        | Skeleton, empty search, retry; cards một cột ở 360px             |
| Course detail    | Public/Student               | `GET /courses/{id}`, enroll route                 | Enroll/continue; double click disabled khi pending | Draft/hidden 404; archive/suspend message                        |
| My learning      | Student                      | `/me/enrollments`, progress                       | Continue next lesson                               | Empty CTA về catalog; card progress có text + bar                |
| Lesson player    | Active enrollment            | playback + progress APIs                          | Play/seek, PDF “Đã đọc”, next lesson               | Token/processing/forbidden; sidebar thành drawer                 |
| Quiz attempt     | Student owner                | attempt GET/save/submit                           | Autosave, countdown, confirm submit                | Saved/saving/failed text; offline warning; sticky bottom actions |
| Assignment       | Student                      | assignment/submission/media                       | Upload, submit/resubmit, view grade                | Due time local + UTC detail; upload/scan/conflict states         |
| Instructor home  | Instructor                   | owned courses/dashboard summaries                 | Create/open course                                 | Empty course CTA; responsive list                                |
| Course workspace | Owner Instructor             | course/modules/media/quiz/assignment/student APIs | Edit, reorder, publish, grade                      | Tabs collapse; frozen structure explains 409                     |
| Dashboard        | Owner Instructor             | `/instructor/courses/{id}/dashboard`              | Filter/status                                      | `asOf` visible; empty dataset; cached-data indicator if stale    |
| Admin            | Admin                        | admin users/course moderation/audit               | Role/lock/suspend with confirmation                | Audit result after server success; no private submission viewer  |
| Notifications    | Recipient                    | list/read                                         | Open target, mark read                             | Unread text/icon, empty, polling timestamp                       |

## Wireframe chính

```text
PROTOTYPE — dữ liệu minh họa
┌────────────────────────────────────────────────────────────┐
│ LearnFlow      Khóa học   Việc học   Thông báo   Tài khoản │
├────────────────┬───────────────────────────────────────────┤
│ Chương 1       │ Bài 2: Vòng lặp                           │
│ ✓ Bài 1        │ ┌───────────────────────────────────────┐ │
│ ▶ Bài 2        │ │            VIDEO / PDF                │ │
│ ○ Bài 3        │ └───────────────────────────────────────┘ │
│                │ Đã lưu lúc 10:15 · Tiến độ 52.4%         │
│                │ [Bài trước]                 [Bài tiếp →] │
└────────────────┴───────────────────────────────────────────┘
```

```text
PROTOTYPE — dữ liệu minh họa
Quiz: Kiểm tra chương 1                 Còn 12:34 (giờ server)
Trạng thái: Đã lưu / Đang lưu… / Lưu thất bại — Thử lại
┌────────────────────────────────────────────────────────────┐
│ Câu 3/10 · Nội dung câu hỏi                               │
│ ( ) A   (●) B   ( ) C   ( ) D                             │
└────────────────────────────────────────────────────────────┘
[Câu trước]  Câu chưa làm: 4, 7                [Nộp bài…]
```

## Hành vi quan trọng

- Countdown nhận `deadlineAt` từ server, hiển thị lệch đồng hồ nếu phát hiện; client không tự gia hạn.
- Autosave hiển thị ba trạng thái và version server xác nhận. Khi offline, giữ cảnh báo rõ rằng dữ liệu chưa lưu sẽ không được chấm.
- Submit mở dialog liệt kê câu chưa làm và save đang pending. Chỉ đóng attempt sau response final.
- Upload hiển thị upload → verifying → processing → ready/failed. Nút Submit assignment chỉ bật khi asset READY và server time trước dueAt.
- Grade conflict 409 giữ nội dung feedback trên form, yêu cầu tải revision mới trước khi chấm.
- Signed URL hết hạn kích hoạt xin URL mới; 403 chuyển forbidden state, không vòng lặp retry vô hạn.

## Accessibility/responsive checklist

- Skip link, landmark/nav/main; heading order; form label/error association; `aria-live` cho autosave/countdown quan trọng.
- Focus về heading/error sau route/action; dialog trap focus và Escape; video có chỗ transcript/caption.
- Touch target tối thiểu 44px; bảng chuyển card/scroll có nhãn ở mobile; không ẩn action bắt buộc chỉ trong hover.
- Contrast cần đo khi triển khai; manual keyboard/screen-reader smoke thuộc I6, hiện **NOT_MEASURED**.

Mermaid render/visual QA: **NOT_RUN**.
