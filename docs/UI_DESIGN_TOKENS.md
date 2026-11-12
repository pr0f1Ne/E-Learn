# LearnFlow UI — Design tokens đề xuất

Ngày 31/10/2026. Quan sát 44 PNG tại `docs/design/00`–`05`; giá trị hex/font bên dưới là **giá trị chính xác đã có trong CSS hiện tại**, phù hợp hướng màu ảnh, không khẳng định đo chính xác từ PNG. Ảnh tĩnh không cung cấp token gốc; cần xác nhận từ Figma hoặc đo lại trước triển khai.

## Màu

| Vai trò | CSS hiện tại | Đối chiếu ảnh / sử dụng đề xuất |
|---|---|---|
| Navy | `#0b1f3a` | CTA chính, heading, video shell |
| Text | `#102640` | Nội dung chính |
| Teal | `#087f76` | Logo, accent, progress, trạng thái active |
| Page | `#f3f7f5` | Nền sáng xanh xám |
| Surface | `#ffffff` | Card, form, bảng |
| Mint | `#c8ece5` | Hero, highlight; có gradient |
| Secondary text | `#526b6a` | Mô tả và label phụ |
| Border | `#d6e0dc` | Viền card; input hiện dùng `#b9cbc6` |
| Success | `#159875` | Trạng thái thành công, có nhãn kèm theo |
| Warning | `#e5a22e` | Cảnh báo |
| Error | `#c84c4c` | Lỗi, viền/cảnh báo |
| Focus | `#55bfb3` | Focus ring hiện tại 3px, offset 3px |

Kiểm tra tương phản văn bản và trạng thái trước khi chốt; màu được lấy từ CSS, không phải mẫu màu đo từ PNG.

## Typography

CSS hiện dùng `DM Sans` cho body 400/500/600 và `Newsreader` 500 cho heading lớn. Landing `h1` dùng `clamp(48px, 7vw, 88px)`; body hero 17–21px; label 14px. Ảnh cho thấy heading serif ở landing/auth và sans-serif ở dashboard. Tên font thực tế trong ảnh chưa được xác minh; cần kiểm tra hỗ trợ glyph tiếng Việt, line-height và fallback.

## Khoảng cách, radius, shadow

CSS hiện có gap 12/18/20/24/48px; card padding 28px; button padding 14px 20px; input 14px 15px. Đề xuất thang 4/8/12/16/24/32/48px để quy chuẩn, là giả định chứ không phải thông số đo từ ảnh. Radius hiện tại: button/input 10px, dashboard card 18px, auth card 22px, chip 999px. Auth shadow `0 24px 70px rgba(11,31,58,.1)`; screenshot gợi ý shadow nhẹ hơn cho card nghiệp vụ, cần xác nhận.

## Responsive

CSS hiện có breakpoint `800px` và `460px`; ảnh có phiên bản desktop/tablet/mobile nhưng tên ảnh không xác lập breakpoint CSS. Đề xuất kiểm tra 360/390, 768, 1024 và 1440px; đây là viewport kiểm thử, không phải breakpoint được xác minh. Sidebar thu gọn thành drawer, grid cards xếp cột và bảng chuyển sang danh sách trên mobile; giữ keyboard/focus và không ẩn thao tác cần thiết.

## Biến thể component nhìn thấy

| Component | Biến thể/states |
|---|---|
| Button | primary navy, secondary outline, text, disabled, loading |
| Input | default, focus, invalid, disabled; password toggle |
| Card | course, dashboard, stat, thông báo, bài tập; empty và skeleton |
| Badge/alert | thông tin, success, warning, error, role; nhãn + icon |
| Progress | thanh tiến độ với số và trạng thái |
| Navigation | sidebar active/default, mobile drawer, tabs |
| Modal | xác nhận, submitting, lỗi; keyboard và focus return |
| Quiz | đang lưu, đã lưu, lỗi, hết giờ, xác nhận nộp, kết quả |
| Upload | chọn tệp, đang tải, kiểm tra, sẵn sàng, lỗi, đã nộp |
| Player | video, PDF, loading, lỗi, forbidden, focus mode |

Các trạng thái hiển thị phải phản ánh phản hồi server thực tế. Không coi screenshot là bằng chứng trạng thái backend đã tồn tại.
