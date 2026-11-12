# P7 — Kịch bản bảo vệ và demo

Trạng thái: **REVIEWED planning**. Thời lượng đề xuất 12–15 phút.

## Kịch bản trình bày

| Thời lượng  | Nội dung                                        | Artifact/evidence                  |
| ----------- | ----------------------------------------------- | ---------------------------------- |
| 0:00–1:00   | Vấn đề, ba role, giá trị LearnFlow              | SRS mục tiêu/phạm vi               |
| 1:00–2:30   | FR-01..09, phạm vi MVP và quyền                 | SRS + ma trận quyền                |
| 2:30–4:00   | SC-01..08 và hành trình học                     | Use cases/scenarios                |
| 4:00–5:30   | Modular monolith, containers/control-data plane | Architecture diagrams              |
| 5:30–7:00   | ERD, snapshots, constraints                     | Data model                         |
| 7:00–9:00   | Quiz concurrency, progress/media, outbox        | SC-03/04/06 + transactions         |
| 9:00–10:30  | UX autosave/deadline/conflict/accessibility     | UX spec/wireframes                 |
| 10:30–12:00 | Delivery plan, RTM và risks                     | P6 planning docs                   |
| 12:00–13:30 | Demo I0 có thật và walkthrough TO-BE            | Source/status; gọi đúng trạng thái |
| 13:30–15:00 | Limitations, open decisions, roadmap            | Design review/status               |

## Demo theo mức evidence

- Có thể demo landing page/API startup chỉ khi chạy lại được trong buổi demo. Build log ngày 19/10 là lịch sử, không thay live evidence.
- Health/readiness, migration, bucket private đang BLOCKED/NOT_RUN; không trình bày là pass nếu chưa thu evidence mới.
- I1–I8 dùng walkthrough diagram/wireframe gắn nhãn “DESIGN/PROTOTYPE”, không giả lập response như hệ thống thật.
- Nếu runtime sẵn sàng trước bảo vệ: lưu exact commands, timestamp, environment và raw output trong `docs/reports/`.

## Câu hỏi phản biện chuẩn bị

| Câu hỏi                                | Trả lời thiết kế                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Vì sao modular monolith?               | Nghiệp vụ cần transaction xuyên module, quy mô đồ án nhỏ; module boundary cho phép scale API/worker riêng và tách sau nếu có evidence.           |
| Hai submit cùng lúc thì sao?           | Lock attempt + state guard + unique/idempotency; finalize score/outbox trong một transaction; request sau nhận cùng result hoặc conflict hợp lệ. |
| Mất mạng khi quiz?                     | Chỉ answer server xác nhận được chấm; UI báo save failed và reload từ server; deadline do server UTC.                                            |
| Seek cuối video có hoàn thành?         | Không; server dùng union interval hợp lệ và elapsed cap, threshold 90%, event dedup.                                                             |
| Vì sao media không qua API?            | Bytes lớn đi trực tiếp storage/CDN; API chỉ cấp quyền ngắn hạn sau ACL, giảm memory/bandwidth API.                                               |
| Signed URL có thu hồi ngay không?      | Không; còn hiệu lực đến TTL, nên TTL ngắn và ACL khi cấp. Đây không phải DRM.                                                                    |
| Worker chạy lại có trùng notification? | Queue at-least-once, worker insert bằng unique recipient/event/type; outbox cho phép replay không mất event.                                     |
| Cache có làm lộ khóa suspended?        | ACL luôn đọc nguồn có thẩm quyền; cache chỉ catalog/aggregate, mutation invalidates và TTL giới hạn stale.                                       |
| Scale API có giải quyết mọi tải?       | Không; DB pool/storage/Redis là budget chung. Strategy gồm pre-scale và đo DB/queue, chưa được chứng minh bằng Compose.                          |
| Vì sao AI optional?                    | Tám use case LMS là giá trị cốt lõi; AI tăng chi phí/rủi ro ACL/hallucination và chỉ mở sau eval citation/abstention.                            |

## Checklist trước bảo vệ

- Link và Mermaid render; OpenAPI machine validate nếu có tool.
- Đối chiếu tên state/rule giữa slides và hồ sơ.
- Chạy demo trên chính môi trường trình bày, có phương án video/log fallback trung thực.
- Không đưa credential, signed URL, password hoặc dữ liệu riêng vào ảnh/log.
- Phân biệt target, design, implemented và measured trên từng slide.
