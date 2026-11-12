# P0 — Baseline, khoảng trống và giả định

Trạng thái design: **REVIEWED** ngày 21/10/2026. “Reviewed” nghĩa đã đối chiếu nội bộ, chưa phải người dùng phê duyệt.

## Nguồn và hiện trạng

| Nguồn                               | Loại bằng chứng           | Ngày  | Kết luận                                                        |
| ----------------------------------- | ------------------------- | ----- | --------------------------------------------------------------- |
| `01_SDLC.md`, `02_TEST_AND_DEMO.md` | Baseline yêu cầu/kiểm thử | 18/10 | FR-01..09, ENG-01..05, ADV-01 và T01..T28                       |
| Source hiện tại                     | Đọc trực tiếp             | 21/10 | Web landing, Nest health, worker skeleton, Prisma chỉ có `User` |
| `PROJECT_STATUS.md`                 | Báo cáo lịch sử           | 19/10 | Gate code pass; Docker/runtime bị chặn                          |
| `WORK_PROGRESS_AND_NEXT_STEPS.md`   | Snapshot tiến trình       | 21/10 | Nêu env/readiness/lifecycle/migration là technical debt         |
| Git                                 | Kiểm tra trực tiếp        | 21/10 | Thư mục chưa là Git repository                                  |

## Coverage và khoảng trống

| ID         | Artifact hiện có        | Trạng thái implementation | Gap                                 | Đầu ra thiết kế                     |
| ---------- | ----------------------- | ------------------------- | ----------------------------------- | ----------------------------------- |
| FR-01..02  | SDLC/API định hướng     | NOT_STARTED               | Chưa có course/enrollment           | SRS, SC-01/02, data/API/UX          |
| FR-03..04  | Media/progress rules    | NOT_STARTED               | Chưa có storage adapter/progress    | SC-03, kiến trúc media, transaction |
| FR-05      | Quiz rules/tests        | NOT_STARTED               | Chưa có snapshot/race control       | SC-04, state/transaction/API        |
| FR-06..08  | Rules/tests             | NOT_STARTED               | Chưa có assignment/dashboard/outbox | SC-05/06, data/API/UX               |
| FR-09      | Prisma `User` tối thiểu | NOT_STARTED               | Chưa có auth/session/CSRF/audit     | SC-07, quyền/session API            |
| ENG-01..05 | Compose/đề xuất SDLC    | PARTIAL_PASS cho nền I0   | Chưa có runtime/cloud evidence      | Architecture, operations plan       |
| ADV-01     | Yêu cầu tùy chọn        | NOT_STARTED               | Chưa có provider/index/eval         | SC-08 và backlog I8                 |

## Technical backlog I0

| ID       | Việc cần làm sau khi được giao runtime | Acceptance/evidence                                         |
| -------- | -------------------------------------- | ----------------------------------------------------------- |
| TD-I0-01 | Nạp root `.env` thống nhất             | API/worker/Prisma dùng cùng config; thiếu biến fail rõ      |
| TD-I0-02 | Đồng bộ credential Compose/env example | Fresh setup không sửa tay nhiều nơi; không có secret thật   |
| TD-I0-03 | Readiness sâu                          | DB query, Redis PING, bucket check; dependency lỗi trả 503  |
| TD-I0-04 | Worker lifecycle                       | Process sống, graceful shutdown, queue connection đóng sạch |
| TD-I0-05 | Migration đầu tiên                     | Apply trên PostgreSQL sạch và lưu output                    |
| TD-I0-06 | Runtime evidence                       | Health HTTP, private bucket, persistence và restart có log  |

## Decision/assumption log

| ID   | Trạng thái | Mặc định và lý do                                          | Ảnh hưởng/cách xác nhận             |
| ---- | ---------- | ---------------------------------------------------------- | ----------------------------------- |
| A-01 | ASSUMED    | Một tổ chức, một role/user                                 | Giảm scope; PO xác nhận trước I1    |
| A-02 | ASSUMED    | Học miễn phí, enrollment tự phục vụ                        | Không có payment; xác nhận trước I2 |
| A-03 | DECIDED    | Modular monolith TypeScript theo ADR-0001                  | Giữ stack hiện tại                  |
| A-04 | ASSUMED    | Quiz single-choice, 20 phút, tối đa 2, pass 70             | Instructor cấu hình trước publish   |
| A-05 | ASSUMED    | Archive cho người đã enroll tiếp tục; Suspend chặn toàn bộ | Xác nhận với PO trước I2            |
| A-06 | ASSUMED    | Admin không mặc định đọc submission hoặc sửa grade         | Bảo vệ dữ liệu riêng tư             |
| A-07 | ASSUMED    | Poll notification 30 giây                                  | Đủ MVP; đo lại UX/tải ở I6          |
| A-08 | OPEN       | Chính sách retention/backup production                     | Owner: vận hành; chốt trước I7      |

## Gate P0

Baseline phân biệt rõ AS-IS, báo cáo lịch sử, TO-BE và mục chưa xác minh. I0 vẫn **PARTIAL_PASS**; design work không thay đổi trạng thái đó.
