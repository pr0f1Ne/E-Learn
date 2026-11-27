# 02. Đặc tả Yêu cầu Phần mềm (SRS — Software Requirements Specification)

Tài liệu này mô tả đầy đủ các yêu cầu chức năng, yêu cầu phi chức năng, mô hình phân quyền, ca sử dụng (Use Cases) và quy tắc nghiệp vụ của hệ thống **LearnFlow University Web Portal & LMS**.

---

## 1. Đối tượng Sử dụng & Ma trận Phân quyền (RBAC)

Hệ thống phân chia 3 vai trò theo thứ bậc **`ADMIN > INSTRUCTOR > STUDENT`**:

| Nhóm chức năng | Phòng Đào tạo (`ADMIN`) | Giảng viên (`INSTRUCTOR`) | Sinh viên (`STUDENT`) |
| :--- | :---: | :---: | :---: |
| Quản trị Học kỳ & Mở/Đóng cổng đăng ký tín chỉ | Toàn hệ thống | Xem | Xem |
| Đăng & Quản lý Bảng tin Phòng Đào tạo | Toàn hệ thống | Xem | Xem |
| Quản lý Lớp học phần (Tạo, Sửa, Thêm chương/bài, Tải học liệu) | **Mọi lớp học phần** | Lớp mình phụ trách | Không |
| Chuyển trạng thái lớp (`PUBLISHED`, `SUSPENDED`, `ARCHIVED`) | **Mọi trạng thái** | `DRAFT -> PUBLISHED` / `ARCHIVED` | Không |
| Quản lý danh sách lớp `People` (Thêm bằng Email/Gmail, Xóa SV) | **Mọi lớp** | Lớp mình phụ trách | Chỉ xem |
| Điểm danh `Roll Call Attendance` | **Mọi lớp** | Lớp mình phụ trách | Xem lịch sử cá nhân |
| Soạn Quiz, Assignment, Chấm bài & **Reset lượt thi Quiz** | **Mọi lớp** | Lớp mình phụ trách | Làm bài / Nộp bài |
| Xem Sổ điểm Lớp học phần (`Course Gradebook`) | **Mọi lớp** | Lớp mình phụ trách | Xem bảng điểm cá nhân |
| Quản lý Học phí & Xác nhận VietQR | Toàn hệ thống | Không | Xem & Thanh toán cá nhân |
| Đăng ký / Hủy học phần, Xem TKB Tuần, Cây CTĐT CN8 | Xem CTĐT | Xem Lịch dạy & CTĐT | Toàn quyền cá nhân |

---

## 2. Yêu cầu Chức năng (Functional Requirements)

### FR-01: Xác thực, Phiên làm việc & Hồ sơ Học vụ
- Đăng ký tài khoản sinh viên mới, đăng nhập bằng email/mật khẩu (băm `scrypt`), đăng xuất hủy phiên.
- Chống tấn công dò mật khẩu bằng Rate Limiter phân tán trên Redis (tự động fallback bộ nhớ nếu Redis gián đoạn).
- Hiển thị Thẻ sinh viên / Giảng viên điện tử (MSSV/Mã CB, Khóa/Lớp, Khoa, Email).

### FR-02: Đăng ký Học phần (Tín chỉ), Thời khóa biểu & Cây CTĐT CN8
- Sinh viên tìm kiếm lớp học phần mở trong kỳ, đăng ký hoặc hủy đăng ký khi cổng học kỳ đang mở.
- Hệ thống tự động kiểm tra đồng thời 5 quy tắc nghiệp vụ:
  1. Cổng đăng ký của học kỳ đang mở (`registrationOpen = true`).
  2. Lớp chưa vượt sĩ số tối đa (`enrolledCount < maxStudents`, bảo vệ bằng khóa bi quan `FOR UPDATE`).
  3. Tổng số tín chỉ trong học kỳ không vượt quá **24 tín chỉ**.
  4. Không trùng lịch học theo `(dayOfWeek, startPeriod..endPeriod)` với các lớp đã đăng ký.
  5. Thỏa mãn **môn học tiên quyết** theo khung chương trình đào tạo ngành Khoa học Máy tính (**CN8 - UET**, 28 học phần chuẩn).
- Hiển thị Thời khóa biểu dạng lưới Thứ 2 – Thứ 7 (Tiết 1 – 12) cho Sinh viên và Lịch Giảng dạy Tuần cho Giảng viên.

### FR-03: Quản lý Học phí theo Tín chỉ & Thanh toán VietQR
- Tự động tính học phí dựa trên tổng tín chỉ đã đăng ký trong học kỳ.
- Tạo mã chuyển khoản VietQR kèm nội dung đối soát duy nhất; hỗ trợ xác nhận thanh toán tự động (webhook/giả lập thanh toán) và quản trị đối soát cho Phòng Đào tạo.

### FR-04: Không gian Lớp học phần chuẩn UET Courses (Canvas LMS)
- Khi truy cập vào bất kỳ lớp học phần nào (từ *Lớp học phần của tôi* hoặc *Quản lý Lớp học phần*), hệ thống hiển thị bố cục 2 cột thống nhất gồm **Left Panel**:
  `Home`, `Announcements`, `Attendance`, `Assignments`, `Discussions`, `Grades`, `People`, `Files`, `Syllabus`, `Outcomes`, `Quizzes`, `Modules`, `Collaborations`, `Class Notebook`, `Course Settings` (dành cho Admin/GV), `Website UET`, `Dev Courses`, `Convert GIFT Moodle`, `GIFT to QTI Converter`.
- Trang `Home` hiển thị khối `Recent Announcements` (kèm phản hồi `↩ Reply`), nút `Collapse All / Expand All` và cây Accordion các khối `Nội dung 1..3` chứa tệp PDF (`📎`), Video HLS (`🎬`), Quiz (`🚀`), Assignment (`📝`) và liên kết ngoài (`🔗`).
- Công cụ `Convert GIFT Moodle` & `GIFT to QTI Converter` hỗ trợ chuyển đổi đề thi chuẩn Moodle GIFT sang IMS QTI 2.1 XML (bao gồm câu hỏi nhiều đáp án `cardinality="multiple"`).

### FR-05: Điểm danh Lớp học phần (`Roll Call Attendance`) & Quản lý `People`
- Admin và Giảng viên phụ trách thêm sinh viên vào lớp bằng **Email / Gmail** (tự động tạo tài khoản `STUDENT` mới nếu Gmail chưa tồn tại trong hệ thống) hoặc xóa sinh viên khỏi lớp.
- Tạo buổi điểm danh theo ngày, đánh dấu trạng thái cho từng sinh viên: `PRESENT` (1.0), `LATE` (0.75), `EXCUSED` (0.75), `ABSENT` (0.0), hỗ trợ đánh dấu nhanh "Tất cả Có mặt".
- Tự động tính điểm chuyên cần hệ 10 và đồng bộ trực tiếp vào Sổ điểm lớp học phần (`10% Chuyên cần + 30% Bài tập + 60% Quiz`).

### FR-06: Phòng thi Quiz Giám sát 1 chiều & Reset Lượt làm bài
- Phòng thi chỉ cho phép đi tiếp sang câu sau (không có nút quay lại câu trước); ở câu cuối cùng nút *Câu tiếp* chuyển thành *Nộp bài*.
- Tự động lưu đáp án (Autosave), trộn câu hỏi/đáp án theo hạt giống phiên thi, phát hiện hành vi vi phạm (`TAB_HIDDEN`, `WINDOW_BLUR`, `FULLSCREEN_EXIT`, `COPY_PASTE_BLOCKED`) và tự động thu bài khi chạm ngưỡng vi phạm.
- **Reset lượt làm bài**: Admin và Giảng viên phụ trách xem danh sách lượt thi của cả lớp (`attemptsUsed/maxAttempts`, điểm cao nhất, số vi phạm) và có thể **reset lượt của từng sinh viên** hoặc **reset toàn bộ lớp** (ghi Audit Log & gửi thông báo realtime tới sinh viên).

### FR-07: Sổ điểm & Bảng điểm GPA / CPA
- Quy đổi điểm hệ 10 sang điểm chữ (`A+`, `A`, `B+`, `B`, `C+`, `C`, `D+`, `D`, `F`) và hệ 4 (`4.0 .. 0.0`).
- Tính CPA tích lũy theo trọng số tín chỉ, tổng tín chỉ tích lũy và xếp loại học lực (*Xuất sắc, Giỏi, Khá, Trung bình, Yếu*).

---

## 3. Yêu cầu Phi chức năng (Non-Functional Requirements)

| Mã | Nhóm | Yêu cầu cụ thể |
| :--- | :--- | :--- |
| **NFR-01** | Bảo mật | Xác thực bằng Cookie `HttpOnly; SameSite=Lax`, chống CSRF Double-Submit, kiểm soát quyền sở hữu ở tầng Service (`PolicyService`), tải học liệu bằng Presigned URL ngắn hạn (5–10 phút), quét mã độc ClamAV. |
| **NFR-02** | Hiệu năng & Mở rộng | Hỗ trợ phát video HLS Adaptive Bitrate (`1080p/720p/360p`), đẩy thông báo thời gian thực qua SSE kết hợp Redis Pub/Sub, giới hạn tần suất request phân tán qua Redis. |
| **NFR-03** | Khả năng sử dụng & Tiếng Việt | Giao diện 100% tiếng Việt nhất quán, dùng font **Be Vietnam Pro** tự lưu trữ (WOFF2 offline, đủ dấu tiếng Việt ở độ đậm `400–800`), tương thích Desktop và Mobile. |
| **NFR-04** | Khả năng kiểm toán | Mọi hành động nhạy cảm (đổi trạng thái lớp, thêm/xóa sinh viên khỏi lớp, reset lượt thi Quiz, vi phạm phòng thi) đều được ghi nhận vào bảng `audit_logs`. |
