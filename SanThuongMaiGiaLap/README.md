# Mạch Review — Review Provenance Registry

Sàn giả lập chạy cùng Python server hiện có tại `/marketplace/`. Dữ liệu riêng được lưu trong các bảng `marketplace_*` của PostgreSQL `fakereview`; các bảng phân tích ML hiện tại không bị thay đổi.

## Khởi chạy

- Double-click `Chay_San_Gia_Lap.bat` tại repository root; hoặc
- Chạy `python MaNguon\BlockChain\start_project.py` trong PowerShell từ bất kỳ thư mục nào.

Quy trình hiển thị từng bước `[BOOT n/5]`; lỗi dừng có nhãn `[STOP:...]`. API in nhãn `[SAN:DB]`, `[SAN:CSV]`, `[SAN:SCAN]`, `[SAN:SIM]` để xác định tầng lỗi. Trang sàn: `http://127.0.0.1:8000/marketplace/`.

## Tài khoản demo

- Admin: `admin@review.local` / `Admin@Review2026!`
- Khách hàng: `khach@review.local` / `Review@1234`

Đổi mật khẩu demo nếu triển khai ra môi trường dùng chung. Tài khoản chỉ phục vụ bản giả lập localhost.

## Nguồn và vòng đời dữ liệu

- Nạp một lần CSV gốc `DuLieuDeHoc\DuLieuTho\fake reviews dataset.csv`; các cột thiếu được thay bằng giá trị thân thiện theo trường, không ghi chuỗi “Mặc định”. Nhãn nguồn CSV được giữ riêng với dự đoán ML.
- Mỗi 30 giây chạy quét trùng; nếu một nội dung chuẩn hóa xuất hiện hơn 3 lần, xóa bản review cũ nhất và giữ lại sự kiện/hash truy vết.
- Bộ mô phỏng chạy chu kỳ tuần tự, cách nhau 5 giây: tạo/tái sử dụng tài khoản, thêm/tái sử dụng sản phẩm, cập nhật, xóa mềm sản phẩm cũ, đặt đơn, giao thành công, rồi tạo review lấy từ `train.csv` và phân loại bằng model hiện tại.
- Review khách chỉ được gửi sau khi tài khoản đã đặt đơn và xác nhận nhận hàng. Mỗi mặt hàng trong đơn chỉ nhận một review.
- Sản phẩm xóa mềm được giữ 30 ngày rồi xóa vật lý. Bản ghi đơn hàng giữ snapshot tên sản phẩm; sự kiện lưu hash và nội dung liên quan.
- Tài khoản, sản phẩm, đơn hàng và review giả lập có giới hạn tương ứng 50, 40, 100 và 200 bản; thông báo và sự kiện vận hành cũ hơn 30 ngày được dọn. Lịch sử đánh dấu review giả, khiếu nại và dọn review trùng được giữ lại.

## Giao diện

Ảnh sản phẩm trong `assets/` được tái sử dụng từ thư mục Demo được chỉ định. Phần giao diện đã được chuyển thành HTML/CSS/JS tĩnh để phục vụ cùng API Python; ứng dụng ASP.NET nguồn không bị sửa.
