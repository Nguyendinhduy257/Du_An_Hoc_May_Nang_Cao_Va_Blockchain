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
    """Chuỗi canonical cho một leaf; thứ tự trường cố định theo phiên bản."""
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
    """SHA-256 hex của payload; đúng định dạng 64 ký tự hex mà Merkle dùng."""
    payload = leaf_payload(normalized_hash, ml_category, predicted_label,
                           fake_probability, model_version)
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def merkle_root(leaves):
    """Merkle root kiểu Bitcoin (nhân đôi lá lẻ); cùng thuật toán với verifier."""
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
