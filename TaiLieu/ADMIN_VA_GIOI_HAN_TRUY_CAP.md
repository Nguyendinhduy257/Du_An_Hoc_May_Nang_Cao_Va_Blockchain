# Quản trị sàn & giới hạn truy cập

Tài liệu này tóm tắt các quyền Admin mới và cơ chế hàng chờ khi sàn đạt giới hạn truy cập đồng thời.

## 1. Trang quản trị dạng tab

`BlockChain_Luu_Ket_Qua_Phan_Loai_Review/roles/admin/index.html` dùng tab thật (deep-link bằng hash), không còn là một trang dài:

| Tab (hash) | Nội dung |
|---|---|
| `#overview` | Chỉ số, trình mô phỏng, phân bố review, thông báo |
| `#reviews` | Kiểm duyệt review, bộ lọc, thao tác hàng loạt |
| `#catalog` | Thêm/sửa/ẩn sản phẩm |
| `#users` | Khóa/mở khóa tài khoản |
| `#orders` | Đổi trạng thái đơn hàng |
| `#complaints` | Xử lý khiếu nại |
| `#provenance` | Kiểm tra hash-chain, lịch sử sự kiện |

Mở thẳng `index.html#orders` sẽ vào đúng tab.

## 2. Quyền Admin

- **Kiểm duyệt review**: duyệt/từ chối từng review hoặc hàng loạt, có ghi chú; lưu `ml_category`, cờ ML, xác suất; mỗi thao tác ghi event `review_moderated` + provenance. Review được duyệt sẽ hiện lại trên sàn và được tính vào điểm tin cậy.
- **Khiếu nại**: "Đã xử lý" hoặc "Đóng", kèm ghi chú; ghi event `review_complaint_resolved` + provenance; có nút gắn cờ review liên quan.
- **Đơn hàng**: `placed → shipped → delivered` hoặc `cancelled`; chặn chuyển trạng thái sai; ghi event `order_status_changed`.
- **Người dùng**: khóa/mở khóa tài khoản; không thể tự khóa mình hoặc khóa Admin khác; ghi event `user_access_changed`.
- **Mô phỏng**: bật/tắt, chỉnh giới hạn user/sản phẩm/đơn, số khách đồng thời, chu kỳ và thời gian nghỉ giữa thao tác.
- **Nguồn gốc**: kiểm tra hash-chain (hiện báo 2 bản ghi 42263, 42297 đã biết là sai lệch cũ, được giữ nguyên theo quyết định của người dùng).

## 3. Giới hạn truy cập đồng thời và hàng chờ

- Mặc định **50 khách** truy cập cùng lúc (`max_concurrent_users` trong `marketplace_simulation_state`, chỉnh được ở tab Bảng điều hành).
- Phiên được tính khi hoạt động trong **30 phút** gần nhất; phiên quá hạn bị bỏ.
- Khi đầy, khách đăng nhập nhận **hàng chờ FIFO**: hiện vị trí, số đang truy cập, giới hạn; tự kiểm tra lại mỗi 5 giây; có nút "Rời hàng chờ".
- **Admin không bị tính vào ngưỡng và không bao giờ xếp hàng**, kể cả khi sàn đầy.
- Người chờ đóng tab 2 phút sẽ tự bị bỏ khỏi hàng để không chặn người sau.
- Hết chỗ → khách thấy hộp thoại hàng chờ trong sàn (`SanThuongMaiGiaLap/index.html`, `#queue-dialog`).

## 4. Cách kiểm tra

1. Khởi động `Chay_San_Gia_Lap.bat`.
2. Đăng nhập Admin, vào tab Bảng điều hành, chỉnh "Khách đồng thời" xuống thấp (ví dụ 1) và lưu.
3. Ở cửa sổ ẩn danh, đăng nhập một tài khoản khách → thấy hộp thoại hàng chờ.
4. Đăng nhập Admin ở cửa sổ khác → vẫn vào được bình thường.
5. Tăng lại giới hạn → bấm "Kiểm tra lại ngay" → vào sàn.

Lưu ý: đổi giới hạn thấp hơn số người đang truy cập không đẩy người đang dùng ra; chỉ chặn lượt đăng nhập mới.
