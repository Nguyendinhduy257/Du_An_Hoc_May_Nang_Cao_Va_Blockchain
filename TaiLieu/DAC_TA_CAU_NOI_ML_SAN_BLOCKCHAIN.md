# Đặc tả ngắn: Cầu nối ML → Sàn giả lập → Blockchain

Trạng thái: **ĐÃ DUYỆT VÀ TRIỂN KHAI (gói A + admin duyệt)**.
Quyết định của người dùng: chọn gói A, ẩn mặc định review bị nghi, thêm hành động
approve/reject cho Admin có ghi event + provenance.
Phạm vi: `MaNguon\BlockChain\marketplace.py`, `blockchain_api.py`, `marketplace_ml.py`, `ThuMucChienKhai\db\marketplace_schema.sql`, `SanThuongMaiGiaLap\app.js`, `MaNguon\config.py`.

Kết quả triển khai:

- Sàn gọi `classify_review()` và lưu `ml_category`, `ml_category_basis`, `ml_flags`, `ml_reason_codes`, `ml_is_useful`.
- Điểm sản phẩm dùng review tin cậy; review bị nghi ẩn mặc định, có nút xem lại.
- Admin duyệt/từ chối; mỗi thao tác ghi `marketplace_review_events` + `marketplace_provenance`.
- Batch mới dùng Merkle leaf v2 (cam kết cả kết quả ML/tag); batch cũ giữ v1.
- Ba cờ trong `MaNguon\config.py`: `MARKETPLACE_TRUSTED_RATING_ENABLED`,
  `MARKETPLACE_HIDE_SUSPECTED_REVIEWS`, `MARKETPLACE_ML_LEAF_VERSION`.

## 1. Vấn đề

Hiện tại sàn chỉ dùng đầu ra nhị phân của model:

- `marketplace.py` gọi `PREDICTOR(...)`, lưu `predicted_label`, `fake_probability`, `ml_status`.
- `classify_review()` (`MaNguon\HocMayNangCao\classify.py`) tạo 5 nhóm, `flags`, `reason_codes` nhưng **không được dùng ở sàn**.
- Điểm trung bình sản phẩm vẫn tính review bị nghi giả (`marketplace.py`, truy vấn `avg(rating)`).
- Merkle leaf của batch chỉ là `normalized_hash`; nhãn/xác suất/tag không được cam kết. Sửa được trong DB mà bước xác minh vẫn đạt.

Mục tiêu của đề tài là "mã hóa kết quả review đã gắn tag", nên chuỗi bằng chứng cần gồm cả **kết quả ML**, không chỉ nội dung review.

## 2. Mục tiêu

1. Sàn lưu và hiển thị đầy đủ nhóm/tag/lý do của ML cho từng review.
2. Kết quả ML có tác động thật: điểm đánh giá tin cậy, ẩn mặc định review bị nghi, admin có hành động duyệt.
3. Blockchain cam kết được cả nội dung review **và** kết quả ML/tag theo từng batch.
4. Mọi thay đổi là **bổ sung** (additive), có thể tắt bằng cấu hình và quay lại hành vi cũ.

## 3. Không nằm trong phạm vi

- Không huấn luyện lại model, không đổi `features.py`, không đổi `MoHinh\baseline_lr_tfidf.pkl`.
- Không sửa `DuLieuDeHoc\DuLieuTho\`.
- Không đổi giao diện `Web\` hay API upload hiện có.
- Không xóa/đổi tên bảng, cột, file.

## 4. Hướng đi đề xuất (chọn 1)

| Gói | Nội dung | Công sức | Giá trị demo |
|---|---|---|---|
| **A (khuyến nghị)** | Lưu tag ML + điểm tin cậy + ẩn review nghi + Merkle leaf v2 | Trung bình | Cao |
| B | Chỉ lưu tag ML và hiển thị, chưa đổi điểm/ẩn | Thấp | Trung bình |
| C | A + admin duyệt review + liên kết dataset→batch | Cao | Cao nhất |

Đề xuất làm **A trước**, C là bước sau nếu còn thời gian.

## 5. Thay đổi dữ liệu (đề xuất, chưa áp dụng)

Tất cả DDL dạng `ADD COLUMN IF NOT EXISTS`, không drop/rename.

### 5.1 `marketplace_reviews`

```sql
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_category TEXT;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_category_basis TEXT;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_flags JSONB;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_reason_codes JSONB;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_is_useful BOOLEAN;
```

- Dòng cũ để `NULL` = "chưa có tag", không backfill bằng suy đoán.
- `ml_status` giữ nguyên để tương thích UI hiện tại.

### 5.2 `marketplace_prediction_batches`

```sql
ALTER TABLE marketplace_prediction_batches ADD COLUMN IF NOT EXISTS leaf_version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE marketplace_prediction_batches ADD COLUMN IF NOT EXISTS dataset_version TEXT;
```

- `leaf_version = 1`: batch cũ, leaf = `normalized_hash`.
- `leaf_version = 2`: batch mới, leaf = SHA-256 của chuỗi có cấu trúc gồm `normalized_hash`, `ml_category`, `predicted_label`, `fake_probability`, `model_version`.
- `dataset_version`: tên phiên bản trong `blockchain_datasets` (không bắt buộc ở gói A; dành cho C).

### 5.3 Không thêm bảng mới ở gói A

Lý do: giảm rủi ro migration. Nếu chọn C, thêm bảng `marketplace_review_moderation` (review_id, admin_id, action, note, created_at) ở giai đoạn sau.

## 6. Luồng xử lý sau thay đổi

1. Review được tạo (mô phỏng, khách gửi, CSV) → `PREDICTOR(...)` như hiện tại.
2. Gọi thêm `classify_review(...)` với cùng xác suất/ngưỡng/rating/trùng lặp.
3. Ghi `ml_category`, `ml_flags`, `ml_reason_codes`, `ml_is_useful` cùng `ml_status`.
4. Ghi `marketplace_predictions` như hiện tại.
5. Batch mới có `leaf_version = 2`; leaf tính từ nội dung + kết quả ML.
6. Trang sản phẩm:
   - Hiển thị "Điểm tin cậy" = trung bình rating của review không bị nghi giả.
   - Vẫn hiển thị "Điểm tổng" (tất cả) ở dạng phụ.
   - Review `processed_suspected_fake` bị ẩn mặc định, có nút "Xem review bị gắn cờ".
7. Trang xác minh:
   - Batch v1 xác minh theo cách cũ.
   - Batch v2 xác minh Merkle root mới + hash-chain provenance.
   - Sửa nhãn/xác suất trong DB → xác minh **thất bại** (đúng mục tiêu đề tài).

## 7. Cấu hình và an toàn triển khai

Thêm vào `MaNguon\config.py` (mặc định tắt ở lần chạy đầu):

- `MARKETPLACE_TRUSTED_RATING_ENABLED` (bool)
- `MARKETPLACE_HIDE_SUSPECTED_REVIEWS` (bool)
- `MARKETPLACE_ML_LEAF_VERSION` (int, mặc định 2 cho batch mới)

Quy trình triển khai:

1. Sao lưu DB: `python MaNguon\backup_db.py`.
2. Chạy `cmd /c ThuMucKhoiChay\3_Kiem_Tra_Toan_Ven.bat` ghi lại trạng thái "trước".
3. Áp dụng DDL additive; khởi động lại API.
4. Bật cờ từng cái một, kiểm tra sàn + trang xác minh.
5. Nếu lỗi: tắt cờ là quay lại hành vi cũ; DDL thừa không ảnh hưởng. Trường hợp xấu: `python MaNguon\restore_db.py --file <dump> --database fakereview --allow-production`.
6. Chạy lại `3_Kiem_Tra_Toan_Ven.bat`, kỳ vọng `TAT CA DEU DAT.`.

Không đụng `docker compose down -v`, không sửa dữ liệu gốc.

## 8. Tiêu chí nghiệm thu

- [ ] Review mới có `ml_category` thuộc 5 nhóm hợp lệ; `ml_reason_codes` không rỗng khi nhóm do luật quyết định.
- [ ] Điểm tin cậy của sản phẩm bỏ qua review `processed_suspected_fake`; điểm tổng không đổi.
- [ ] Review bị nghi bị ẩn mặc định nhưng xem lại được.
- [ ] Batch v2 xác minh thành công; sửa tay `fake_probability`/`ml_category` trong DB làm xác minh thất bại.
- [ ] Batch v1 cũ vẫn xác minh thành công.
- [ ] `3_Kiem_Tra_Toan_Ven.bat` đạt; `export_web_data.py --check` không lệch.
- [ ] Tắt cả 3 cờ → hành vi giống hệt hiện tại.

## 9. Câu hỏi cần bạn duyệt

1. Chọn gói **A**, B hay C?
2. Review bị nghi: **ẩn mặc định** hay chỉ gắn nhãn mà vẫn hiện?
3. Có cần màn admin duyệt (gói C) trong đợt này không?
4. Có chấp nhận Merkle leaf **v2** cho batch mới (batch cũ giữ v1) không?
5. Có muốn liên kết `dataset_version → batch` ngay ở gói A không, hay để sau?
