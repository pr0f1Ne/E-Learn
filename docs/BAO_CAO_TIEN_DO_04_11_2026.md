# Báo cáo tiến độ dự án LearnFlow — 04/11/2026

## 1. So sánh với kế hoạch tuần trước

Báo cáo này đối chiếu với kế hoạch tuần 26/10–01/11/2026 trong tài liệu báo cáo trước. Các kết quả dưới đây được ghi nhận đến ngày 04/11/2026.

| Ưu tiên tuần trước | Kết quả thực hiện trong tuần này | Đánh giá |
| --- | --- | --- |
| Hoàn tất migration và xác minh môi trường | Đã đổi lệnh migration sang `prisma migrate deploy` để tránh shadow database sai thứ tự lịch sử local; migration I2–I3 và khởi tạo private storage đã chạy thành công. Docker Engine, PostgreSQL, Redis, MinIO và ClamAV đều healthy. | Hoàn thành cho môi trường local. Không reset dữ liệu local. |
| Rà soát UI Figma | Đã dùng các màn hình trong `docs/design` làm tham chiếu cho landing, auth, catalog, chi tiết khóa học, editor và player; các trạng thái loading/empty/error được giữ khi gọi API thật. | Hoàn thành một phần; chưa có QA trực quan đầy đủ trên desktop/tablet/mobile sau luồng đăng nhập. |
| I2: quản lý khóa học, chương và bài học | Đã có catalog chỉ hiển thị course PUBLISHED; Instructor tạo draft, thêm module/lesson, xác minh owner, khóa cấu trúc sau enrollment, publish validation, archive; Admin có moderation status và audit. | Hoàn thành phạm vi L2 cốt lõi. |
| UI catalog/chi tiết/đăng ký học với API | Đã có catalog, chi tiết khóa, tạo/chỉnh cấu trúc course và “Khóa học của tôi” dùng API thật. Student chỉ enroll course PUBLISHED; thao tác lặp trả enrollment hiện có. | Hoàn thành phạm vi cốt lõi. |
| T01–T03 và luồng Student–Instructor | Đã chạy integration với PostgreSQL thật: draft không vào catalog, boundary owner/khóa cấu trúc, 20 enrollment đồng thời chỉ tạo một record. | Hoàn thành; 5 integration tests gồm thêm T22–T24 của I1 đều PASS. |
| Cập nhật tài liệu/bằng chứng | Đã cập nhật trạng thái dự án và lưu kết quả smoke L2–L3, readiness, Range response và bộ kiểm tra source. | Hoàn thành. |

## 2. Phần phát sinh hoàn thành ngoài kế hoạch tuần trước

### L3 — học liệu riêng tư và tiến độ học

- Thêm `MediaAsset`, `OutboxEvent`, `LessonProgress` và `ProgressEvent` cùng migration liên quan.
- Instructor nhận signed upload URL ngắn hạn; file được upload vào vùng quarantine private. API complete kiểm tra lại metadata object trước khi chuyển trạng thái xử lý.
- Worker xử lý outbox, xác thực MIME/magic bytes/kích thước/SHA-256 và quét ClamAV. Chỉ asset sạch mới đạt `READY`; lỗi scan hoặc lỗi xác minh đạt `FAILED`.
- Playback MP4/PDF sử dụng signed URL hết hạn ngắn, chỉ cấp khi Student đã enroll, course đang PUBLISHED và asset READY. Không proxy nội dung qua API.
- Thêm player, resume/progress, chống event cũ bằng sequence, khử trùng event UUID; video hoàn tất từ 90%, PDF hoàn tất qua thao tác “Đã đọc”.

### Smoke runtime đã thực hiện

Luồng E2E local đã PASS: Instructor seed tạo course/module/PDF lesson → upload PDF → ClamAV xác nhận `READY` → gắn version → publish → Student seed enroll → nhận private playback URL → gửi PDF progress. Khóa học đạt 100% khi hoàn thành bài bắt buộc.

- Signed playback URL phản hồi Range HTTP 206 (`bytes 0-31/218`).
- `/api/v1/health/ready` phản hồi HTTP 200, với PostgreSQL, Redis và storage đều `up`.
- Đã sửa lỗi DI tại runtime trong các controller/service ESM và parser phản hồi ClamAV kết thúc NUL.

## 3. Kết quả kiểm thử

| Kiểm tra | Kết quả |
| --- | --- |
| `pnpm test` | PASS — 8 files / 15 tests |
| `pnpm test:integration` | PASS — 2 files / 5 tests (T22–T24, T01–T03) |
| `pnpm lint` | PASS |
| `pnpm typecheck` | PASS |
| `pnpm build` | PASS |
| Migration, private bucket, health readiness | PASS trên môi trường Docker local |
| Upload → scan → READY → playback → progress | PASS trên môi trường Docker local |

## 4. Công việc chưa hoàn thành

- Chưa triển khai I4: quiz/đánh giá.
- Chưa triển khai I5: assignment, chấm bài, dashboard dữ liệu nghiệp vụ đầy đủ và notification.
- Chưa thực hiện browser QA authenticated đầy đủ ở desktop, tablet và mobile.
- Chưa kiểm thử file MP4 50 MB, signed URL sau khi hết hạn, hoặc toàn bộ test T04–T09.
- Chưa có E2E test tự động toàn hệ thống, load test, CI hay môi trường staging/production/CDN thực tế.

## 5. Vấn đề phát sinh và nội dung cần trao đổi

1. **Lịch sử migration local:** `migrate dev` dùng shadow database có thể gặp thứ tự migration cũ; lệnh chuẩn hiện tại là `pnpm db:migrate` (dùng `prisma migrate deploy`). Cần thống nhất đây là quy trình local chung để tránh reset dữ liệu không cần thiết.
2. **Login rate limit:** hiện giới hạn theo bộ nhớ của một API instance; cần chuyển sang Redis trước khi chạy nhiều API instance hoặc staging.
3. **Phạm vi demo:** cần chốt với thầy mức nghiệm thu của I4–I5, có cần staging/cloud/CDN thực hay chỉ demo local Docker, để ước lượng hạ tầng và thời gian.
4. **UI Figma:** thiết kế đã được tham chiếu khi làm UI, nhưng cần chốt ưu tiên màn hình và thực hiện QA responsive trước khi coi là khớp hoàn toàn với Figma.

## 6. Công việc tiếp theo

### Ưu tiên 1 — Chốt chất lượng L2–L3

1. Thực hiện QA giao diện cho luồng đăng nhập theo ba vai trò ở desktop, tablet và mobile: catalog, tạo/sửa course, enrollment, My Learning và lesson player.
2. Kiểm tra các trạng thái thực tế: loading, empty, lỗi API, không đủ quyền, asset đang quét và asset scan thất bại.
3. Kiểm thử media: MP4 đến giới hạn cho phép, PDF, URL playback sau khi hết hạn, request Range và chặn truy cập khi chưa enrollment.
4. Hoàn thiện test T04–T09 và E2E tự động cho luồng Instructor upload/publish → Student enroll/learn/progress.

**Kết quả cần đạt:** L2–L3 có bằng chứng QA, test tự động PASS và không còn lỗi chặn demo local.

### Ưu tiên 2 — Triển khai I4: Quiz và đánh giá

1. Chốt mô hình quiz: câu hỏi, lựa chọn, đáp án, điểm đạt, attempt và trạng thái nộp bài.
2. Xây migration, API và kiểm tra quyền: chỉ Student đã enrollment được làm quiz; Instructor chỉ quản lý quiz thuộc course của mình.
3. Tạo giao diện tạo quiz cho Instructor và giao diện làm/nộp/xem kết quả cho Student theo UI hiện có.
4. Bổ sung unit, integration và smoke test cho chấm điểm, attempt lặp, quyền sở hữu và cập nhật tiến độ học.

**Kết quả cần đạt:** Một quiz trắc nghiệm có thể được tạo, xuất bản cùng course, làm bài và chấm điểm bằng dữ liệu thật.

### Ưu tiên 3 — Phân tích và bắt đầu I5

1. Chốt phạm vi assignment, tệp nộp, grading, dashboard và notification với thầy trước khi mở rộng schema.
2. Ưu tiên assignment và submission trước; dashboard chỉ tổng hợp từ dữ liệu nghiệp vụ thật, không dùng số liệu minh họa.
3. Xác định kênh notification phù hợp cho MVP (in-app/email) và chính sách gửi lại.

**Kết quả cần đạt:** Có backlog I5 được chốt, thứ tự triển khai và tiêu chí nghiệm thu rõ ràng.

### Ưu tiên 4 — Củng cố vận hành và demo

1. Chuyển login rate limit từ bộ nhớ sang Redis trước khi chạy nhiều API instance.
2. Bổ sung CI chạy lint, typecheck, unit test, integration test và build.
3. Viết kịch bản demo local: Docker, migration, seed, khởi động ứng dụng và tài khoản theo vai trò.
4. Thống nhất môi trường demo với thầy: local Docker hoặc staging/cloud; chỉ triển khai CDN khi đã được chốt phạm vi.

**Kết quả cần đạt:** Quy trình chạy/demo lặp lại được và có cơ sở chuẩn bị staging sau MVP.

## 7. Kết luận

Kế hoạch trọng tâm của tuần trước về migration, I2, tích hợp API giao diện và T01–T03 đã hoàn thành. Dự án cũng đã hoàn thành thêm L3 ở mức smoke runtime local. Phần cần ưu tiên tiếp theo là QA L2–L3 và hoàn thiện các milestone I4–I5; chưa có cơ sở để tuyên bố sẵn sàng production.
