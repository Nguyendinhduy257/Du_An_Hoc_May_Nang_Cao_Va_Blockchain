# Cẩm nang A5 — Blockchain trong Dự án

> Mọi khẳng định đều trỏ tới file, dòng code, hàm, bảng DB hoặc API đang tồn tại trong repo.  
> Bộ ảnh độ phân giải cao (`.png` 2×) và vector gốc in khổ A5 (`.svg`) đặt tại [blockchain_a5/](blockchain_a5/).

---

## 1. Bản chất thật (nói thẳng vấn đề)

![Bản chất Blockchain và hiệu ứng domino SHA-256](blockchain_a5/01_ban_chat_sha256.png)

- **Không coin / không PoW / không Solidity:** Quét toàn repo không có `.sol`, `hardhat`, `foundry`, `truffle`, `ganache` (`on_chain=False`).
- **Thực chất:** Mã hóa dấu vết hoạt động sàn giả lập và khóa toàn vẹn bằng **PostgreSQL + SHA-256 + Hash-chain + Cây Merkle v2**.
- **Bài toán:** Chặn sửa lén nội dung review, đổi lén nhãn/xác suất AI, hoặc sửa file CSV gốc mà không để lại dấu vết.

> **Ẩn dụ SHA-256:** "Dấu vân tay số" 64 ký tự hex, 1 chiều (không dịch ngược về chữ gốc). Sửa 1 dấu câu → **63/64** ký tự đổi khác hoàn toàn (xem hình trên).

---

## 2. Ba lớp bảo vệ chính + Công cụ phụ trợ

| Lớp | Đối tượng bảo vệ | Cơ chế chính | Bảng DB (`ThuMucChienKhai/db/marketplace_schema.sql`) |
|---|---|---|---|
| **Lớp 1** | Lịch sử sự kiện review | Chuỗi mắt xích Provenance (Hash-chain) | `marketplace_review_events` (`:102`), `marketplace_provenance` (`:114`) |
| **Lớp 2** | Kết quả AI chấm theo lô | Cây Merkle v2 + Merkle Proof từng review | `marketplace_prediction_batches` (`:128`), `marketplace_predictions` (`:143`) |
| **Lớp 3** | File dữ liệu CSV đầu vào | Khóa SHA-256, quét nền `300s`, diff & promote | `blockchain_datasets` (`:247`), `blockchain_dataset_integrity` (`:259`) |
| **Phụ trợ** | Tra cứu & trình bày | Tra hash 5 nguồn, ví mô phỏng, băm trình duyệt | `marketplace_users` (`:2`), `marketplace_products` (`:17`) |

---

### Lớp 1: Chuỗi mắt xích sự kiện (`marketplace_provenance`)

![Chuỗi mắt xích Provenance và 3 luật bắt gãy](blockchain_a5/02_hash_chain_provenance.png)

- **Ghi mắt xích** — `_event_and_provenance` (`MaNguon/BlockChain/marketplace.py:343-380`):
  1. Ghi sự kiện nghiệp vụ lấy `event_id` + `occurred_at`.
  2. Giữ `PROVENANCE_LOCK` (`marketplace.py:46`) đọc `record_hash` cuối tránh 2 luồng đứt xích.
  3. Đóng JSON 6 trường (`sort_keys=True`): `review_id`, `event_id`, `content_hash`, `previous_record_hash`, `event_type`, `occurred_at` → băm SHA-256 ra `record_hash`.
- **Phát hiện sửa trộm** — `_inspect_registry_break` (`MaNguon/BlockChain/blockchain_api.py:1095-1201`, cache TTL `20.0` giây tại `:1085`):
  - `payload_hash_mismatch`: băm lại `payload_text` ≠ `record_hash`.
  - `unexpected_genesis_previous`: dòng gốc `csv_import` nhưng lại có `previous_record_hash`.
  - `previous_hash_mismatch`: dòng sau không trỏ đúng `record_hash` dòng liền trước.

---

### Lớp 2: Cây Merkle v2 & Bằng chứng từng review (`merkle_root`)

![Cây Merkle v2 và đường Merkle Proof cho 1 review](blockchain_a5/03_merkle_tree_v2.png)

| Thành phần | Vị trí mã nguồn | Tóm tắt kỹ thuật |
|---|---|---|
| Công thức lá v2 | `MaNguon/BlockChain/marketplace_ml.py:13-45` | `LEAF_VERSION = 2`; nối bằng `\|` 6 trường `v2\|normalized_hash\|ml_category\|predicted_label\|fake_probability(6 số lẻ)\|model_version` → SHA-256 (64 hex). |
| Gộp đỉnh cây | `marketplace_ml.py:48-65`, `blockchain_api.py:1001-1011` | Ghép cặp băm lên tầng trên; tầng lẻ nhân đôi phần tử cuối. |
| Merkle Proof | `_merkle_proof` (`blockchain_api.py:1014-1049`) | Trả `(root, proof, leaf_hash)` kèm từng cặp trái/phải — khỏi tải cả lô. |
| Xác minh API | `GET /api/blockchain/verify/<batch>/<review>` (`blockchain_api.py:1875`) | Kiểm đủ 4 cờ: có review, có lô, `merkle_valid`, `hash_chain_valid`. |
| Tự tính lại root | `marketplace.py:934-1217`, `:1988-2143`, `:456-477` | `_background_scan_worker` (`SCAN_CHUNK_SIZE=500` tại `:53`, `BATCH_MAX_REVIEWS=1000` tại `:54`) và `_admin_approve_ml_decisions` gọi `_refresh_review_batch_merkle_roots`. |

---

### Lớp 3: Khóa toàn vẹn file CSV (`blockchain_dataset_integrity`)

![Khóa toàn vẹn file CSV và ma trận 7 trạng thái](blockchain_a5/04_dataset_integrity.png)

- **Kho lưu gốc/copy:** `DATASET_INTEGRITY_DIR = Path.home() / ".trustreview" / "dataset_integrity"` (`MaNguon/config.py:32`).
- **Quét nền tự động:** `dataset_integrity_loop` (`MaNguon/BlockChain/api_server.py:799-820`), chu kỳ `300` giây (`MaNguon/config.py:305`).

| Thao tác | Hàm / Endpoint (`MaNguon/BlockChain/blockchain_api.py`) | Chức năng |
|---|---|---|
| Đăng ký & khóa | `_register_dataset_csv` (`:200-251`) / `POST /api/blockchain/dataset/register` (`:1783`) | Lưu file và khóa `expected_sha256`. |
| Mô phỏng lệch | `_replace_dataset_copy` (`:254-293`) | Thay bản copy (+ cảnh báo `???` do Excel lưu sai mã). |
| Quét 7 trạng thái | `_scan_dataset_integrity` (`:335-419`) / `POST /api/blockchain/dataset/scan` (`:1790`) | Phân loại `intact`, `missing_*`, `*_modified`. |
| So lệch từng ô | `_dataset_diff` (`:734-935`) | Bỏ qua lệch định dạng số (`1` vs `1.0`). |
| Khôi phục copy | `_restore_dataset_copy` (`:494-543`) | Chép lại copy từ bản gốc khớp hash. |
| Chốt bản mới | `_promote_dataset_version` (`:546-731`) | Giữ nguyên gốc cũ (`parent_dataset_id`, `parent_root`). |

---

### Phụ trợ đáng nhớ khi thuyết trình

| Công cụ | Điểm vào mã nguồn | Ghi chú |
|---|---|---|
| Tra hash 5 nguồn | `GET /api/blockchain/verify/hash` (`blockchain_api.py:1810`) | Quét đồng thời `collection_entry`, `dataset`, `review`, `batch_merkle_root`, `provenance`. |
| Ví `0x...` mô phỏng | `marketplace.py:144-155` (`_user_blockchain_identity`), `marketplace_catalog.py:114-130` (`get_shop_for_category`) | Hash tất định, **không** dùng private key; lưu `marketplace_users` (`:2`), `marketplace_products` (`:17`). |
| Tự băm trình duyệt | `BlockChain_Luu_Ket_Qua_Phan_Loai_Review/js/common/Bam.js` | `chuanHoaNoiDung` (`:8`), `bamSha256` (`:16`), `bamNoiDung` (`:23`) qua Web Crypto (`localhost`/HTTPS). |
| Truy vết đa chiều | `_admin_provenance_query` (`marketplace.py:2146-2450`) | Nối Review → Shop/Sản phẩm → Tài khoản/Ví → Lô Merkle → Provenance. |
| Tiền tố API chung | `handle_request` (`blockchain_api.py:2266-2309`, `prefix` tại `:2268`) | Toàn bộ API Blockchain nằm dưới `/api/blockchain`. |

---

## 3. Luồng chạy 1 review từ đầu tới cuối

![Luồng vòng đời 1 review qua 6 bước](blockchain_a5/05_luong_tong_the.png)

1. **Nhập & băm:** Khách viết / Nạp CSV → `_review_hash` (`marketplace.py:158`).
2. **Nối sổ sự kiện:** `_event_and_provenance` (`marketplace.py:343`) → `marketplace_provenance`.
3. **AI quét theo lô:** `_background_scan_worker` (`marketplace.py:934`) → tạo lô & `leaf_hash` v2.
4. **Niêm phong lô:** `_refresh_batch_merkle_root` (`marketplace.py:419`) → `merkle_root`.
5. **Admin duyệt/từ chối:** `_admin_approve_ml_decisions` (`marketplace.py:1988`) → tính lại root + ghi sự kiện.
6. **Đối chiếu toàn vẹn:** `GET /api/blockchain/verify/<batch>/<review>` (`blockchain_api.py:1875`).

---

## 4. Kịch bản Demo phá hoại & khôi phục (đúng sự thật)

![Kịch bản demo phá hoại, phát hiện và khôi phục Provenance](blockchain_a5/06_demo_tamper_repair.png)

| Bước | Endpoint / Hàm | Điều gì thật sự xảy ra |
|---|---|---|
| Phá hoại | `POST /api/blockchain/demo/tamper` (`blockchain_api.py:2020`) | Cất bản gốc vào RAM `TAMPER_BACKUP["active"]` (`:22`, `:2054`), rồi gắn ` [TAMPERED_DEMO]` vào `payload_text` trong DB. |
| Phát hiện | `GET /api/blockchain/demo/tamper/status` (`:1993`) → `_inspect_registry_break` (`:1095`) | Dừng ngay tại mắt xích đầu tiên lệch; trả `record_id`, `batch_key`, `break_kind`, `payload_preview`. |
| Khôi phục | `POST /api/blockchain/provenance/repair` (`:2093`, `mode=restore`) / `POST /demo/restore` (`:2090`) → `_repair_provenance_break` (`:2111`) | Trả lại `payload_text` từ `TAMPER_BACKUP` hoặc gỡ `[TAMPERED_DEMO]`. Lỗi ngoài demo (không có bản RAM) → mã `409`. |
| Niêm phong lại | `POST /api/blockchain/provenance/repair` (`:2093`, `mode=reseal_chain`) | Tính lại `record_hash` + `previous_record_hash` từ điểm gãy tới cuối chuỗi; **không** tự khôi phục nội dung đã mất. |

---

## 5. Hai câu hỏi khó & cách trả lời trung thực

1. *"Sao không dùng Ethereum/Solidity?"*  
   → Sàn cần lọc/tìm kiếm hàng chục nghìn review tức thì; lưu toàn bộ chữ lên public chain vừa chậm vừa tốn phí. Đồ án giữ dữ liệu trên PostgreSQL và khóa dấu vết bằng SHA-256 hash-chain + Merkle tree (`on_chain=False`).
2. *"Admin có quyền sửa thẳng DB rồi chạy `reseal_chain` thì sao?"*  
   → Bản đồ án nội bộ chỉ chống sửa lén ngoài quy trình, chưa chặn tuyệt đối quyền admin DB. Hướng mở rộng: định kỳ neo `merkle_root` + `record_hash` cuối lên nơi lưu bất biến độc lập bên ngoài.

---

## 6. Sổ tay tra nhanh bảng DB (`ThuMucChienKhai/db/marketplace_schema.sql`)

| Nhóm | Bảng & dòng định nghĩa |
|---|---|
| Sàn giả lập | `marketplace_users` (`:2`), `marketplace_products` (`:17`), `marketplace_reviews` (`:59`) |
| Provenance | `marketplace_review_events` (`:102`), `marketplace_provenance` (`:114`) |
| Merkle / Lô AI | `marketplace_prediction_batches` (`:128`), `marketplace_predictions` (`:143`) |
| Bộ sưu tập & CSV | `blockchain_collections` (`:226`), `blockchain_collection_entries` (`:235`), `blockchain_datasets` (`:247`), `blockchain_dataset_integrity` (`:259`) |
