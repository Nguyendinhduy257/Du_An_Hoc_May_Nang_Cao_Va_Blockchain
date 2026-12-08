# BẢN NÂNG CẤP NỘI DUNG BÁO CÁO CHUYÊN ĐỀ HỌC PHẦN HỌC MÁY NÂNG CAO

> **Hướng dẫn sử dụng:** Tài liệu này giữ nguyên **100% khung đề mục gốc** của file Word bản beta (không thay đổi Trang bìa, Phiếu chấm điểm, Mục lục, Danh mục hình/bảng, Danh mục từ viết tắt hay định dạng trang). Bạn chỉ cần copy nội dung từng mục tương ứng dán vào file `.docx` gốc và chèn các ảnh PNG tại đúng vị trí đánh dấu `[Chèn ảnh: ...]`.

---

## LỜI MỞ ĐẦU

Trong những năm gần đây, cùng với sự phát triển mạnh mẽ của thương mại điện tử và các nền tảng trực tuyến, đánh giá của người dùng đã trở thành nguồn thông tin quan trọng giúp khách hàng tham khảo và đưa ra quyết định mua sắm. Những nhận xét, bình luận và mức độ đánh giá không chỉ phản ánh trải nghiệm thực tế của người tiêu dùng mà còn ảnh hưởng trực tiếp đến uy tín doanh nghiệp và tính minh bạch của thị trường.

Tuy nhiên, tình trạng đánh giá giả (đặc biệt là đánh giá sinh tự động nhằm thao túng điểm số hoặc đánh lạc hướng người mua) ngày càng gia tăng với khối lượng lớn, khiến việc kiểm duyệt thủ công trở nên quá tải và thiếu nhất quán. Do đó, việc xây dựng một hệ thống học máy có khả năng tự động phân tích văn bản, **ước lượng xác suất tin cậy đã hiệu chuẩn** và hỗ trợ giải thích quyết định trở thành một bài toán giàu ý nghĩa thực tiễn.

Xuất phát từ nhu cầu đó, nhóm lựa chọn thực hiện đề tài **Phát hiện đánh giá giả bằng các phương pháp Học máy nâng cao**. Không dừng lại ở việc huấn luyện một bộ phân loại đơn thuần, nhóm tập trung giải quyết trọn vẹn các nút thắt kỹ thuật cốt lõi của một hệ thống học máy hoàn chỉnh: chống rò rỉ dữ liệu văn bản, hiệu chuẩn xác suất đầu ra bằng **Platt Scaling**, tối ưu ngưỡng quyết định theo bài toán đánh đổi chi phí, kiểm định độ ổn định bằng **Bootstrap**, xây dựng tầng luật bảo vệ khi suy luận thực tế (bao gồm kiểm tra độ phủ từ vựng và dịch máy Việt–Anh) và thiết kế kiến trúc hướng đối tượng tích hợp vào API/Web.

Nhóm xin chân thành cảm ơn TS. Đào Nam Anh đã hướng dẫn và tạo điều kiện để nhóm hoàn thiện đề tài này.

---

## CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI

### 1.1. Khảo sát thực tiễn và lý do chọn đề tài
Đánh giá trực tuyến là căn cứ quan trọng để người mua so sánh chất lượng sản phẩm. Tuy nhiên, đánh giá giả tạo ra sai lệch nhận thức nghiêm trọng: đẩy khống độ hài lòng cho sản phẩm kém chất lượng hoặc gây bất lợi cho người bán làm ăn chân chính. Với tốc độ phát sinh dữ liệu lớn và liên tục, kiểm duyệt thủ công không thể đáp ứng về mặt thời gian lẫn độ phủ.

Hệ thống học máy tự động đóng vai trò bộ lọc thông minh tuyến đầu: vừa phân loại đánh giá, vừa cung cấp **xác suất rủi ro đã hiệu chuẩn** và lý do giải thích minh bạch để kiểm duyệt viên xử lý chính xác. Đề tài lựa chọn biểu diễn văn bản **TF-IDF** (unigram và bigram, thang logarit) kết hợp bộ phân loại hồi quy logistic tuyến tính tối ưu bằng **SGD** (`loss='log_loss'`) và hiệu chuẩn **Platt Scaling** — giải pháp cân bằng giữa tốc độ xử lý thưa chiều cao, khả năng giải thích trọng số và độ tin cậy của xác suất.

### 1.2. Phát biểu bài toán
Đầu vào của bài toán là nội dung văn bản đánh giá sản phẩm (`text_`). Trên tập dữ liệu chuẩn Fake Reviews Dataset, mỗi mẫu mang nhãn `OR` (*Original Review* — do người viết, mã hóa thành `0`) hoặc `CG` (*Computer-Generated* — do máy sinh, mã hóa thành `1`).

Đầu ra của hệ thống gồm:
1. **Xác suất đã hiệu chuẩn** `P_cal(y = 1 | x) ∈ [0, 1]` phản ánh tần suất thực nghiệm review thuộc lớp giả.
2. **Nhãn quyết định** (`0` hoặc `1`) dựa trên ngưỡng tối ưu `0,41` được tìm trên tập validation.
3. **Nhóm phân loại ứng dụng & mã lý do giải thích** (ở pha suy luận API) nhằm kiểm soát các trường hợp câu quá ngắn, trùng lặp, ít từ nằm trong từ vựng hoặc biến động do dịch máy.

```text
x (review) → [Dịch & kiểm tra tương đồng (nếu khác tiếng Anh)] → TF-IDF(x) → SGD(log_loss) → Platt Scaling → P_cal(y=1|x) ≥ 0,41 → Nhãn & Giải thích
```

### 1.3. Mục tiêu nghiên cứu
- Xây dựng quy trình tiền xử lý và chia tập dữ liệu chuẩn mực, loại bỏ hoàn toàn nguy cơ rò rỉ dữ liệu văn bản (*Zero Data Leakage*).
- Tự cài đặt và kiểm chứng nền tảng toán học của các thuật toán cốt lõi (GD, Momentum, Mini-batch SGD, Perceptron/Pocket, MLP lan truyền ngược, PCA và LDA) bằng NumPy.
- Triển khai pipeline phân loại **TF-IDF + SGDClassifier (`log_loss`)**, áp dụng **Platt Scaling** trên tập validation để hiệu chuẩn xác suất và tối ưu ngưỡng quyết định theo F1-score / hàm chi phí.
- Kiểm định độ tin cậy của kết quả bằng **Bootstrap 1.000 lần**, so sánh đối chiếu với các baseline và phân tích lỗi thực tế (`FP`/`FN`).
- Thiết kế kiến trúc hướng đối tượng (UML 2.5) và triển khai hoàn chỉnh tầng API dự đoán thời gian thực/hàng loạt kèm lớp luật bảo vệ đầu vào tiếng Việt.

### 1.4. Câu hỏi nghiên cứu được đặt ra
1. Việc khử trùng nguyên văn `text_` trước khi chia tập `70/15/15` và chỉ `fit` TF-IDF trên tập train đảm bảo tính độc lập của đánh giá như thế nào?
2. Hiệu chuẩn **Platt Scaling** trên validation cải thiện sai số xác suất (**Brier score**, **ECE**) ra sao khi triển khai trên tập test?
3. Việc tối ưu ngưỡng trên validation từ `0,50` sang `0,41` (hoặc `0,15` theo mô phỏng chi phí) tác động thế nào đến sự đánh đổi Precision–Recall và mục tiêu chống bỏ lọt review giả?
4. Hiệu năng và đặc tính hội tụ của `SGDClassifier(log_loss)` khác gì so với `LogisticRegression` mặc định và mô hình tự cài đặt?
5. Khi đưa mô hình tiếng Anh vào phục vụ đầu vào tiếng Việt qua dịch máy, cần những cơ chế kiểm soát nào để bảo đảm tính ổn định của kết luận?

### 1.5. Đối tượng và phạm vi nghiên cứu
- **Đối tượng nghiên cứu:** Dữ liệu văn bản đánh giá sản phẩm trong bộ **Fake Reviews Dataset** (40.432 mẫu thuộc 10 ngành hàng Amazon, ngôn ngữ tiếng Anh).
- **Phạm vi đánh giá định lượng:** Tập trung giải quyết bài toán phân biệt review do máy sinh (`CG`) và review do người viết (`OR`) trong phạm vi dữ liệu có nhãn chuẩn; đồng thời thiết kế luồng tích hợp suy luận thời gian thực/hàng loạt qua API và giao diện trực quan hóa. *(Các bài toán hành vi tài khoản bot/spam ngoài nội dung văn bản và mở rộng đa nền tảng được định vị ở phần Hướng phát triển cuối báo cáo).*

### 1.6. Phương pháp thực hiện
Đề tài kết hợp nghiên cứu lý thuyết thuật toán, tự cài đặt kiểm chứng công thức bằng NumPy, thiết kế hệ thống hướng đối tượng (Use Case, Class, Sequence Diagram) và thực nghiệm định lượng trên bộ dữ liệu chuẩn theo quy trình tách biệt hoàn toàn Train – Validation – Test.

### 1.7. Ý nghĩa của đề tài
- **Về mặt học thuật:** Vận dụng xuyên suốt chuỗi kỹ thuật Học máy nâng cao từ tối ưu hóa gradient, biểu diễn văn bản thưa chiều cao, giảm chiều PCA/LDA đến hiệu chuẩn xác suất Platt Scaling, tối ưu ngưỡng theo chi phí và ước lượng khoảng tin cậy Bootstrap.
- **Về mặt ứng dụng:** Hoàn thiện mô hình sẵn sàng tích hợp qua REST API (`POST /api/predict`, `POST /api/analyze-file`), hỗ trợ song ngữ Việt–Anh kèm cơ chế giải thích từng quyết định minh bạch cho người kiểm duyệt.

---

## CHƯƠNG 2. TỔNG QUAN VỀ MACHINE LEARNING

*(Giữ nguyên nội dung mục 2.1 – 2.9 và 2.11 như bản gốc; **chỉ điều chỉnh lại 2.10** theo hướng gắn kết tự nhiên hơn với mô hình chính)*

### 2.10. Nền tảng thuật toán tự cài đặt và kiểm chứng toán học
Để làm chủ hoàn toàn cơ chế toán học đứng sau các thư viện chuẩn, nhóm tự cài đặt từ đầu bằng NumPy trong `from_scratch.py` và `pca_lda_tu_cai.py` các thuật toán trọng tâm của học phần và đối chiếu trực tiếp với Scikit-learn:

- **2.10.1. Gradient Descent và Momentum:** Tự cài đặt `mean_squared_error_gradient` và `gradient_descent` cho hồi quy tuyến tính/logistic, bổ sung vector vận tốc momentum `vₜ = μvₜ₋₁ − η∇J(wₜ)` giúp giảm dao động và tăng tốc hội tụ.
- **2.10.2. SGD và Mini-batch:** Mô phỏng xáo trộn dữ liệu theo epoch và cập nhật tham số theo từng lô nhỏ — chính là cơ sở lý thuyết để dự án lựa chọn `SGDClassifier` xử lý hiệu quả ma trận TF-IDF 50.000 chiều.
- **2.10.3. Perceptron và Pocket Algorithm:** Kiểm chứng hành vi hội tụ của bộ phân loại tuyến tính trên dữ liệu tách được và cách Pocket lưu bộ trọng số tốt nhất khi hai lớp chồng lấn.
- **2.10.4. MLP và lan truyền ngược (Backpropagation):** Cài đặt mạng nơ-ron 1 tầng ẩn kèm kiểm tra đạo hàm bằng sai phân trung tâm (*gradient checking*) và đối chiếu kết quả với `MLPClassifier`.
- **2.10.5. PCA và LDA:** Tự cài phân rã trị riêng ma trận hiệp phương sai (PCA — không giám sát) và bài toán trị riêng tổng quát (LDA — có giám sát) trên dữ liệu trực quan để nắm vững nguyên lý chiếu giảm chiều và khả năng tách lớp trước khi áp dụng biểu diễn văn bản chiều cao.

---

## CHƯƠNG 3. DỮ LIỆU, CÔNG CỤ VÀ PHƯƠNG PHÁP XÂY DỰNG DỰ ÁN

*(Giữ nguyên mục 3.1 – 3.7 và 3.10; **sửa lỗi đánh số bảng: đổi `Bảng 3.5` thành `Bảng 3.4`, `Bảng 3.6` thành `Bảng 3.5`, `Bảng 3.7` thành `Bảng 3.6`**; và **nâng cấp mục 3.8, bổ sung mục 3.9 với trọn bộ UML Phương án A & Luồng Online**)*

### 3.8. Quy trình tổng thể (Luồng Offline & Luồng Online)
Hệ thống được thiết kế thành hai luồng tách biệt rõ ràng nhưng liên kết chặt chẽ qua gói mô hình đóng gói `baseline_lr_tfidf.pkl`:
1. **Luồng Offline (Huấn luyện, Hiệu chuẩn & Kiểm định):** Dữ liệu gốc → Loại trùng `text_` → Mã hóa nhãn (`OR=0, CG=1`) → Chia phân tầng `70/15/15` → Fit TF-IDF trên Train → Huấn luyện `SGDClassifier(log_loss)` → Fit **Platt Scaling** trên Validation → Quét ngưỡng chọn `0,41` theo F1 cao nhất trên Validation → Đánh giá độc lập 1 lần trên Test → Xuất model `.pkl`, metrics JSON và bảng dự đoán.
2. **Luồng Online (Suy luận API & Tầng luật bảo vệ):** Nhận review đơn lẻ (`/api/predict`) hoặc lô CSV (`/api/analyze-file`) → *(Nếu bật dịch và khác tiếng Anh)* Dịch sang tiếng Anh & dịch vòng đo `text_similarity` → Biến đổi TF-IDF & tính xác suất Platt → Đo tỷ lệ từ nằm trong từ vựng (`known_token_ratio`) → Chạy tầng luật ưu tiên trong `classify.py` (`low_content → spam_duplicate → suspected_bot_boost → suspected_fake → genuine`) → Trả kết quả kèm mã lý do tiếng Việt minh bạch.

*(Đặt Bảng 3.6 — Quy trình xây dựng và huấn luyện mô hình tại đây như bản gốc)*

### 3.9. Phân tích thiết kế hướng đối tượng (UML 2.5) và kiến trúc tích hợp

Để đảm bảo tính tường minh giữa bài toán Học máy nâng cao và kiến trúc phần mềm triển khai, nhóm xây dựng bộ đặc tả UML 2.5 theo **Phương án A** (trọng tâm phân hệ Học máy & API phân loại) gồm **1 Sơ đồ Use Case Tổng quan** và **4 Use Case cốt lõi (UC1 – UC4)**, mỗi Use Case có đủ **3 biểu đồ: Use Case, Class và Sequence**.

#### 3.9.1. Sơ đồ Use Case Tổng quan
- **Tác nhân chính:** *Kỹ sư Học máy (ML Engineer)*, *Người dùng / Kiểm duyệt viên*.
- **Tác nhân phụ:** *Dịch vụ Dịch máy (Public Translate)*, *PostgreSQL DB & Kho Artifact (`.pkl` / `.js`)*.
- **Quan hệ UML thể hiện:** *Association* (tương tác tác nhân–ca sử dụng), `«include»` (bước xử lý bắt buộc), `«extend»` (mở rộng có điều kiện như dịch máy hay đồng bộ snapshot) và *Generalization* (kế thừa vai trò giữa Kỹ sư ML và Người dùng).

**[Chèn ảnh: `TaiLieu/uml_hoc_may_nang_cao/00_usecase_tong_quan.png` — Hình 3.1. Sơ đồ Use Case Tổng quan hệ thống Học máy Phát hiện Review Giả]**

#### 3.9.2. Đặc tả chi tiết từng Use Case (UC1 – UC4)

- **UC1 — Huấn luyện, Hiệu chuẩn Platt & Đánh giá Mô hình** (`data.py`, `features.py`, `train_baseline.py`, `compare_baselines.py`): Kỹ sư ML thực thi quy trình offline chống rò rỉ dữ liệu, hiệu chuẩn xác suất trên validation, chốt ngưỡng `0,41`, kiểm định Bootstrap và đóng gói `ModelBundle`.
  - **[Chèn ảnh: `01_uc1_usecase.png` — Hình 3.2. Use Case Diagram — UC1]**
  - **[Chèn ảnh: `02_uc1_class.png` — Hình 3.3. Class Diagram — UC1]**
  - **[Chèn ảnh: `03_uc1_sequence.png` — Hình 3.4. Sequence Diagram — UC1]**

- **UC2 — Phân loại Review đơn lẻ (Real-time Prediction)** (`POST /api/predict` trong `api_server.py`, `translate.py`, `classify.py`): Xử lý tức thì review tiếng Việt/Anh, dịch vòng kiểm chứng lệch nghĩa và áp dụng tầng luật 5 nhóm kèm sinh lý do giải thích.
  - **[Chèn ảnh: `04_uc2_usecase.png` — Hình 3.5. Use Case Diagram — UC2]**
  - **[Chèn ảnh: `05_uc2_class.png` — Hình 3.6. Class Diagram — UC2]**
  - **[Chèn ảnh: `06_uc2_sequence.png` — Hình 3.7. Sequence Diagram — UC2]**

- **UC3 — Phân loại Hàng loạt từ File CSV** (`POST /api/analyze-file`, `db.py`): Xử lý lô review với cơ chế an toàn tải lớn (giới hạn `MAX_UPLOAD_ROWS`, cắt ngân sách thời gian dịch theo `deadline`, phát hiện trùng lặp trên nội dung gốc) và lưu trữ vào PostgreSQL.
  - **[Chèn ảnh: `07_uc3_usecase.png` — Hình 3.8. Use Case Diagram — UC3]**
  - **[Chèn ảnh: `08_uc3_class.png` — Hình 3.9. Class Diagram — UC3]**
  - **[Chèn ảnh: `09_uc3_sequence.png` — Hình 3.10. Sequence Diagram — UC3]**

- **UC4 — Trực quan hóa Thống kê & Đối chiếu Kết quả** (`export_web_data.py`, `ve_bieu_do_chan_doan.py`, `Web/`): Đồng bộ dữ liệu từ PostgreSQL ra snapshot `.js` (hỗ trợ cả giao thức `file://` không vướng CORS), vẽ biểu đồ chẩn đoán và hiển thị bảng giải thích chi tiết.
  - **[Chèn ảnh: `10_uc4_usecase.png` — Hình 3.11. Use Case Diagram — UC4]**
  - **[Chèn ảnh: `11_uc4_class.png` — Hình 3.12. Class Diagram — UC4]**
  - **[Chèn ảnh: `12_uc4_sequence.png` — Hình 3.13. Sequence Diagram — UC4]**

---

## CHƯƠNG 4. PHÂN TÍCH CÁC ĐOẠN MÃ NGUỒN QUAN TRỌNG

*(Thay toàn bộ 5 ảnh chụp màn hình VS Code cũ bằng **5 khối mã nguồn sạch** trích trực tiếp từ repository, đầy đủ phần logic được phân tích)*

### 4.1. Làm sạch dữ liệu, mã hóa nhãn và chia tập (`MaNguon/HocMayNangCao/data.py`)
```python
def load_reviews(csv_path):
    """Đọc CSV gốc và bỏ các review trùng nguyên văn."""
    reviews = pd.read_csv(csv_path, encoding="utf-8")
    # Loại review trùng để tránh rò rỉ dữ liệu giữa train và test.
    reviews = reviews.drop_duplicates(subset=TEXT_COLUMN, keep="first")
    reviews = reviews.reset_index(drop=True)
    return reviews

def add_binary_label(reviews):
    """Thêm cột label_binary: OR -> 0, CG -> 1."""
    reviews = reviews.copy()
    reviews["label_binary"] = reviews[LABEL_COLUMN].map(LABEL_MAP)
    unknown_labels = reviews.loc[reviews["label_binary"].isna(), LABEL_COLUMN].unique()
    if len(unknown_labels) > 0:
        raise ValueError(f"Có nhãn không nằm trong LABEL_MAP: {unknown_labels}")
    reviews["label_binary"] = reviews["label_binary"].astype(int)
    return reviews

def split_reviews(reviews):
    """Chia phân tầng theo tỉ lệ trong config (mặc định 70/15/15)."""
    train_reviews, temp_reviews = train_test_split(
        reviews, test_size=(1.0 - TRAIN_RATIO),
        random_state=RANDOM_SEED, stratify=reviews["label_binary"],
    )
    test_share = TEST_RATIO / (VAL_RATIO + TEST_RATIO)
    val_reviews, test_reviews = train_test_split(
        temp_reviews, test_size=test_share,
        random_state=RANDOM_SEED, stratify=temp_reviews["label_binary"],
    )
    return train_reviews, val_reviews, test_reviews
```
*(Giữ nguyên đoạn phân tích ý nghĩa kỹ thuật bên dưới mục 4.1)*

### 4.2. Trích xuất đặc trưng TF-IDF và chống rò rỉ dữ liệu (`MaNguon/HocMayNangCao/features.py`)
```python
def fit_transform_features(train_reviews, val_reviews, test_reviews):
    """Fit TF-IDF trên train, chỉ transform trên val/test."""
    vectorizer = TfidfVectorizer(**TFIDF_PARAMS)

    # Chỉ fit trên train để tránh rò rỉ thông tin từ val/test.
    X_train = vectorizer.fit_transform(train_reviews[TEXT_COLUMN])
    X_val = vectorizer.transform(val_reviews[TEXT_COLUMN])
    X_test = vectorizer.transform(test_reviews[TEXT_COLUMN])

    return X_train, X_val, X_test, vectorizer
```
*(Giữ nguyên đoạn phân tích bên dưới mục 4.2)*

### 4.3. Huấn luyện bộ phân loại hồi quy Logistic bằng SGD (`MaNguon/HocMayNangCao/train_baseline.py`)
```python
classifier = SGDClassifier(**SGD_CLASSIFIER_PARAMS)
classifier.fit(X_train, train_reviews["label_binary"])

# Lấy đúng cột xác suất của lớp giả (1).
positive_index = list(classifier.classes_).index(1)

prob_val_raw = classifier.predict_proba(X_val)[:, positive_index]
prob_test_raw = classifier.predict_proba(X_test)[:, positive_index]
```
*(Giữ nguyên đoạn phân tích bên dưới mục 4.3)*

### 4.4. Hiệu chuẩn xác suất bằng Platt Scaling (`MaNguon/HocMayNangCao/train_baseline.py`)
```python
def fit_platt(probabilities, true_labels):
    """Học hai hệ số a, b sao cho sigmoid(a * logit(p) + b) khớp tần suất thật."""
    logits = to_logit(probabilities).reshape(-1, 1)
    calibrator = LogisticRegression(C=1e6, solver="lbfgs", max_iter=1000)
    calibrator.fit(logits, true_labels)
    slope = float(calibrator.coef_[0][0])
    intercept = float(calibrator.intercept_[0])
    if slope <= 0:
        return 1.0, 0.0
    return slope, intercept

# Chỉ fit bộ hiệu chuẩn trên validation.
slope, intercept = fit_platt(prob_val_raw, val_reviews["label_binary"])
prob_val = apply_platt(prob_val_raw, slope, intercept)
prob_test = apply_platt(prob_test_raw, slope, intercept)
```
*(Giữ nguyên đoạn phân tích bên dưới mục 4.4, bỏ câu rào "trong khi F1 cuối cùng vẫn thấp hơn baseline..." vì nội dung so sánh đã có mục 5.7)*

### 4.5. Lựa chọn ngưỡng trên tập Validation (`MaNguon/HocMayNangCao/train_baseline.py`)
```python
def find_best_threshold(probabilities, true_labels):
    """Quét ngưỡng, trả về ngưỡng cho F1 cao nhất trên val."""
    # Chọn ngưỡng trên validation để giữ test độc lập.
    thresholds = np.round(
        np.arange(THRESHOLD_MIN, THRESHOLD_MAX + THRESHOLD_STEP / 2, THRESHOLD_STEP),
        2,
    )
    best_threshold = THRESHOLD_MIN
    best_f1 = -1.0
    for threshold in thresholds:
        predicted = (probabilities >= threshold).astype(int)
        f1 = f1_score(true_labels, predicted, zero_division=0)
        if f1 > best_f1:
            best_f1 = f1
            best_threshold = float(threshold)
    return best_threshold, best_f1
```
*(Giữ nguyên đoạn phân tích bên dưới mục 4.5 và Bảng 4.1)*

---

## CHƯƠNG 5. THỰC NGHIỆM, KẾT QUẢ VÀ ĐÁNH GIÁ

### 5.1. Thiết lập thực nghiệm
Thực nghiệm **đã sử dụng** các tập train (`28.288` mẫu), validation (`6.062` mẫu) và test (`6.062` mẫu) lưu tại `DuLieuDeHoc/DuLieuDaXuLy`. Bộ TF-IDF fit trên train tạo đúng `50.000` đặc trưng; mô hình sử dụng `SGDClassifier(loss='log_loss', alpha=0,0001, max_iter=1.000, tol=0,001, random_state=42)`. Toàn bộ số liệu và biểu đồ được tổng hợp từ `KetQuaChay/baseline_metrics.json`, `baseline_comparison.json`, `threshold_cost_table.json`, `khoang_tin_cay_bootstrap.json` và thư mục `KetQuaChay/figures`.

*(Giữ nguyên mục 5.2, 5.3, 5.4, 5.5 như bản gốc — bổ sung tiểu mục **5.3.1** ngay dưới Bảng 5.2)*

#### 5.3.1. Phân tích lỗi thực tế trên các mẫu dự đoán sai (Error Analysis)
Để hiểu rõ bản chất 297 mẫu `FP` và 208 mẫu `FN` trên tập test, nhóm kiểm tra trực tiếp các trường hợp có độ tin cậy lệch mạnh từ `test_predictions.csv`:

| Loại lỗi | Nhãn thật → Dự đoán | Xác suất `P_cal` | Trích đoạn review thực tế (`text_`) | Nguyên nhân kỹ thuật |
|---|---|---|---|---|
| **FP** | Thật (`0`) → Giả (`1`) | `0,9977` | *"the quality is great, the color is awesome and the fit is perfect!"* | Câu khen ngắn, cấu trúc liệt kê rập khuôn kèm lặp hư từ `'the ... and the'`, trùng khớp với văn phong sinh câu tự động. |
| **FP** | Thật (`0`) → Giả (`1`) | `0,9984` | *"My son is happy with it a very comfortable fit and the quality is durable to."* | Xuất hiện bigram `'and the'` có trọng số dương rất cao trong từ điển TF-IDF. |
| **FN** | Giả (`1`) → Thật (`0`) | `0,0085` | *"Excellent product and a much better quality than the one you get at Walmart for \$50."* | Mô hình sinh ngôn ngữ chèn tên cửa hàng (`Walmart`) và mức giá cụ thể (`\$50`), mang đặc trưng giống trải nghiệm người dùng thật. |
| **FN** | Giả (`1`) → Thật (`0`) | `0,0095` | *"So useful when shooting in low light and with very bright lighting..."* | Chứa thuật ngữ ngữ cảnh kỹ thuật tự nhiên (`low light`, `full sized tripod`), tránh được các cụm từ khóa chung chung. |

### 5.6. Hiệu quả của Platt Scaling
*(Giữ nguyên Bảng 5.3, bổ sung hình mới `reliability_diagram.png`)*

**[Chèn ảnh: `TaiLieu/bieu_do_bo_sung/reliability_diagram.png` — Hình 5.5. Biểu đồ độ tin cậy xác suất (Reliability Diagram) trước và sau Platt Scaling trên tập Test]**

Biểu đồ Reliability Diagram minh họa trực quan thành tựu nổi bật của bước hiệu chuẩn: đường xác suất trước hiệu chuẩn (*màu cam nét đứt*) lệch dạng chữ S rất rõ so với đường lý tưởng `y = x` (`ECE = 0,1262`), trong khi đường sau **Platt Scaling** (*màu xanh tím*) bám sát gần như hoàn hảo đường chéo `y = x` trên cả 10 khoảng xác suất (**ECE giảm ~96% xuống `0,0047`**, **Brier score giảm từ `0,0786` xuống `0,0588`**).

### 5.7. So sánh với baseline
*(Giữ nguyên Bảng 5.4, nâng cấp phần biện luận kỹ thuật)*

- So với baseline đoán lớp đa số (`F1 = 0%`), mô hình đạt bước nhảy vọt (`F1 = 91,78%`).
- Khi đối chiếu với `LogisticRegression` mặc định (`F1 = 93,08%`, `Precision = 94,22%`, `Recall = 91,98%`), sự chênh lệch `1,3%` F1 xuất phát từ thuật toán tối ưu: cả hai cùng giải bài toán hồi quy logistic tuyến tính trên cùng ma trận TF-IDF 50.000 chiều, nhưng `LogisticRegression` mặc định dùng bộ giải giả Newton (`L-BFGS`) hội tụ sát cực tiểu toàn cục trên tập 28.288 mẫu, trong khi `SGDClassifier` cập nhật ngẫu nhiên từng mẫu (`tol=0,001`, `alpha=0,0001`) hướng tới khả năng mở rộng dữ liệu lớn và học trực tuyến (`partial_fit`).
- Bù lại, nhờ bước **hiệu chuẩn Platt kết hợp ngưỡng `0,41`**, mô hình chính đạt **Recall `93,13%`** (cao hơn `LogisticRegression` mặc định `1,15%`), giúp phát hiện nhiều review giả hơn trong bài toán ưu tiên giảm thiểu đánh giá giả lọt lưới.

### 5.8. Phân tích lựa chọn ngưỡng
*(Giữ nguyên Bảng 5.5, chèn hình mới `threshold_sensitivity.png`)*

**[Chèn ảnh: `TaiLieu/bieu_do_bo_sung/threshold_sensitivity.png` — Hình 5.8. Biến thiên Precision, Recall và F1-score theo ngưỡng trên tập Validation]**

Biểu đồ độ nhạy cho thấy rõ vùng đỉnh phẳng của F1 quanh `0,41` (`F1 val = 0,9246`) và xu hướng Recall tăng vọt lên `0,9756` khi hạ ngưỡng về `0,15` theo kịch bản chi phí `FP=1, FN=5`.

### 5.9. Khoảng tin cậy Bootstrap
*(Giữ nguyên Bảng 5.6 như bản gốc)*

### 5.10. Trọng số đặc trưng TF-IDF
*(Giữ nguyên Hình 5.5 cũ -> cập nhật số thứ tự Hình tương ứng)*
Phân tích sâu biểu đồ cho thấy các đặc trưng có trọng số tuyệt đối lớn nhất lại tập trung vào hư từ/cụm từ nối (`the only`, `the`, `and the`, `will keep`, `at`, `all`, `on`, `is`, `in`, `from`). Đây là phát hiện quan trọng: bộ phân loại TF-IDF đã nắm bắt được **dấu vết văn phong và thói quen liên kết câu đặc trưng của mô hình ngôn ngữ sinh review** trong tập Salminen et al. (2022). Đồng thời, điều này cũng gợi mở hướng cải tiến lọc stopword hoặc kết hợp mô hình ngữ nghĩa ở các phiên bản sau để giảm phụ thuộc vào hư từ.

### 5.11. Đường cong học tập
*(Giữ nguyên hình, làm gọn lời giải thích)*
Đường cong F1 validation tăng đều từ `0,903` (10% dữ liệu train) lên mức ổn định `~0,918–0,920` khi sử dụng 50%–100% tập train, cho thấy lượng dữ liệu 28.288 mẫu hiện tại đã tiệm cận vùng bão hòa của không gian đặc trưng TF-IDF tuyến tính và mô hình học ổn định.

### 5.12. Biên quyết định hai chiều
*(Đảo chiều lập luận thành luận điểm bảo vệ cho TF-IDF)*
Thí nghiệm trực quan hóa bằng 2 đặc trưng thống kê bề mặt (`avg_word_length`, `unique_word_ratio`) cho thấy đám mây điểm của hai lớp `thật (0)` và `giả (1)` chồng lấn dày đặc trong không gian hai chiều. Đây chính là **bằng chứng trực quan thuyết phục lý giải vì sao không thể dùng vài đặc trưng đếm từ đơn giản**, mà bắt buộc phải biểu diễn văn bản trong **không gian TF-IDF 50.000 chiều (unigram + bigram)** mới đạt được khả năng tách lớp `ROC-AUC = 0,9760`.

### 5.13. Kiểm tra tác động của dịch máy
*(**Sửa số bảng từ `Bảng 5.6` thành `Bảng 5.7`**)*
*(Giữ nguyên số liệu Bảng 5.7 và thêm 1 câu kết nối với cơ chế bảo vệ đã cài đặt)*: Trước rủi ro `10%` mẫu đổi nhãn khi dịch vòng (độ lệch tối đa `0,8755`), hệ thống API đã tích hợp hai lớp cảnh báo `translation_borderline` (xác suất sát ngưỡng `±0,05`) và `translation_inconsistent` (độ tương đồng dịch vòng thấp) trong `classify.py` để không tự động tin cậy các bản dịch biến nghĩa.

### 5.14. Kiểm tra các luật phân nhóm bổ sung
*(Giữ nguyên số liệu audit chuẩn xác như bản gốc)*

### 5.15. Đánh giá tổng hợp
Hệ thống đã hoàn thiện một quy trình Học máy nâng cao khép kín và có thể tái lập: chống rò rỉ dữ liệu nghiêm ngặt, đạt **ROC-AUC `0,9760`**, **PR-AUC `0,9780`**, **Recall `93,13%`**, **F1 `91,78%`** (khoảng tin cậy Bootstrap 95%: `[0,9109; 0,9251]`), hiệu chuẩn xác suất giảm **ECE ~96%** (`0,1262 → 0,0047`), cùng tầng suy luận API song ngữ có cơ chế tự kiểm tra độ tin cậy và sinh lý do minh bạch.

### 5.16. Hạn chế và điểm cần cải tiến
*(Gom gọn các điểm còn tồn tại xuống cuối chương dưới góc độ hướng nâng cấp v2)*
- Dữ liệu huấn luyện hiện giới hạn ở 10 nhóm hàng Amazon tiếng Anh (`CG`/`OR`); tổng quát hóa sang ngôn ngữ tiếng Việt bản địa và hành vi tài khoản (bot/spam) cần thêm bộ dữ liệu có nhãn riêng.
- TF-IDF chưa khai thác sâu quan hệ ngữ nghĩa dài và có sự phụ thuộc nhất định vào nhóm hư từ đặc trưng văn phong sinh câu.
- Về tối ưu hóa, `SGDClassifier` hiện cho F1 thấp hơn `LogisticRegression` mặc định (`L-BFGS`) khoảng `1,3%`, là điểm có thể cải thiện trực tiếp ở phiên bản tiếp theo.

---

## KẾT LUẬN VÀ HƯỚNG PHÁT TRIỂN

### 1. Kết luận
Đề tài đã xây dựng thành công hệ thống phát hiện đánh giá giả từ khâu xử lý dữ liệu đến triển khai API và giao diện trực quan hóa:
- Làm sạch và chia phân tầng chuẩn mực `40.412` review (`28.288 / 6.062 / 6.062`), đảm bảo **Zero Data Leakage**.
- Triển khai pipeline **TF-IDF (50.000 đặc trưng) + SGDClassifier (`log_loss`) + Platt Scaling + Tối ưu ngưỡng (`0,41`)**, đạt **Accuracy `91,67%`**, **Precision `90,47%`**, **Recall `93,13%`**, **F1-score `91,78%`**, **ROC-AUC `0,9760`**, **PR-AUC `0,9780`** và giảm **ECE từ `0,1262` xuống `0,0047`**.
- Tự cài đặt kiểm chứng các thuật toán tối ưu hóa và giảm chiều cốt lõi (GD, Momentum, Mini-batch, Perceptron/Pocket, MLP, PCA, LDA) bằng NumPy, đồng thời chuẩn hóa thiết kế hướng đối tượng với **13 sơ đồ UML 2.5** cho 4 Use Case trọng tâm.
- Tích hợp tầng phòng vệ thông minh khi vận hành thực tế (`classify.py`, kiểm tra độ phủ từ vựng và dịch vòng Việt–Anh), giúp mô hình trở thành công cụ hỗ trợ kiểm duyệt đáng tin cậy và có khả năng giải thích.

### 2. Hướng phát triển
- Nâng cấp bộ phân loại chính sang `LogisticRegression (L-BFGS)` hoặc tinh chỉnh tham số (`alpha`, `learning_rate`, `penalty`) kết hợp *Cross-Validation* và thử nghiệm lọc stopword / *Isotonic Regression*.
- Bổ sung biểu diễn ngữ nghĩa sâu (Embeddings / Pretrained Language Models) để khắc phục hạn chế của túi từ đối với câu châm biếm hoặc mô tả kỹ thuật phức tạp.
- Thu thập tập dữ liệu tiếng Việt chuẩn và dữ liệu hành vi người dùng (tần suất đăng, lịch sử sao) để huấn luyện mô hình đa phương thức phát hiện bot/spam thực chiến.
- Triển khai theo dõi *data drift* và hiệu chuẩn xác suất định kỳ trong môi trường vận hành liên tục.

---

## TÀI LIỆU THAM KHẢO & TÓM TẮT
*(Giữ nguyên `TÀI LIỆU THAM KHẢO` như bản gốc; ở `TÓM TẮT`, thay câu cuối đoạn 3 thành bản nhấn mạnh thành tựu & hé mở cải tiến nhẹ)*:
> Trên 6.062 mẫu test độc lập, mô hình đạt **Accuracy 91,67%**, **Precision 90,47%**, **Recall 93,13%**, **F1-score 91,78%**, **ROC-AUC 0,9760** và **PR-AUC 0,9780** (khoảng tin cậy Bootstrap 95% F1: `[0,9109; 0,9251]`). Đặc biệt, **Platt Scaling** giúp giảm sai số hiệu chuẩn **ECE tới ~96%** (từ `0,1262` xuống `0,0047`) và **Brier score** từ `0,0786` xuống `0,0588`. Hệ thống được chuẩn hóa thiết kế với bộ 13 sơ đồ UML 2.5 và tích hợp tầng luật kiểm soát độ tin cậy khi triển khai API song ngữ; đồng thời đối chiếu thẳng thắn với `LogisticRegression` mặc định (`93,08%`) để làm tiền đề tối ưu hóa ở các phiên bản tiếp theo.
