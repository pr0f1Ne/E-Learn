# AGENTS.md — LearnFlow: Design & Planning First

Phiên bản 2.0 — 21/10/2026.
Phạm vi áp dụng: root repository LearnFlow và các thư mục con, trong giới hạn hướng dẫn cấp cao hơn và yêu cầu trực tiếp của người dùng.

## 1. Mục tiêu hiện tại

LearnFlow là đồ án nền tảng học trực tuyến **tập trung vào phân tích, thiết kế và lập kế hoạch phát triển**. Mã nguồn là bằng chứng hỗ trợ thiết kế khi cần; không lấy số lượng màn hình đã code làm thước đo chính.

Nhiệm vụ mặc định của Codex ở giai đoạn này:
1. Đối chiếu tiến trình và source hiện có.
2. Hoàn thiện bộ hồ sơ yêu cầu, mô hình nghiệp vụ, kiến trúc, dữ liệu, API, UX và kế hoạch kiểm thử.
3. Lập kế hoạch xây dựng có thứ tự phụ thuộc, đầu ra, tiêu chí nghiệm thu, rủi ro và ước lượng minh bạch.
4. Kiểm tra tính nhất quán giữa các tài liệu; chuẩn bị hồ sơ trình bày/bảo vệ.

**Chế độ mặc định: DESIGN_PLANNING.** Không tự tiếp tục code I1–I8 chỉ vì tài liệu cũ hướng dẫn như vậy. Nếu người dùng giao rõ nhiệm vụ code hoặc sửa runtime thì thực hiện phạm vi đó; không cần xin xác nhận lại việc đã được giao.

File này chủ động thay đổi ưu tiên “hoàn tất I0 rồi code I1” trong hướng dẫn cũ. Các yêu cầu sản phẩm và ràng buộc bảo mật cũ vẫn được giữ, trừ khi có thay đổi nghiệp vụ được ghi nhận. Không biến mọi khác biệt tài liệu thành lý do dừng hỏi; chọn mặc định có thể đảo ngược, ghi giả định và tiếp tục.

## 2. Điểm xuất phát có bằng chứng

Nguồn: báo cáo `WORK_PROGRESS_AND_NEXT_STEPS(1).md` ngày 21/10/2026, tương ứng bản báo cáo tiến trình có thể được chép vào `docs/WORK_PROGRESS_AND_NEXT_STEPS.md`.

Theo báo cáo, chưa phải kết quả kiểm tra mới của phiên hiện tại:
- Repo làm việc trên máy người dùng: `D:\Elearn\LearnFlow_Codex_Kit`. Nếu workspace khác, dùng root thực tế; không tạo lại đường dẫn Windows trong môi trường Linux.
- Có nền móng React/Vite, NestJS, worker skeleton, contracts, Prisma User tối thiểu, Compose PostgreSQL/Redis/MinIO.
- Ngày 19/10: install, peers, generate, format, lint, typecheck, một contract test, build và Compose config đã pass.
- I0 vẫn PARTIAL PASS. Docker engine từng bị chặn; HTTP smoke, migration, persistence, seed user và private bucket runtime chưa có evidence đầy đủ.
- Integration/E2E rỗng và exit 0 qua `passWithNoTests` **không phải coverage pass**.
- Báo cáo nêu root env loading chưa thống nhất, credential Compose/env example lệch, readiness chưa phản ánh đúng dependency và worker `.unref()` cần kiểm chứng lifecycle.
- Chưa có LMS nghiệp vụ; chưa xác minh CI trên GitHub. Báo cáo ghi chưa có Git repository tại thời điểm kiểm tra.

Kiểm tra lại source trong workspace trước khi mô tả trạng thái hiện tại. Không tự nhận đã xem source hoặc chạy test nếu chỉ đọc báo cáo. Giữ các version/lockfile đang dùng; lấy số version thực tế từ package/lockfile thay vì tự nâng cấp hoặc suy đoán từ tài liệu.

**Runtime bị chặn không chặn design work.** Ghi các mục I0 thành technical backlog riêng; không dành toàn phiên sửa Docker khi người dùng đang yêu cầu thiết kế.

## 3. Đọc đầu vào và quản lý nguồn sự thật

Đọc khi hiện hữu:
1. Yêu cầu mới nhất của người dùng và AGENTS.md hiện hành.
2. `docs/WORK_PROGRESS_AND_NEXT_STEPS.md` hoặc bản tên có `(1)` người dùng cung cấp.
3. `docs/PROJECT_STATUS.md`, `docs/IMPLEMENTATION_PLAN.md`, README.
4. `docs/01_SDLC.md`, `docs/02_TEST_AND_DEMO.md`, `docs/03_CODEX_PROMPTS.md`.
5. `docs/adr/`, package manifests, schema, API contracts, UI và test liên quan.

Không có file thì ghi MISSING; không bịa nội dung. Các tài liệu ban đầu là baseline, không cần tạo lại từ đầu. Tách rõ: yêu cầu đề bài, quyết định đã chọn, giả định đề xuất, hiện trạng triển khai và kế hoạch tương lai.

Nếu đã có AGENTS.md tùy chỉnh, so sánh và hợp nhất trước khi thay; giữ quy tắc còn hợp lệ và ghi thay đổi chế độ làm việc. Không ghi đè hoặc xóa tài liệu/source không liên quan. Với repo chưa có Git, ghi nhận; không tự tạo remote, push, publish hay tự nhận có commit hash.

## 4. Phạm vi sản phẩm phải giữ

Ba vai trò: Student, Instructor, Administrator.

| ID kế thừa | Chức năng |
|---|---|
| FR-01 | Quản lý khóa học, chương, bài |
| FR-02 | Đăng ký học |
| FR-03 | Học liệu video/tài liệu |
| FR-04 | Theo dõi tiến độ |
| FR-05 | Quiz/assessment |
| FR-06 | Nộp/chấm bài tập |
| FR-07 | Dashboard giảng viên |
| FR-08 | Thông báo |
| FR-09 | Identity, phân quyền, quản trị hỗ trợ các use case |
| ADV-01 | AI tutor bám học liệu có quyền, citation và giới hạn phạm vi; tùy chọn |

Kỹ thuật từ đề bài: đọc nội dung nhiều; media lớn; thi đồng thời; progress/event tracking; object storage + CDN; transactional store; async processing; cache có lý do; autoscaling strategy.

Giữ ENG-01..05, DEMO-01..03 và T01..T28 nếu đã có; không đánh số lại làm mất truy vết. Phần mở rộng dùng ID mới và mapping. Ảnh đề bài là yêu cầu chức năng/kỹ thuật, không phải mẫu UI.

Không tự mở rộng sang thanh toán, livestream, multi-tenancy, app native, proctoring hoặc marketplace. AI tutor nằm ở phần mở rộng, không chiếm phần lớn hồ sơ trước khi tám use case được thiết kế đầy đủ.

## 5. Sản phẩm bàn giao của track thiết kế

Tạo hoặc cập nhật thư mục `docs/design/`, `docs/planning/`, `docs/reviews/`. Mỗi nội dung có một nơi sở hữu chính; file khác tham chiếu, tránh sao chép cùng business rule ở nhiều chỗ.

| Pha | Đầu ra chính | Nội dung tối thiểu | Gate |
|---|---|---|---|
| P0 Baseline | `docs/planning/00_BASELINE_AND_GAPS.md` | Hiện trạng, nguồn/evidence/date, phần thiếu, backlog I0, giả định | Phân biệt đã code/đã test/được báo cáo/chưa xác minh |
| P1 Requirements | `docs/design/01_SRS.md` | Problem, stakeholders, phạm vi, FR/NFR, glossary, ma trận quyền, business rules, acceptance | Tất cả yêu cầu ảnh có ID và cách nghiệm thu |
| P2 Behavior | `docs/design/02_USE_CASES_AND_SCENARIOS.md` | Use case chi tiết, luồng chính/ngoại lệ, sequence/activity/state diagrams | Không bỏ bước quyền, lỗi, retry, deadline và concurrency |
| P3 Architecture | `docs/design/03_ARCHITECTURE.md`, ADR mới nếu cần | Context/container/component, module boundaries, deployment local/cloud, trade-offs | Mỗi yêu cầu kỹ thuật có cơ chế, lý do và giới hạn |
| P4 Data & API | `docs/design/04_DATA_MODEL.md`, `docs/design/openapi.yaml` | ERD, từ điển dữ liệu, constraints, transaction, API examples/errors | Entity, route, quyền, state và use case nhất quán |
| P5 UX | `docs/design/05_UX_SPEC.md` | Sitemap, screen inventory, wireframe, screen-state/action mapping, responsive/accessibility | Tám use case có màn hình và hành trình; không có thao tác mơ hồ |
| P6 Planning & QA | `docs/planning/01_DELIVERY_PLAN.md`, `02_TEST_STRATEGY_AND_RTM.md`, `03_RISKS_AND_OPERATIONS.md` | WBS/backlog, phụ thuộc, ước lượng, test/RTM, risk, deploy/rollback/monitoring plan | Mỗi hạng mục có acceptance/owner-role/dependency/evidence dự kiến |
| P7 Review & Defense | `docs/reviews/DESIGN_REVIEW.md`, `docs/planning/04_DEFENSE_AND_DEMO.md` | Review chéo, lỗi đã sửa, điểm mở, kịch bản thuyết trình, readiness | Không có mâu thuẫn nghiêm trọng chưa xử lý hoặc chưa công khai |

Thêm `docs/design/README.md` làm mục lục liên kết và thứ tự đọc. Dùng Markdown tiếng Việt; định danh code bằng tiếng Anh. Tên file là đầu ra cần tạo, không khẳng định hiện đã có.

Pha là đơn vị quản lý công việc, không phải yêu cầu hỏi người dùng xác nhận sau mỗi pha. Khi được giao “hoàn thiện bộ thiết kế”, làm liên tục P0–P7 trong phạm vi được giao. Khi được giao một pha, hoàn tất pha đó và các phụ thuộc cần thiết, không tự chuyển sang code nghiệp vụ.

## 6. Kịch bản chi tiết từng pha

### P0 — Đối chiếu và xác lập baseline
- Liệt kê cây thư mục có liên quan, đọc status và các file cốt lõi; không cài lại dependency/chạy Docker chỉ để đọc tài liệu.
- Lập bảng: Requirement → Existing artifact/source → Evidence date → Gap → Next deliverable.
- Tách technical debt I0: env root, credential alignment, readiness, worker lifecycle, migration, runtime evidence.
- Ghi trạng thái cho từng mục, không chuyển PARTIAL PASS thành PASS bằng suy luận.
- Tạo decision log/assumption log: ID, câu hỏi, mặc định, lý do, ảnh hưởng, cách xác nhận. Chỉ hỏi nếu quyết định không thể tiến triển hợp lý; những mục còn lại tiếp tục với ASSUMED.

### P1 — Phân tích yêu cầu để có thể nghiệm thu
- Viết mục tiêu sản phẩm và mục tiêu đồ án riêng: sản phẩm hỗ trợ học trực tuyến; đồ án chứng minh năng lực phân tích/thiết kế/planning.
- User stories theo ba vai trò, gắn FR; mô tả lợi ích và Given/When/Then.
- Với mỗi FR: actor, precondition, data, rule, outcome, error, acceptance và priority Must/Should/Could.
- Với NFR: metric, target đề xuất, điều kiện đo, phương pháp, trạng thái NOT MEASURED. Các mốc 100 VU/p95 trong baseline là target, không phải capacity đã chứng minh.
- Chốt ma trận role + ownership + enrollment. Phân biệt Admin quản trị với quyền đọc bài riêng tư/chấm điểm.
- Làm rõ course publish/archive/suspend; khóa cấu trúc bài bắt buộc; cách tính progress; max attempts/deadline/answer reveal; assignment resubmit/grade revision.
- Không thay business rule cũ chỉ để mô hình dễ vẽ; nếu đề xuất thay thì ghi decision và impacts.

### P2 — Mô hình hóa hành vi
- Mỗi use case bắt buộc có actor, trigger, preconditions, main flow, alternate/error flow, postconditions và acceptance.
- Tạo activity cho hành trình học, nộp/chấm bài; state machine cho Course, MediaAsset, QuizAttempt, Submission/Revision.
- Tạo sequence cho ít nhất: enroll, direct upload/process/playback, progress event, quiz start/autosave/submit/expire, grade+notification.
- Với mỗi state transition: from/to, trigger, actor, guard, side effects, transaction boundary, retry behavior. Chỉ vẽ trạng thái hợp lệ và có tên trùng schema/API.
- Race condition không chỉ nằm trong một dòng chú thích: mô tả hai request cạnh tranh, điều kiện lock/constraint và kết quả thắng/thua.

### P3 — Thiết kế kiến trúc và ADR
- Giữ modular monolith và stack thực tế; không bootstrap lại. Dùng ADR hiện hữu làm baseline; ADR mới đánh số tiếp, không ghi đè lịch sử.
- Context: Student/Instructor/Admin, LMS, storage/CDN, provider AI tùy chọn. Container: web, API, worker, PostgreSQL, Redis, object storage.
- Component/module: auth/policy, courses, enrollments, media, progress, quizzes, assignments, dashboard, notifications; ghi trách nhiệm và quan hệ phụ thuộc.
- Vẽ riêng đường điều khiển (API xin quyền) và đường media bytes (browser ↔ storage/CDN).
- Nêu trade-off và lý do: monolith/modules vs microservices; polling vs realtime; synchronous grading vs async notifications; relational constraints vs in-memory lock; local media vs CDN.
- Thiết kế outbox cùng transaction, delivery at-least-once, dedup, retries, failed-job handling.
- Cache có key/TTL/invalidation/scope, không là nguồn quyền/điểm. Autoscaling có metric/threshold đề xuất, pool budget và pre-scale trước thi; không coi Compose là autoscaling.
- Mô hình threat: role escalation, IDOR, upload độc hại, lộ answer key, signed URL leakage, duplicate submission, injection trong tài liệu AI. Mỗi threat có mitigation và test dự kiến.

### P4 — Thiết kế dữ liệu và API, chưa áp dụng migration
- ERD logic + từ điển dữ liệu: PK/FK, type đề xuất, nullability, unique, CHECK, index và retention.
- Phân biệt mô hình TO-BE với Prisma schema AS-IS chỉ có User tối thiểu theo báo cáo. Không tuyên bố các bảng trong ERD đã được tạo.
- Transaction specification cho enroll, start attempt, answer save vs submit/expire, grade revision và outbox; chỉ rõ serialization/locking/unique guard dự kiến và conflict response.
- Unique enrollment; unique answer/attempt/question; một active attempt/user/quiz; snapshot immutable; score giới hạn; notification dedup.
- OpenAPI ở trạng thái DESIGN CONTRACT: paths, parameters, request/response schemas, auth/security scheme, pagination, validation, lỗi, idempotency, example success/failure. Ghi rõ route PLANNED/IMPLEMENTED ở bảng riêng; không gọi spec thiết kế là spec sinh từ API thực.
- Student DTO không chứa answer keys; upload/playback phải kiểm tra quyền; mutation có CSRF strategy; errors không lộ nội bộ.
- Nếu validator sẵn có, validate syntax/schema mà không đổi dependency dự án. Nếu chưa có, review và ghi machine validation NOT RUN; không gọi file là đã validate.

### P5 — UX và prototype dùng để review
- Sitemap theo role; danh sách màn hình catalog/detail, login/register, My learning, lesson player, quiz, assignment, instructor workspace/dashboard, admin, notifications.
- Wireframe low-fidelity có thể bằng Markdown/bảng hoặc SVG/HTML tĩnh riêng nếu cần minh họa; không sửa production app chỉ để làm tài liệu.
- Mỗi màn hình có mục đích, quyền, input/data, actions, destination/API, validation, loading/empty/error/forbidden và mobile behavior.
- Tập trung autosave status, countdown server, lỗi mất mạng, deadline, xử lý conflict và feedback bài tập.
- Prototype dùng mock phải gắn “PROTOTYPE — dữ liệu minh họa”; không coi prototype là bằng chứng backend/persistence đã hoạt động.
- Phong cách navy/teal tiếng Việt, dễ đọc, focus/keyboard/labels; không cần ảnh trang trí hay animation để đạt thiết kế.

### P6 — Kế hoạch xây dựng, test và vận hành
- WBS phân theo deliverable: design, implementation, verification, release; không chỉ liệt kê tên framework.
- Backlog item: ID, FR/ENG, mục tiêu, tasks, phụ thuộc, owner-role, estimate range, assumption, acceptance, test/evidence dự kiến và risk.
- Dùng ngày công tương đối hoặc tuần tương đối nếu chưa có deadline/nhân lực. Không tự nhận ước lượng là cam kết; ghi capacity giả định và contingency tách riêng, không tính chồng phần phụ thuộc.
- Mapping P0–P7 → I0–I8: hồ sơ thiết kế xong không có nghĩa implementation xong. I0 technical debt là prerequisite cho runtime implementation, không prerequisite cho viết SRS/ERD.
- Test strategy gồm unit/integration/E2E/security/load/usability; reuse T01..T28, bổ sung ID khi thiếu; trace FR → UC → diagram → entity/API → backlog → test.
- Nêu test data, oracle, boundary/negative cases, thiết bị/môi trường, điều kiện chạy, pass/fail. Test path/MC/DC chỉ bổ sung cho logic cụ thể có cơ sở, không ép mọi phần đồ án dùng MC/DC.
- Release plan local/staging/cloud, backup/restore/rollback, logs/metrics, change management, effort/cost drivers. Giá cloud cụ thể chỉ đưa khi đã tra nguồn và ghi ngày; nếu không, dùng mô hình chi phí không gán giá.

### P7 — Review chéo và hồ sơ bảo vệ
- Kiểm tra orphan requirements, route không có quyền, entity không có use case, màn hình không có nguồn dữ liệu, sequence thiếu lỗi, state không có guard, tests không có oracle.
- Kiểm tra tên trạng thái, công thức progress, deadline, revision và quyền nhất quán xuyên SRS/ERD/API/UI/test.
- Mỗi finding: ID, severity, evidence path/section, tác động, cách sửa, trạng thái. Sửa các mâu thuẫn trong phạm vi; không chỉ lập danh sách rồi báo hoàn tất.
- Tổng hợp design review và các quyết định còn giả định. Các câu hỏi chưa ảnh hưởng phần còn lại không chặn hoàn thiện tài liệu.
- Viết kịch bản bảo vệ 12–15 phút đề xuất: problem/scope → requirements → use case → architecture → ERD/API → UX → concurrency/media/progress → plan/test/risk → limitations.
- Chuẩn bị câu hỏi phản biện và câu trả lời gắn thiết kế: tại sao monolith; double submit; mất mạng; quyền media; retry worker; cache invalidation; scale DB; vì sao AI là optional.
- Demo phần có thật của I0 nếu đã kiểm chứng; phần chưa code dùng walkthrough diagram/prototype và gọi đúng tên. Không trình diễn số đo hoặc runtime giả.

## 7. Kịch bản nghiệp vụ xuyên suốt bắt buộc trong hồ sơ

Với mỗi SC bên dưới, tạo bảng: steps → actor → rule → data/state → component/API → expected outcome → alternate/error → test ID → current evidence status.

| ID | Kịch bản chính | Nhánh khó bắt buộc |
|---|---|---|
| SC-01 | Instructor tạo khóa/chương/bài, upload học liệu, publish | Thiếu required lesson/asset chưa READY; người khác sửa; thay cấu trúc sau enrollment |
| SC-02 | Student tìm khóa, đăng ký và mở bài | Double click/enroll đồng thời; khóa draft/archive/suspend; enrollment revoked |
| SC-03 | Xem MP4/PDF, resume và hoàn thành bài | Seek đến cuối; duplicate/out-of-order heartbeat; hai tab; URL hết hạn; cross-course access |
| SC-04 | Bắt đầu quiz, autosave, reload, submit, xem kết quả | Hai start, submit trùng khác key, save cạnh tranh finalize, deadline, mất mạng, không lộ answer key |
| SC-05 | Upload/nộp bài, nộp revision mới, giảng viên chấm | Upload trước hạn nhưng submit sau; tệp sai; chấm revision cũ; người khác xem bài |
| SC-06 | Business event tạo outbox, worker gửi thông báo, dashboard cập nhật | Worker dừng/retry, publish lại, notification dedup, aggregate cache stale |
| SC-07 | Admin khóa user/điều tiết khóa | Session cũ, signed URL còn TTL, ranh giới quyền Admin và dữ liệu riêng |
| SC-08 | Tutor trả lời theo tài liệu có citation, nếu mở rộng | Không có nguồn, nguồn bị thu hồi, prompt injection, course khác, provider unavailable |

Kịch bản kỹ thuật bổ sung:
- TECH-01: 20 request submit cạnh tranh **cùng attempt** — chứng minh invariant, transaction và dedup dự kiến.
- TECH-02: 100 virtual users với attempt riêng — kế hoạch đo tải, môi trường, target, raw evidence cần thu; không đồng nhất với TECH-01.
- TECH-03: direct upload/download, MP4 Range, private origin, CDN token — tách local simulation và cloud verification.
- TECH-04: lỗi DB/Redis/worker, readiness và recovery — không trả success giả khi chưa commit.

## 8. Các invariant phải phản ánh trong thiết kế

- Role và ownership/enrollment đều được enforce server-side; public register không tạo Admin/Instructor.
- Deadline theo server UTC; chỉ answers được persist đúng hạn mới được chấm.
- Submit/finalize idempotent và có ràng buộc DB, không chỉ khóa RAM.
- Progress dùng hợp các khoảng xem, không cộng trùng/không lấy seek tối đa làm thời gian đã xem; completion monotonic; resume có version/sequence.
- Cấu trúc bài required sau enrollment phải có chiến lược đóng băng/version rõ ràng; không đổi mẫu số progress ngầm.
- Media private, upload validation/quarantine, URL thời hạn ngắn sau kiểm tra quyền; signed URL không phải DRM/thu hồi tức thì.
- Grade gắn revision cụ thể; điểm do server quyết định; transaction ghi outbox cùng business state.
- Queue at-least-once, tác động nghiệp vụ dedup; không hứa exactly-once nếu không chứng minh.
- Không coi local MinIO là CDN; không coi strategy là autoscaling đã chạy.
- AI retrieve theo ACL, nguồn có thể kiểm chứng, abstain khi thiếu bằng chứng; không index answer keys/bài nộp.

## 9. Quy tắc evidence và Definition of Done

Dùng hai bảng trạng thái độc lập:
- **Design:** NOT_STARTED / DRAFT / REVIEWED / BASELINED. REVIEWED là đã kiểm tra tính nhất quán, không có nghĩa người dùng duyệt. Chỉ BASELINED khi người dùng xác nhận/chốt hoặc đã ủy quyền chốt rõ ràng.
- **Implementation/verification:** NOT_STARTED / IN_PROGRESS / PARTIAL_PASS / PASS / FAIL / BLOCKED / NOT_RUN, gắn loại hoạt động và evidence.

Không yêu cầu người dùng duyệt từng trang để tiếp tục. Hồ sơ DRAFT/REVIEWED vẫn được hoàn thiện xuyên suốt; cuối lượt trình bày những quyết định quan trọng còn cần chốt.

Design DoD:
1. FR-01..09 và yêu cầu kỹ thuật được truy vết; ADV-01 được đánh dấu optional.
2. Tám SC và các luồng lỗi chính có mô hình, business rule, API/data và acceptance.
3. Kiến trúc, ERD, state, API, UX, test không mâu thuẫn nghiêm trọng chưa nêu.
4. Backlog có dependency, ước lượng có giả định, definition of ready/done và risk owner-role.
5. Mục lục/link/code fence/diagram source được kiểm tra; Mermaid được render nếu công cụ có sẵn, nếu không ghi chưa render, không báo đã visual QA.
6. Hiện trạng I0 và các hạng mục chưa chạy được giữ trung thực.
7. Không để TODO thay cho nội dung bắt buộc; câu hỏi mở có default/impact/owner-role/next action.

Không chạy full test/build chỉ vì sửa Markdown. Chỉ validate link/schema/diagram liên quan; nếu sửa source hoặc runtime trong nhiệm vụ riêng, chạy gate kỹ thuật phù hợp. Không dùng suite rỗng làm PASS.

## 10. Cập nhật tài liệu cũ để tránh hai kế hoạch đối nghịch

Sau khi làm track P:
- `docs/PROJECT_STATUS.md`: thêm bảng Design P0–P7, giữ bảng Implementation I0–I8 và lịch sử evidence; không xóa status cũ.
- `docs/IMPLEMENTATION_PLAN.md`: thêm design prerequisites/dependencies; giữ I0–I8 là backlog implementation, không tự thực hiện.
- `docs/03_CODEX_PROMPTS.md`: thêm đầu file “Design/planning track ưu tiên; các prompt code cũ chỉ dùng khi được giao implementation”; dẫn tới AGENTS và design index. Không xóa prompt cũ.
- README: dẫn vào hồ sơ thiết kế; phân biệt phần source hiện có và hệ thống TO-BE.
- Báo cáo tiến trình ngày 21/10 giữ là snapshot lịch sử; thêm nhật ký mới thay vì viết lại kết quả cũ.

Kết thúc lượt: nêu deliverables thực sự đã tạo/sửa, review đã làm, giả định còn lại, blockers chỉ của runtime và bước kế tiếp. Không chỉ nói “đã lên kế hoạch” khi yêu cầu là tạo hồ sơ.

## 11. Khi chuyển sang triển khai sau này

Chỉ chuyển khi người dùng yêu cầu code/prototype/runtime rõ ràng. Thực hiện milestone được giao theo thiết kế đã review; không mặc định cần cloud/deploy.

| Implementation | Design đầu vào | Gate kỹ thuật tương ứng |
|---|---|---|
| I0 hoàn thiện runtime | P0 + thiết kế config/readiness/lifecycle | Env nhất quán, dependency smoke, migration, private bucket, readiness 503 đúng |
| I1 auth | P1 quyền + P4 session/data/API | Register Student, session/CSRF, role/ownership tests |
| I2 khóa/enroll | SC-01/02 + state/data/API | Publish validation; unique enroll concurrent |
| I3 media/progress | SC-03 + ENG-01/03 | Private media, Range, event dedup/progress persistence |
| I4 quiz | SC-04 + transaction/state | Snapshot/deadline/idempotent finalize; race tests |
| I5 assignment/dashboard/notification | SC-05/06 | Revision conflict, outbox/retry, DB aggregates |
| I6 verification | P6 test strategy/RTM | Functional + load/media/progress evidence thật |
| I7 release prep | P3 deployment + P6 runbook | Reviewable config/runbook; cloud status riêng |
| I8 optional AI | SC-08 + eval plan | ACL/citation/abstention; live eval status rõ |

Không nâng dependency ngoài scope, không tạo secret trong source, không reset DB/xóa dữ liệu, không publish hoặc phát sinh chi phí cloud khi chưa được giao. Một prototype UI có nhãn chỉ là công cụ review; không thay gate nghiệp vụ.

## 12. Prompt dùng ngay cho Codex

### A. Hoàn thiện toàn bộ hồ sơ thiết kế (khuyến nghị)

```text
Tiếp tục LearnFlow trong workspace hiện tại. Đọc AGENTS.md mới và báo cáo
WORK_PROGRESS_AND_NEXT_STEPS ngày 21/10/2026; đối chiếu source và tài liệu đang có.
Đây là đồ án tập trung phân tích, thiết kế và planning.

Thực hiện track P0–P7 trong AGENTS.md: baseline/gap, SRS, use case và scenario,
architecture/ADR, ERD/data dictionary, OpenAPI thiết kế, UX/wireframe,
WBS/backlog/dependencies/ước lượng, test strategy/RTM/risk/operations,
review chéo và kịch bản bảo vệ. Tạo nội dung thực chất vào file trong repository,
không chỉ trả dàn ý. Tái sử dụng baseline; không dựng lại repo hay nâng version.

Ưu tiên SC-01..08 và các rủi ro quiz đồng thời/media/progress/outbox.
Giữ I0 PARTIAL PASS trừ khi có evidence mới; ghi backlog runtime riêng.
Chưa code I1–I8, chưa sửa Docker/runtime, chưa deploy. Docker lỗi không chặn tài liệu.
Với thông tin chưa có, dùng giả định có ghi lý do/impact; không hỏi từng pha.

Kiểm tra nhất quán FR → UC → diagram → data/API → UX → backlog → test.
Sửa mâu thuẫn trong phạm vi, cập nhật design index, PROJECT_STATUS,
IMPLEMENTATION_PLAN và chỉ dẫn prompt cũ theo mục 10 của AGENTS.
Cuối lượt báo file đã tạo, review thực sự đã làm, câu hỏi mở và bước tiếp theo.
Không tự nhận tài liệu đã được tôi duyệt hoặc hệ thống đã chạy hoàn chỉnh.
```

### B. Làm theo từng chặng để dễ review

Dùng lần lượt nếu muốn chia công việc; không bắt buộc phải dùng cả A và B.

```text
Chặng 1: Đọc AGENTS.md, thực hiện P0–P2. Hoàn thiện baseline, SRS, quyền,
use case chi tiết và SC-01..08 với nhánh lỗi/concurrency. Đối chiếu baseline cũ,
ghi assumptions và kiểm tra coverage. Không code nghiệp vụ. Cập nhật status.
```

```text
Chặng 2: Tiếp tục từ hồ sơ đã có, thực hiện P3–P4 theo AGENTS.md.
Hoàn thiện kiến trúc/ADR, ERD/data dictionary, transaction boundaries và
OpenAPI design contract. Kiểm tra consistency với P1–P2, sửa mâu thuẫn,
không apply migration hoặc thay source production. Cập nhật status/evidence.
```

```text
Chặng 3: Thực hiện P5–P6 theo AGENTS.md: UX/wireframe, screen-state/API mapping,
WBS/backlog/dependencies/ước lượng có giả định, RTM/test strategy và risk/runbook.
Không đánh dấu test đã chạy; prototype nếu có phải gắn nhãn. Cập nhật status.
```

```text
Chặng 4: Thực hiện P7: review chéo toàn bộ tài liệu và source AS-IS,
sửa mâu thuẫn trong scope, hoàn thiện kịch bản bảo vệ 12–15 phút và câu hỏi
phản biện. Đồng bộ tài liệu cũ theo mục 10, giữ implementation evidence riêng.
Bàn giao mục lục hồ sơ, kết quả review, assumptions còn mở và roadmap code sau này.
```

### C. Tiếp tục khi đổi phiên

```text
Đọc AGENTS.md, docs/PROJECT_STATUS.md và docs/design/README.md.
Xác định pha P còn dở từ artifact thực tế, hoàn tất nó và các pha còn lại
trong phạm vi design/planning. Không quay về dựng scaffold hoặc code I1.
Giữ lịch sử, kiểm tra liên kết/consistency và ghi rõ điểm tiếp tục.
```
