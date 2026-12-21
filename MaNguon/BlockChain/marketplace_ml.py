"""Định nghĩa leaf hash dùng chung cho sàn và bước xác minh blockchain.

Leaf phiên bản 2 cam kết cả nội dung review đã chuẩn hóa lẫn kết quả ML:
nhóm hiển thị, nhãn nhị phân, xác suất giả và phiên bản model. Nhờ vậy sửa
nhãn/xác suất trong database sẽ làm Merkle root lệch và bước xác minh thất bại.

Module này không truy cập database để cả marketplace.py và blockchain_api.py
dùng được mà không tạo vòng import.
"""

import hashlib

LEAF_VERSION = 2


def leaf_payload(normalized_hash, ml_category, predicted_label,
                 fake_probability, model_version):
    """Ghép chuỗi dữ liệu chuẩn hóa làm đầu vào băm cho một lá Merkle v2.

    - Ép xác suất về 6 số lẻ và khóa cứng thứ tự 6 trường nối bằng ký tự `|`.
    - Chuẩn hóa đầu vào để sàn và bộ xác minh luôn băm ra cùng một chuỗi duy nhất.
    """
    probability = f"{float(fake_probability or 0):.6f}"
    return "|".join(
        [
            f"v{LEAF_VERSION}",
            str(normalized_hash or "").strip().lower(),
            str(ml_category or ""),
            str(int(predicted_label or 0)),
            probability,
            str(model_version or ""),
        ]
    )


def leaf_hash(normalized_hash, ml_category, predicted_label,
              fake_probability, model_version):
    """Tạo mã vân tay SHA-256 đại diện đồng thời cho nội dung review và kết quả AI.

    - Gọi `leaf_payload` để khóa thứ tự trường rồi băm UTF-8 bằng SHA-256 (64 ký tự hex).
    - Nếu ai sửa nội dung, nhãn AI, xác suất hoặc phiên bản model thì mã lá đổi ngay.
    """
    payload = leaf_payload(normalized_hash, ml_category, predicted_label,
                           fake_probability, model_version)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def merkle_root(leaves):
    """Gộp danh sách lá SHA-256 thành một mã Merkle root duy nhất cho cả lô dự đoán.

    - Đổi từng mã hex sang bytes; danh sách rỗng thì trả `None`.
    - Ghép từng cặp kề nhau rồi băm lên tầng trên; tầng lẻ thì nhân đôi phần tử cuối.
    - Lặp đến khi còn 1 nút đỉnh duy nhất (hex 64 ký tự) dùng để niêm phong cả lô.
    """
    hashes = [bytes.fromhex(value) for value in leaves if value]
    if not hashes:
        return None
    while len(hashes) > 1:
        if len(hashes) % 2:
            hashes.append(hashes[-1])
        hashes = [
            hashlib.sha256(hashes[index] + hashes[index + 1]).digest()
            for index in range(0, len(hashes), 2)
        ]
    return hashes[0].hex()
