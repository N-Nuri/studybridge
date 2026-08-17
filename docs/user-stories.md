# User Stories — StudyBridge

Format: **Là [vai trò], tôi muốn [mục tiêu], để [lợi ích]**, kèm acceptance criteria (điều kiện để coi là "xong").

Đây là bộ ví dụ khởi điểm — hãy đọc, sửa lại theo ý bạn và bổ sung thêm. Viết user story tốt là kỹ năng, không phải việc chép mẫu.

## Student (học viên)

### US-01: Tìm gia sư theo môn học
Là một học viên, tôi muốn tìm kiếm gia sư theo môn học và mức giá, để chọn được người phù hợp với nhu cầu và ngân sách của mình.

**Acceptance criteria:**
- [ ] Có thể lọc theo môn học, khoảng giá, đánh giá tối thiểu
- [ ] Kết quả hiển thị tên, môn dạy, giá/giờ, rating trung bình
- [ ] Không có kết quả → hiển thị thông báo rõ ràng, không phải màn hình trắng

### US-02: Đặt lịch học
Là một học viên, tôi muốn đặt một khung giờ còn trống của gia sư, để đảm bảo buổi học không bị trùng với ai khác.

**Acceptance criteria:**
- [ ] Chỉ hiển thị khung giờ gia sư đã đánh dấu rảnh
- [ ] Giờ hiển thị đúng theo múi giờ của học viên
- [ ] Hai học viên không thể đặt trùng cùng một khung giờ

## Tutor (gia sư)

### US-03: Thiết lập giờ rảnh
Là một gia sư, tôi muốn khai báo các khung giờ mình rảnh trong tuần, để học viên chỉ có thể đặt vào đúng thời gian tôi có thể dạy.

**Acceptance criteria:**
- [ ] Có thể thêm/xoá khung giờ rảnh theo ngày trong tuần
- [ ] Thay đổi có hiệu lực ngay cho các lượt tìm kiếm mới

### US-04: Xác nhận hoặc từ chối booking
Là một gia sư, tôi muốn xác nhận hoặc từ chối yêu cầu đặt lịch, để tôi kiểm soát được lịch dạy của mình.

**Acceptance criteria:**
- [ ] Nhận thông báo real-time khi có booking mới
- [ ] Từ chối booking → học viên được hoàn tiền (giai đoạn thanh toán) và nhận thông báo

## Admin

### US-05: Quản lý người dùng vi phạm
Là một admin, tôi muốn khoá tài khoản vi phạm chính sách, để bảo vệ trải nghiệm của người dùng khác.

**Acceptance criteria:**
- [ ] Tài khoản bị khoá không thể đăng nhập
- [ ] Booking đang chờ của tài khoản bị khoá được huỷ tự động

---

## Việc của bạn
Bổ sung thêm user story cho: đăng ký/đăng nhập, chat, đánh giá sau buổi học, xem doanh thu (admin). Mỗi story nên đủ nhỏ để làm xong trong 1–2 ngày code.
