# Batch CSV mẫu cho Blockchain

Các tệp CSV trong thư mục này được chọn từ `DuLieuDeHoc/DuLieuDaXuLy/train.csv`, chia theo danh mục sản phẩm. Khi khởi động API, mỗi tệp được dự đoán bằng model hiện hành và lưu thành một batch riêng trong PostgreSQL.

- Mỗi batch gồm 24 review; các tệp có 3 danh mục khác nhau và giữ lại cột nhãn gốc để đối chiếu.
- Model chỉ dự đoán từ nội dung `text_`; cột `label` không được dùng làm kết quả dự đoán.
- Batch được nhận diện bằng SHA-256 của tệp. Khởi động lại với nội dung không đổi sẽ bỏ qua; sửa CSV sẽ tạo batch mới.
- Bản ghi review, dự đoán, sự kiện nguồn gốc và thông báo Admin được lưu trong các bảng marketplace riêng.
