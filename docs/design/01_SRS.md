# P1 — Software Requirements Specification

Trạng thái: **REVIEWED** ngày 21/10/2026.

## Mục tiêu và phạm vi

Mục tiêu sản phẩm là cho phép Student đăng ký khóa, học video/PDF, theo dõi tiến độ, làm quiz, nộp bài và nhận phản hồi; Instructor soạn nội dung, đánh giá và theo dõi lớp; Administrator quản trị danh tính và điều tiết khóa. Mục tiêu đồ án là chứng minh thiết kế có phân quyền, dữ liệu giao dịch, media riêng tư, xử lý bất đồng bộ và tải thi đồng thời.

Ngoài MVP: thanh toán, livestream, chứng chỉ, marketplace, proctoring, mobile native và multi-tenancy. AI tutor là ADV-01, chỉ thực hiện sau MVP.

## Stakeholder và glossary

| Thuật ngữ                | Nghĩa                                                                 |
| ------------------------ | --------------------------------------------------------------------- |
| Student                  | Người học; chỉ truy cập dữ liệu cá nhân và khóa đang được phép        |
| Instructor               | Chủ khóa; soạn nội dung và chấm bài của khóa sở hữu                   |
| Administrator            | Quản trị user/role, khóa user, điều tiết course và xem audit metadata |
| Required lesson snapshot | Tập bài bắt buộc/structure version được khóa tại enrollment           |
| READY asset              | Tệp đã xác minh metadata và pipeline xử lý cho phép dùng              |
| Finalize                 | Chuyển attempt sang SUBMITTED/EXPIRED và chấm đúng một lần            |
| Outbox                   | Sự kiện commit cùng business transaction để worker phát lại an toàn   |

## Yêu cầu chức năng

| ID     | Actor/tiền điều kiện               | Quy tắc và kết quả                                                                                         | Lỗi/acceptance                                                      | Priority |
| ------ | ---------------------------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | -------- |
| FR-01  | Instructor owner; Admin moderation | Draft → Published → Archived/Suspended; publish cần mô tả và ≥1 required lesson READY                      | Non-owner 403/404; structure frozen trả 409; T01–T02                | Must     |
| FR-02  | Student; course Published          | Enrollment unique/idempotent, lưu DB và snapshot structure                                                 | Concurrent enroll một row; archive/draft/suspend bị chặn; T03       | Must     |
| FR-03  | Student enrolled active            | Cấp signed URL ngắn hạn sau ACL; MP4 Range/PDF private                                                     | Cross-course/expired URL bị chặn; T04–T06                           | Must     |
| FR-04  | Student enrolled                   | Dedup event, union watched intervals, resume bằng seq/version, completion monotonic                        | Seek/duplicate/two tabs không tăng sai; T07–T09                     | Must     |
| FR-05  | Student enrolled; quiz Published   | Snapshot immutable; một active attempt; deadline server; autosave version; finalize/chấm server idempotent | Không lộ key; late answer reject; race một result/outbox; T10–T15   | Must     |
| FR-06  | Student/owner Instructor           | Revision immutable; submit file READY trước deadline; grade revision cụ thể 0–100 + feedback               | Late/unready/non-owner/old revision conflict; T16–T18               | Must     |
| FR-07  | Owner Instructor                   | Aggregate DB có `asOf`, filter và empty state                                                              | Non-owner bị chặn; số liệu khớp fixture; T19                        | Must     |
| FR-08  | Mọi role, recipient                | Enrollment/quiz/grade event → outbox → notification; mark read chỉ recipient                               | Retry không trùng/mất; T20–T21                                      | Must     |
| FR-09  | Public/User/Admin                  | Register luôn Student; server session/cookie; logout/revoke; Admin role/lock có audit                      | Body role không nâng quyền; CSRF/rate limit/session expiry; T22–T24 | Must     |
| ADV-01 | Người có ACL course                | RAG chỉ nguồn approved, citation document/version/page; abstain                                            | Cross-course/injection/provider failure an toàn; T26–T28            | Could    |

## Ma trận quyền

| Hành động                      | Student             | Instructor      | Admin                       |
| ------------------------------ | ------------------- | --------------- | --------------------------- |
| Catalog Published              | Có                  | Có              | Có                          |
| Enroll/học/quiz/nộp bài        | Enrollment của mình | Không trong MVP | Không trong MVP             |
| Soạn course/content/assessment | Không               | Course sở hữu   | Moderation, không soạn thay |
| Xem/chấm submission            | Của mình            | Course sở hữu   | Không mặc định đọc/chấm     |
| Dashboard                      | Cá nhân             | Course sở hữu   | Tổng quan metadata          |
| User/role/lock                 | Hồ sơ mình          | Hồ sơ mình      | Có, audit bắt buộc          |
| Notification                   | Của mình            | Của mình        | Của mình                    |

Mọi route protected kiểm tra session + role + ownership/enrollment; UI visibility không thay server authorization.

## Business rules chủ chốt

- Video complete khi union interval hợp lệ ≥90% duration; PDF complete sau khi đã mở và bấm “Đã đọc”. Progress = completed required lessons / required snapshot, làm tròn 1 chữ số.
- Quiz deadline là `min(startedAt + duration, closesAt)` theo UTC. Chỉ answer commit trước deadline được chấm. Reveal đáp án sau khi hết attempts hoặc closesAt, điều kiện đến trước.
- Assignment upload trước deadline chưa phải submit; thao tác submit với READY asset phải commit trước deadline. Revision mới không đổi grade cũ; grader phải tải revision mới khi conflict.
- Archive chặn enrollment mới nhưng enrollment active tiếp tục học. Suspend chặn content/quiz/AI cho Student. Signed URL đã cấp có thể sống đến TTL.
- Outbox và business state cùng transaction; queue at-least-once, consumer dedup bằng unique business key.

## NFR và trạng thái đo

| ID                   | Target thiết kế                                                            | Phương pháp                  | Trạng thái   |
| -------------------- | -------------------------------------------------------------------------- | ---------------------------- | ------------ |
| NFR-01 Security      | 0 access chéo trong bộ IDOR; CSRF/rate-limit/upload validation             | Integration/security         | NOT_MEASURED |
| NFR-02 Reliability   | 0 duplicate finalize/lost committed answer; retry không trùng notification | Race/fault injection         | NOT_MEASURED |
| NFR-03 Performance   | 100 VU: read p95 <500ms, autosave/submit p95 <1s, unexpected error <1%     | k6 với dataset/host ghi rõ   | NOT_MEASURED |
| NFR-04 Media         | MP4 ≥50MB seek 206; bytes không qua API; private URL expiry                | Network/manual/integration   | NOT_MEASURED |
| NFR-05 Accessibility | Keyboard, focus, label/error readable, responsive từ 360px                 | Automated + manual checklist | NOT_MEASURED |
| NFR-06 Observability | requestId; latency/error, pool, outbox lag, queue retry, media failures    | Metrics/log review           | NOT_MEASURED |

## User story acceptance mẫu

- US-ST-01/FR-02: Given Student đăng nhập và course Published, when gửi enroll lặp/đồng thời, then nhận cùng enrollment và DB chỉ có một row.
- US-IN-01/FR-01: Given Instructor sở hữu draft, when publish với required asset chưa READY, then API trả 422 và catalog không hiển thị course.
- US-AD-01/FR-09: Given Admin khóa user đang đăng nhập, when user gọi protected API tiếp theo, then request bị từ chối và audit có actor/action/requestId.
