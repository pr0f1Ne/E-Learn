# Kế hoạch redesign UI LearnFlow — Phase 1

Ngày 31/10/2026. Phạm vi: phân tích; chưa triển khai. Người dùng chỉ định `docs/designs`, nhưng thư mục thực tế là `docs/design/00`–`05`. Đã xem đủ 44 PNG bằng ảnh tổng quan; ảnh là tham chiếu trực quan, không chứng minh API hoặc hành vi đã tồn tại.

## Hiện trạng

- `apps/web` dùng React 19, TypeScript, Vite; không có thư viện router. `src/main.tsx` dùng state để chuyển landing, login/register và dashboard theo session; URL không thay đổi. `styles.css` là stylesheet toàn cục. Không có thư viện component UI riêng.
- Component hiện có: `Landing`, `AuthPanel`, `RoleDashboard`, header trong `App`; các phần này nằm cùng file. Dashboard ba vai trò là khung thông tin, chưa có dữ liệu nghiệp vụ.
- Client gọi `/api/v1/health/live`, `/api/v1/auth/me`, `/register`, `/login`, `/logout`; gửi cookie với credentials và CSRF header cho logout. `AuthSessionResponse`, `AuthUser`, `ApiError` thuộc `packages/contracts`. Backend có admin update role/status và policy ownership; không suy ra có API danh sách khóa, media, quiz hay assignment từ ảnh.
- Public registration chỉ tạo STUDENT; INSTRUCTOR/ADMIN do quản trị phân quyền. Giữ session HttpOnly, CSRF, kiểm tra role và ownership ở server; không tạo bộ chuyển role trên client.
- Tests hiện có: contract, health, password, rate limiter, policy và auth integration; không tìm thấy test UI/E2E thực tế trong source. Tài liệu `PROJECT_STATUS.md` ghi PASS ngày 22/10; chưa chạy lại trong phân tích này. Migration từng phát sinh lỗi thứ tự và chưa có bằng chứng chạy lại sau sửa.

## Ánh xạ đầy đủ 44 ảnh

`Hiện có` dưới đây là màn hình trong state hiện tại, không phải URL. URL đề xuất lấy từ `01_SDLC.md` và chưa được triển khai. Ảnh hệ thống/thông số là tài liệu dùng chung, không phải route.

| Ảnh (tương đối `docs/design/`) | Ánh xạ / tình trạng |
|---|---|
| `00/Nền tảng LearnFlow.png` | Tokens dùng chung; không phải route |
| `00/Thành phần & biến thể.png` | Component variants; dùng chung |
| `00/Thư viện components gốc.png` | Component inventory; dùng chung |
| `01/Trang chủ.png` | Landing hiện có, state mặc định; đề xuất `/` |
| `01/Đăng nhập/Desktop.png` | Auth login hiện có; đề xuất `/login` |
| `01/Đăng nhập/Tablet.png` | Cùng login, tablet |
| `01/Đăng nhập/Mobile.png` | Cùng login, mobile |
| `01/Đăng ký/Desktop.png` | Auth register hiện có; đề xuất `/register` |
| `01/Đăng ký/Tablet.png` | Cùng register, tablet |
| `01/Đăng ký/Mobile.png` | Cùng register, mobile |
| `02/Tổng quan/Desktop.png` | Dashboard STUDENT hiện có dạng khung; đề xuất `/my-learning` hoặc `/student` cần chốt |
| `02/Tổng quan/Tablet.png` | Cùng dashboard, tablet |
| `02/Tổng quan/Mobile.png` | Cùng dashboard, mobile |
| `02/Khám phá khóa học/Desktop.png` | Catalog đề xuất `/courses`; chưa có |
| `02/Khám phá khóa học/Tablet.png` | Cùng catalog, tablet |
| `02/Khám phá khóa học/Mobile.png` | Cùng catalog, mobile |
| `02/Chi tiết khóa học/Chưa đăng ký.png` | `/courses/:slug` chưa có; trạng thái chưa đăng ký |
| `02/Chi tiết khóa học/Đã đăng ký.png` | Cùng trang, trạng thái đã đăng ký |
| `02/Khóa học của tôi.png` | `/my-learning` chưa có; danh sách |
| `02/Khóa học của tôi/Trống.png` | Cùng trang, empty |
| `02/Bài học video/Desktop.png` | `/learn/:courseId/:lessonId` chưa có; video desktop |
| `02/Bài học video/Tablet.png` | Cùng player, tablet |
| `02/Bài học video/Mobile.png` | Cùng player, mobile |
| `02/Bài học/Chế độ tập trung.png` | Cùng player, focus mode |
| `02/Bài học PDF.png` | Cùng player, tài liệu PDF |
| `02/Quiz/Đang làm bài.png` | `/quizzes/:quizId/attempts/:attemptId` chưa có |
| `02/Quiz/Kết quả được xác nhận.png` | Cùng luồng quiz, kết quả sau xác nhận server |
| `02/Bài tập & lịch sử phiên bản.png` | `/assignments/:id` chưa có |
| `02/Thông báo.png` | `/notifications` chưa có |
| `02/Tài khoản.png` | Trang tài khoản đề xuất; chưa có route hoặc profile API được xác minh |
| `03/Tổng quan giảng viên.png` | Dashboard INSTRUCTOR hiện có dạng khung; đề xuất `/instructor` |
| `03/Không gian khóa học/Sáu tab.png` | `/instructor/courses/:id` chưa có |
| `03/Kiểm tra & xác nhận xuất bản.png` | Luồng publish thuộc instructor workspace; chưa có |
| `03/Chấm bài/Phiên bản v2.png` | Luồng chấm assignment theo revision; chưa có |
| `04/Người dùng.png` | Dashboard ADMIN hiện có dạng khung; danh sách `/admin` chưa có |
| `04/Người dùng/Mobile.png` | Cùng quản lý user, mobile |
| `04/Phân quyền, kiểm duyệt & nhật ký.png` | Các tab admin đề xuất; chỉ API đổi role/status đã có, danh sách/kiểm duyệt chưa xác minh |
| `04/Xác nhận thay đổi vai trò.png` | Modal đổi vai trò; mutation backend có, UI chưa có |
| `05/Bản đồ luồng theo vai trò.png` | Tài liệu flow ba role, không phải route |
| `05/Trạng thái/Bài học & quyền truy cập.png` | States cho player/media/ACL tương lai |
| `05/Trạng thái/Quiz & lưu câu trả lời.png` | States quiz, autosave, deadline và kết quả tương lai |
| `05/Trạng thái/Tệp tải lên & nộp bài.png` | States upload/kiểm tra/nộp bài tương lai |
| `05/Trạng thái/Xác thực.png` | States login hiện có một phần: submitting/lỗi; offline/session expiry cần bổ sung |
| `05/Đặc tả & bàn giao triển khai.png` | Handoff; không phải route |

## Thành phần và layout đề xuất

- Dùng lại logic `AuthPanel`, session và `RoleDashboard`; tách dần phần trình bày khỏi fetch mà không thay đổi contract. Trừu tượng hóa Button, TextField, Alert, Card, Badge, Progress, Tabs, Modal, EmptyState, Skeleton và bảng; có focus/disabled/error/loading.
- Public layout: header, hero, auth; app shell Student sidebar và header với biến thể mobile; instructor workspace theo tab; admin table + confirmation dialog. Lesson player có shell tập trung riêng. Không dùng cùng nav để thay quyền server.
- Ảnh khóa học và số liệu trong screenshot là dữ liệu minh họa: chỉ hiển thị khi API thực cấp; không dựng dữ liệu giả trong trang hoạt động. Khi API chưa tồn tại, giữ trang hiện tại hoặc trạng thái chưa khả dụng rõ ràng.
- Cần đối chiếu thiết kế với rule hiện hành: email/password public register, không chọn role; không tự khẳng định upload, autosave, chấm điểm, notification thành công trước phản hồi server.

## Trình tự sau khi được duyệt

1. Kiểm tra lại screenshot gốc ở kích thước đầy đủ, trích xuất asset được phép dùng và xác nhận typography/màu/breakpoint; thiết lập tokens và component cơ bản.
2. Cải tiến landing và auth trước, giữ nguyên fetch/session/cookie/CSRF. Xác minh lỗi, loading, reload, logout, đăng ký Student và role thực.
3. Áp dụng shell dashboard theo role cho dữ liệu hiện có. Route thực chỉ bổ sung khi thiết kế điều hướng và xử lý session/refresh được thống nhất; không coi URL tài liệu là route có sẵn.
4. Triển khai UI nghiệp vụ theo I2–I5 khi API và quyền tương ứng sẵn sàng; trạng thái empty/error/forbidden phải dựa trên dữ liệu thực, không thay bằng mock.
5. Kiểm tra desktop/tablet/mobile, keyboard/focus, reduced motion; so ảnh cùng viewport. Chạy `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` và integration liên quan khi môi trường sẵn sàng; ghi PASS/FAIL/NOT RUN. Các test browser cho các luồng thực được bổ sung khi có chức năng.

## Rủi ro và điểm cần duyệt

Ảnh tĩnh không xác định chính xác font, breakpoint hay mọi trạng thái. Chưa có asset gốc và design file được đối chiếu. Một số ảnh mô tả tính năng chưa được triển khai; không biến thiết kế thành cam kết chức năng. Đề nghị duyệt thứ tự triển khai và xác nhận route dashboard Student trước Phase 2. Không sửa mã ứng dụng trong Phase 1.
