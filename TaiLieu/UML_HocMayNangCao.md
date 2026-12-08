# Đặc tả Phân tích Thiết kế Hướng đối tượng (UML 2.5) — Phân hệ Học máy Nâng cao

Tài liệu này bổ sung trọn bộ sơ đồ UML 2.5 cho **Phương án A (trọng tâm môn Học máy nâng cao)** gồm:
- **01 Sơ đồ Use Case Tổng quan** thể hiện đầy đủ quan hệ giữa Actor và Use Case (*Association*, `«include»`, `«extend»`, *Generalization*).
- **04 Use Case cốt lõi (UC1 – UC4)**, mỗi Use Case có đủ **3 biểu đồ bắt buộc**: **Use Case Diagram**, **Class Diagram** và **Sequence Diagram**.

Toàn bộ ảnh độ phân giải cao (`.png` chuẩn 2x DPI, chèn thẳng vào Word) và vector gốc (`.svg`) được lưu tại [TaiLieu/uml_hoc_may_nang_cao/](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/TaiLieu/uml_hoc_may_nang_cao).

---

## 0. Sơ đồ Use Case Tổng quan

![Use Case Tổng quan](uml_hoc_may_nang_cao/00_usecase_tong_quan.png)

### Các loại quan hệ trong Sơ đồ Use Case
| Loại quan hệ | Ký hiệu | Ý nghĩa trong hệ thống |
|---|---|---|
| **Association** | Đường liền `—` | Tương tác trực tiếp giữa Actor (chính/phụ) và Use Case (ví dụ: *Kỹ sư ML — UC1*, *Người dùng — UC2/UC3*). |
| **Include (`«include»`)** | Mũi tên nét đứt hướng tới Use Case con | Hành vi bắt buộc phải có mỗi khi thực thi Use Case cha (ví dụ: *UC1* luôn phải *Tiền xử lý, TF-IDF & Chọn ngưỡng F1*; *UC2/UC3* luôn phải *Suy luận TF-IDF+Platt & Luật phân nhóm*). |
| **Extend (`«extend»`)** | Mũi tên nét đứt hướng tới Use Case cơ sở | Hành vi mở rộng có điều kiện/tùy chọn (ví dụ: *Dịch Việt→Anh & Kiểm tra Dịch vòng* chỉ mở rộng khi bật dịch và input không phải tiếng Anh; *Kiểm định Bootstrap & So sánh Baseline* mở rộng cho UC1). |
| **Generalization** | Mũi tên tam giác rỗng `─▷` | Quan hệ kế thừa vai trò giữa các Actor (thể hiện rõ ở UC4: *Kỹ sư ML* kế thừa quyền xem dashboard của *Người dùng / Kiểm duyệt viên*). |

---

## UC1: Huấn luyện, Hiệu chuẩn Platt & Đánh giá Mô hình

- **Tác nhân chính:** Kỹ sư Học máy (*ML Engineer*)
- **Tác nhân phụ:** Kho Dataset & Artifact (`.pkl` / `.json` / `.csv`)
- **Mã nguồn ánh xạ:** [data.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/data.py), [features.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/features.py), [train_baseline.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/train_baseline.py), [compare_baselines.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/compare_baselines.py), [khoang_tin_cay_bootstrap.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/khoang_tin_cay_bootstrap.py)
- **Luồng chính:**
  1. Đọc dữ liệu gốc (`40.432` dòng), loại trùng theo `text_` (`40.412` dòng), ánh xạ `OR -> 0`, `CG -> 1`, chia phân tầng `70/15/15` (`28.288 / 6.062 / 6.062`).
  2. Fit `TfidfVectorizer` (50.000 đặc trưng unigram+bigram, `sublinear_tf=True`) **chỉ trên tập Train**; biến đổi Validation và Test.
  3. Huấn luyện `SGDClassifier(loss='log_loss')` trên Train; fit **Platt Scaling** trên Validation (`slope = 2.6707, intercept = 0.2165`).
  4. Quét ngưỡng `0.05..0.95` trên Validation để chọn ngưỡng tối đa F1 (`0.41`).
  5. Đánh giá độc lập 1 lần trên Test (`Accuracy 91.67%, F1 91.78%, ROC-AUC 0.9760, ECE 0.1262 -> 0.0047`), lưu `baseline_lr_tfidf.pkl` và JSON/CSV kết quả.

### UC1.1 Use Case Diagram
![UC1 Use Case](uml_hoc_may_nang_cao/01_uc1_usecase.png)

### UC1.2 Class Diagram
![UC1 Class](uml_hoc_may_nang_cao/02_uc1_class.png)

### UC1.3 Sequence Diagram
![UC1 Sequence](uml_hoc_may_nang_cao/03_uc1_sequence.png)

---

## UC2: Phân loại Review đơn lẻ (Real-time Prediction)

- **Tác nhân chính:** Người dùng / Kiểm duyệt viên
- **Tác nhân phụ:** Model Bundle (`.pkl` đã nạp RAM), Dịch vụ Dịch máy (*Google Translate*)
- **Mã nguồn ánh xạ:** [api_server.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/BlockChain/api_server.py) (`handle_predict`, `predict_review`), [translate.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/BlockChain/translate.py), [classify.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/classify.py)
- **Luồng chính & Mở rộng:**
  1. Client gửi `POST /api/predict` kèm `text`; server kiểm tra rỗng và giới hạn `MAX_INPUT_CHARS`.
  2. *(Mở rộng)* Nếu `TRANSLATE_ENABLED = True`, gọi `translate_to_english`; nếu ngôn ngữ gốc khác `'en'`, thực hiện dịch vòng kiểm chứng và đo `text_similarity`.
  3. Vector hóa bản tiếng Anh qua TF-IDF, suy luận xác suất thô + Platt và tính `known_token_ratio` (tỷ lệ token có trong từ vựng Train).
  4. `classify_review` xếp 1 trong 5 nhóm ưu tiên (`low_content -> spam_duplicate -> suspected_bot_boost -> suspected_fake -> genuine`) kèm cờ cảnh báo (`low_confidence`, `translation_borderline`, `translation_inconsistent`, `has_link`) và `reasons` tiếng Việt.

### UC2.1 Use Case Diagram
![UC2 Use Case](uml_hoc_may_nang_cao/04_uc2_usecase.png)

### UC2.2 Class Diagram
![UC2 Class](uml_hoc_may_nang_cao/05_uc2_class.png)

### UC2.3 Sequence Diagram
![UC2 Sequence](uml_hoc_may_nang_cao/06_uc2_sequence.png)

---

## UC3: Phân loại Hàng loạt từ File CSV

- **Tác nhân chính:** Người dùng / Kiểm duyệt viên
- **Tác nhân phụ:** Dịch vụ Dịch máy (có *Cutoff Timer*), PostgreSQL DB (`upload_batches`, `reviews`)
- **Mã nguồn ánh xạ:** [api_server.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/BlockChain/api_server.py) (`handle_analyze_file`, `analyze_csv_text`, `save_analysis_to_database`), [classify.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/classify.py), [db.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/db.py)
- **Luồng chính & Cơ chế an toàn:**
  1. Client gửi `POST /api/analyze-file`; server parse CSV, cắt tối đa `MAX_UPLOAD_ROWS` dòng và đặt ngân sách thời gian dịch `MAX_UPLOAD_TRANSLATE_SECONDS`.
  2. Lặp qua từng dòng: trích xuất `rating`, `category`, kiểm tra trùng lặp **trên câu gốc** qua `seen_texts` (tránh dịch máy làm trùng giả).
  3. *(Rẽ nhánh thời gian)* Nếu chưa vượt deadline thì dịch sang tiếng Anh; hết thời gian thì gắn cờ `translation_cutoff = True` và giữ nguyên bản để không làm treo cả lô.
  4. Tổng hợp `summary` theo 5 nhóm, lưu vào PostgreSQL (`insert_upload_batch`, `insert_upload_reviews`) và trả kết quả JSON.

### UC3.1 Use Case Diagram
![UC3 Use Case](uml_hoc_may_nang_cao/07_uc3_usecase.png)

### UC3.2 Class Diagram
![UC3 Class](uml_hoc_may_nang_cao/08_uc3_class.png)

### UC3.3 Sequence Diagram
![UC3 Sequence](uml_hoc_may_nang_cao/09_uc3_sequence.png)

---

## UC4: Trực quan hóa Thống kê & Đối chiếu Kết quả ML

- **Tác nhân chính:** Người dùng / Kiểm duyệt viên, Kỹ sư Học máy (kế thừa từ Người dùng)
- **Tác nhân phụ:** PostgreSQL DB & Kho dữ liệu tĩnh `DuLieuDemo/*.js`
- **Mã nguồn ánh xạ:** [export_web_data.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/export_web_data.py), [ve_bieu_do_chan_doan.py](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/MaNguon/HocMayNangCao/ve_bieu_do_chan_doan.py), [Web/index.html](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/Web/index.html), [Web/truc_quan.js](file:///d:/OneDrive/Desktop/Du_An_Hoc_May_Nang_Cao/Web/truc_quan.js)
- **Luồng chính:**
  1. *(Mở rộng đồng bộ)* Kỹ sư ML chạy `export_web_data.py` (hoặc `--check`) đọc dữ liệu từ PostgreSQL, tính Histogram 20 khoảng, đường cong theo ngưỡng và xuất ra `data_meta.js` (~10 KB) + `data_reviews.js` (~4.3 MB) để mở được cả qua `file://` không bị chặn CORS.
  2. Người dùng mở giao diện Web, hệ thống nạp nhanh `data_meta.js` + các hình chẩn đoán (`figures/*.png`) để vẽ biểu đồ và nạp lười `data_reviews.js` khi lọc bảng chi tiết kèm mẫu câu giải thích `REASON_TEMPLATES`.

### UC4.1 Use Case Diagram
![UC4 Use Case](uml_hoc_may_nang_cao/10_uc4_usecase.png)

### UC4.2 Class Diagram
![UC4 Class](uml_hoc_may_nang_cao/11_uc4_class.png)

### UC4.3 Sequence Diagram
![UC4 Sequence](uml_hoc_may_nang_cao/12_uc4_sequence.png)
