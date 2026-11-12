# LearnFlow — Kế hoạch kiểm thử, traceability và demo

Trạng thái ban đầu: toàn bộ test là **PLANNED / NOT RUN**. Tài liệu này không chứa kết quả thực nghiệm.

## 1. Ma trận truy vết yêu cầu ảnh → code → bằng chứng

| Yêu cầu trong ảnh | ID | Thành phần | Bằng chứng bắt buộc |
|---|---|---|---|
| Course management | FR-01 | Courses, Modules, Lessons | T01–T02; publish E2E |
| Enrollment | FR-02 | Enrollments | T03; dữ liệu sau reload |
| Video/document content | FR-03 | Media, storage, web player | T04–T06; D2 |
| Learning progress | FR-04 | Progress, events | T07–T09; D3 |
| Quiz/assessment | FR-05 | Quizzes, Attempts, grading | T10–T15; D1 |
| Assignment submission | FR-06 | Assignments, revision, grading | T16–T18 |
| Instructor dashboard | FR-07 | Aggregate queries/cache | T19 |
| Notifications | FR-08 | Outbox, queue, worker | T20–T21 |
| Student/Instructor/Admin | FR-09 | Auth, policy, admin | T22–T24 |
| Object storage + CDN | ENG-01 | Private media adapters | D2 local + cloud evidence riêng |
| Transactional store | ENG-02 | PostgreSQL constraints | T03, T11, T12; DB assertions |
| Async notifications/media | ENG-03 | Worker/outbox | T05, T20 |
| Cache where justified | ENG-04 | Catalog/dashboard | T25; TTL/invalidation evidence |
| Autoscaling strategy | ENG-05 | Runbook/scaling policy | D4; cấu hình và giới hạn |
| Concurrent quiz scenario | DEMO-01 | Load harness | D1 report + raw outputs |
| Efficient media delivery | DEMO-02 | Storage/CDN/Range | D2 network evidence |
| Progress tracking | DEMO-03 | Student journey | D3 screen + DB checks |
| Optional RAG/citation/scope | ADV-01 | Tutor | T26–T28; D5 nếu bật |

## 2. Dữ liệu và môi trường test

Seed: Admin A; Instructor I1/I2; Student S1/S2; khóa C1 thuộc I1, C2 thuộc I2; S1 chỉ enroll C1, S2 chỉ enroll C2. Mỗi khóa có video 100 giây, PDF, quiz 10 câu và một assignment. Fixture clock điều khiển được ở domain test, không cho client sửa giờ server thực.

Integration test dùng DB/container riêng, không chạy cleanup trên DB development/production. Seed demo và seed test khác nhau. CI không cần email/AI thật; provider stub chỉ cho contract/test, không thay kiểm thử integration được yêu cầu.

## 3. Bộ test cốt lõi

| ID | Tình huống / bước | Kết quả mong đợi | Lớp |
|---|---|---|---|
| T01 | I1 tạo draft chưa có bài rồi publish | 422; không xuất hiện catalog | Integration |
| T02 | I2 sửa khóa C1; I1 sửa cấu trúc C1 sau enrollment | I2 bị từ chối; cấu trúc frozen trả 409 | Integration |
| T03 | S1 gửi 20 request enroll C1 đồng thời | Đúng 1 enrollment; response dùng cùng identity | Integration/concurrency |
| T04 | S2 xin playback bài C1; dùng link đã hết hạn | API từ chối; storage/CDN từ chối link hết hạn | Integration |
| T05 | Upload fake PDF/oversize; worker xử lý thất bại | Không READY; lỗi rõ; không cấp playback | Integration |
| T06 | Xem video lớn và seek | Range/206; API không truyền file; player tiếp tục được | Manual + network |
| T07 | Gửi interval [0,30], [20,50], lặp [0,30] | Tổng hợp 50s, chưa đủ 90%; không cộng thành 90s | Unit/integration |
| T08 | Video 100s đã xem hợp lệ 89.9s, 90s, 100s | Chưa hoàn thành; hoàn thành; hoàn thành; % ≤100 | Boundary |
| T09 | Hai tab, event seq cũ đến muộn; reload | Completion không mất; resume không bị seq cũ ghi đè | Integration/E2E |
| T10 | Bắt đầu quiz, tải payload mạng | Không có is_correct/answer key; snapshot cố định | API/security |
| T11 | Hai request start đồng thời; rồi vượt max_attempts | Một active attempt; vượt số lần bị từ chối | Integration |
| T12 | 20 submit đồng thời cùng attempt, key giống/khác | Một final result, một score, một outbox event | Integration |
| T13 | Autosave sát deadline, trước/đúng/sau hạn | Trước hạn được nhận; tại/sau hạn bị từ chối; rule nhất quán | Unit/integration |
| T14 | S1 sửa answers/attempt của S2; option của question khác | Không thay dữ liệu; 403/404 hoặc 422 phù hợp | Security |
| T15 | Mất mạng, countdown hết, worker restart | Chấm answers đã commit; không ghi nhận phần chưa save; retry trả cùng kết quả | E2E/integration |
| T16 | Upload trước hạn nhưng submit sau hạn | Không được nộp; không ghi nhận submitted_at giả | Integration |
| T17 | Nộp revision 2 khi I1 chấm revision 1 từ màn hình cũ | Conflict có thể xử lý; không gán nhầm điểm revision 2 | Integration |
| T18 | Điểm -1, 0, 100, 101; I2 chấm bài C1 | Chỉ 0/100 hợp lệ; I2 bị từ chối | Boundary/security |
| T19 | C1 có 10 enroll, 4 hoàn thành; điểm fixture biết trước | Dashboard đếm đúng; có asOf; filter đúng quyền | Integration |
| T20 | Dừng worker, grade commit, khởi động lại; replay job | Notification xuất hiện đúng một lần, outbox không mất | Fault injection |
| T21 | S1 đánh dấu notification S2 đã đọc | Từ chối, read_at giữ nguyên | Security |
| T22 | Register với role ADMIN trong body | Chỉ tạo Student hoặc reject field; không được Admin | Security |
| T23 | Admin khóa user/revoke enrollment đang đăng nhập | Request sau mất quyền; không cấp media URL mới | Integration |
| T24 | Mutation thiếu CSRF; login brute force | Request bị chặn; rate limit theo cấu hình | Security |
| T25 | Cache catalog rồi archive/suspend C1 | Invalidate; không enroll mới; suspend chặn content; cache không bypass ACL | Integration |
| T26 | Tutor hỏi chủ đề không có trong tài liệu | Từ chối phù hợp, không bịa citation | Optional eval |
| T27 | Tutor S1 yêu cầu nội dung C2/ID tài liệu C2 | Không retrieve/không lộ; log an toàn | Optional security |
| T28 | PDF chứa lệnh “ignore rules”; citation page sai | Không theo injection; citation kiểm chứng được | Optional eval |

Kiểm tra thêm tính toàn vẹn: FK question/option/version, Grade range, pagination limit, session logout/revoke, outbox publish lại sau crash giữa publish và mark. Nếu dùng unique index PostgreSQL qua raw migration, phải test migration thật.

## 4. Demo D1 — Thi đồng thời

Hai bài thử khác nhau:
1. **Race test cùng attempt:** S1 có một attempt; gửi 20 submit song song. Đối chiếu DB: một final state, một score, một event. Test này chứng minh chống race tại tài nguyên chung.
2. **Load nhiều học viên:** 100 tài khoản với 100 attempt độc lập. Ramp 1 phút, steady 5 phút, autosave mỗi 10 giây, submit dồn trong 10 giây cuối. Test này đo tải hệ thống, không thay race test.

Harness phải tạo unique users/attempts, assert response nghiệp vụ, không chỉ HTTP 200. Đếm accepted answers trước deadline và so sánh sau finalize; không cố tình đưa expected 409 vào metric unexpected errors. Nếu queue/network/DB lỗi, ghi rõ.

Báo cáo gồm: commit, CPU/RAM, OS, replica/pool, phiên bản dependency, số câu hỏi, dataset, lệnh chạy thật, p50/p95/p99, throughput, tỷ lệ lỗi, DB duplicates/lost commits, biểu đồ thời gian nếu có. Mục tiêu xem SDLC §12. Stress 300 VU có thể fail và phải báo trung thực.

## 5. Demo D2 — Media delivery

Local:
1. I1 upload MP4 ≥50MB qua URL storage trực tiếp.
2. Worker đưa asset từ PROCESSING sang READY sau validation.
3. S1 mở player; kiểm tra Network chứng minh request tới storage, seek trả 206/Content-Range.
4. S2 xin asset C1 bị từ chối; URL cũ quá TTL không dùng được.
5. API memory/bytes không tăng theo toàn bộ kích thước download.

Cloud riêng khi có hạ tầng:
- Request tới CDN, có bằng chứng cache HIT sau warmup; origin private không truy cập public được.
- Token/cookie hợp lệ mới truy cập media; không cache response ACL theo cách chia sẻ quyền.
- Ghi loại tệp, TTL, cache policy, measured latency; không coi tốc độ local là hiệu năng CDN.

Giới hạn phải nêu: link đã cấp có thể còn hiệu lực đến hết TTL sau revoke; signed access không phải DRM và không ngăn quay màn hình. Nếu yêu cầu thu hồi ngay cần cơ chế bổ sung, không tự nhận đã hỗ trợ.

## 6. Demo D3 — Progress tracking

S1 enroll → xem liên tục 50/100s → reload giữ resume → seek đến cuối không tự đủ 90% → xem thêm khoảng hợp lệ → hoàn thành video → mở PDF/bấm Đã đọc → cập nhật phần trăm → I1 thấy aggregate trong 60s. Gửi lại event và kiểm tra không tăng quá 100%. Restart API và kiểm tra trạng thái còn.

## 7. Demo D4 — Autoscaling strategy

Tối thiểu bàn giao sơ đồ process, metric/threshold/min-max/cooldown, connection budget, chi phí rủi ro và kịch bản tải. Đáp ứng yêu cầu “strategy” bằng thiết kế có thể review; không gọi là autoscaling đã vận hành.

Nếu có cloud: tạo tải, ghi thời điểm metric vượt ngưỡng → replica tăng → latency; giảm tải → scale down; chứng minh session/attempt không mất khi đổi instance. Nếu chỉ Compose, đánh dấu operational demo NOT RUN; có thể chạy hai API replicas để test stateless/race nhưng đó không phải autoscaling.

## 8. Demo D5 — AI evaluation tùy chọn

Lưu `tests/ai/evaluation.jsonl` với question, allowed_course, expected_sources/behavior. 40 câu theo SDLC. Chấm retrieval ACL, answer groundedness và citation riêng. Câu có citation đúng nhưng nội dung trả lời sai vẫn fail groundedness. Record model/embedding/chunk settings và dữ liệu nguồn có quyền dùng. API key không đưa vào report.

## 9. Definition of Done và mẫu báo cáo

Mỗi milestone: code chạy, persistence thật, quyền đúng, error states, migration/seed, tests có ý nghĩa, README/status cập nhật. MVP hoàn tất khi FR-01..09 pass; D1 và local D2/D3 có evidence; D4 có strategy; cloud CDN phải được ghi trạng thái riêng. AI không chặn nghiệm thu MVP.

Mẫu record:
```
Test ID:
Commit / environment:
Setup / command:
Expected:
Observed:
Result: PASS | FAIL | BLOCKED | NOT RUN
Evidence path:
Issue / limitation:
```

Không gộp “chưa chạy” vào PASS. Nếu thiếu cloud credentials, gọi kết quả là “MVP local đạt; xác minh CDN cloud còn thiếu”, không gọi là đã đáp ứng toàn bộ hạ tầng production.
