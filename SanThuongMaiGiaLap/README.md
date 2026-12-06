# Mạch Review — Sàn thương mại giả lập ứng dụng Học máy & Blockchain

Sàn thương mại giả lập chạy cùng Python server tại `/marketplace/`, tích hợp chặt chẽ với bảng quản trị tại `/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/roles/admin/index.html`. Dữ liệu sàn được lưu trong các bảng `marketplace_*` của PostgreSQL `fakereview`.

## Khởi chạy

- Double-click `Chay_San_Gia_Lap.bat` tại thư mục gốc repository; hoặc
- Chạy `python MaNguon\BlockChain\start_project.py` (hoặc `python MaNguon\BlockChain\api_server.py`) từ thư mục gốc.

Địa chỉ truy cập:
- Giao diện Khách hàng mua sắm: `http://127.0.0.1:8000/marketplace/` (hoặc vai trò `Sàn mua hàng`)
- Giao diện Quản trị viên (Admin): `http://127.0.0.1:8000/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/roles/admin/index.html`

## Tài khoản mẫu

- **Quản trị sàn (Admin)**: `admin@marketplace.local` / `Admin@123`
- **Khách hàng mẫu**: `khachhang@marketplace.local` / `KhachHang@123`
- Hệ thống còn khởi tạo sẵn 60 tài khoản khách hàng định danh Blockchain (`khach01@blockchain-id.local` … `khach60@blockchain-id.local`) kèm địa chỉ ví `0x...` và mã băm định danh `identity_hash` SHA-256.

## Vòng đời Phân loại Review bằng Học máy & Lưu vết Blockchain

1. **Tạo mới / Khởi tạo sạch**:
   - Đã khai tử hoàn toàn trình mô phỏng tự động để đảm bảo dữ liệu minh bạch, kiểm soát tuyệt đối.
   - Bài review mới (từ CSV gốc hoặc khách hàng mua hàng xác nhận đã nhận và đánh giá) luôn khởi đầu ở trạng thái `not_processed`, chưa gắn tag phân loại (`ml_category = NULL`).
2. **Quét sàn chạy ngầm (Admin)**:
   - Admin kích hoạt **Quét sàn** để mô hình Học máy chạy ngầm theo lô trên các bài chưa quét (`not_processed`), phân loại dự kiến vào 5 nhóm quy tắc hiển thị & mô hình: `genuine` (Review thật · Hữu ích), `suspected_fake` (Nghi review giả), `suspected_bot_boost` (Nghi bot · Nâng sao), `spam_duplicate` (Spam · Trùng lặp), `low_content` (Ít nội dung).
   - Các bài đã quét sẽ **không bị quét lại** ở các lần sau, bất kể được duyệt hay từ chối. Admin có nút **Gỡ & tạo lại toàn bộ Review** nếu muốn làm sạch và quét lại từ đầu.
3. **Danh sách check sẵn & Phê duyệt gắn Tag (Admin)**:
   - Khi quét ngầm hoàn tất, hệ thống gửi thông báo đính kèm đường dẫn mở danh sách dự đoán đã check sẵn (mặc định thu gọn 10 bài review, có liên kết xem toàn bộ review gắn cho từng sản phẩm).
   - Admin bỏ check các bài không đồng ý (hệ thống đánh dấu **Từ chối quyết định ML**) rồi bấm **Phê duyệt** để chính thức gắn tag phân loại ML và cập nhật Merkle root v2.
4. **Trải nghiệm Khách hàng trên trang sản phẩm**:
   - Hiển thị rõ **Shop + Sản phẩm** kèm định danh Blockchain của Shop và lịch sử review mang tên từng khách hàng (`0x...` wallet & `identity_hash`).
   - Mặc định lọc **Review hữu ích đã được Admin duyệt** cùng mức Rating & biểu đồ lọc **1–5 sao** tương ứng; đồng thời có tùy chọn **“Hiển thị tất cả”** để xem toàn bộ review (không phân biệt thật/giả/bot/spam/chưa duyệt) và đối chiếu mức Rating 1–5 sao của tất cả.
   - Mặc định thu gọn **10 bài review** trên trang sản phẩm kèm đường dẫn mở toàn bộ review gắn cho sản phẩm đó.
