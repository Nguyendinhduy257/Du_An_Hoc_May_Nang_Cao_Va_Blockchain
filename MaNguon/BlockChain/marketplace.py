"""Backend cho sàn thương mại điện tử giả lập tích hợp phân loại Review ML & lưu vết Blockchain."""

import csv
import hashlib
import hmac
import json
import math
import os
import random
import secrets
import threading
import time
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import db
from classify import (
    CATEGORY_BOT_BOOST,
    CATEGORY_DUPLICATE,
    CATEGORY_FAKE,
    CATEGORY_GENUINE,
    CATEGORY_LOW_CONTENT,
    classify_review,
    normalize_text,
    render_reason,
)
from config import (
    CALIBRATION_EPSILON,
    MARKETPLACE_SCHEMA_PATH,
    MIN_KNOWN_TOKEN_RATIO,
    RAW_CSV_PATH,
    TRANSLATE_ENABLED,
)
from marketplace_catalog import (
    CATALOG as TECH_CATALOG,
    deterministic_price,
    get_shop_for_category,
    image_url as catalog_image_url,
)
from marketplace_ml import leaf_hash as ml_leaf_hash, merkle_root as ml_merkle_root
from translate import text_similarity, translate_to_english

SESSIONS = {}
SESSION_LOCK = threading.Lock()
PROVENANCE_LOCK = threading.Lock()
WORKER_STOP = threading.Event()

MODEL_BUNDLE = None
PREDICTOR = None
MODEL_VERSION = "V1"
MODEL_META = {
    "version_tag": "V1",
    "algorithm_label": "Logistic Regression (SGD)",
    "artifact_sha256": "",
    "threshold": None,
}

SCAN_CHUNK_SIZE = 500
BATCH_MAX_REVIEWS = 1000
SQL_ID_CHUNK_SIZE = 2000

# Cấu hình bộ giả lập khách hàng thực tế (100 review/giờ ~ 36 giây/lượt)
SIM_MAX_CUSTOMERS = 100
SIM_INITIAL_CUSTOMERS = 40
SIM_REVIEWS_PER_HOUR = 100
SIM_INTERVAL_MIN_SECONDS = 28.0
SIM_INTERVAL_MAX_SECONDS = 44.0
SIM_REGISTER_PROBABILITY = 0.25
SIM_LOG_MAX_ITEMS = 40

SIM_LOCK = threading.Lock()
SIM_THREAD = None
SIM_STATE = {
    "enabled": True,
    "rate_per_hour": SIM_REVIEWS_PER_HOUR,
    "max_customers": SIM_MAX_CUSTOMERS,
    "total_reviews_created": 0,
    "total_orders_created": 0,
    "total_accounts_registered": 0,
    "reset_count": 0,
    "last_run_at": None,
    "last_error": None,
    "seq": 0,
}
SIM_LOG = []

SIM_PRIORITY_NAMES = [
    "Nguyễn Hồng Phong",
    "Nguyễn Văn Luận",
    "Nguyễn Xuân Bách",
    "Nguyễn Minh Trang",
    "Lê Huy Bách",
    "Nguyễn Văn Toàn",
    "Nguyễn Văn Đoàn",
    "Phạm Tú Tài",
    "Phạm Thị Phượng",
    "Nguyễn Việt Anh",
    "Bắc Trung Bắc",
    "Trần Ngọc Trần",
    "Lê Quý Đạt",
    "Trần Minh Quân",
    "Phạm Quốc Bảo",
    "Hoàng Thảo Vy",
    "Vũ Đức Mạnh",
    "Đặng Thu Hà",
    "Bùi Quang Huy",
    "Đỗ Khánh Linh",
    "Ngô Tuấn Kiệt",
    "Dương Minh Khôi",
    "Lý Thanh Tùng",
    "Võ Ngọc Trâm",
    "Trương Gia Huy",
    "Phan Bảo Ngọc",
    "Tạ Minh Đức",
    "Mai Phương Anh",
    "Đinh Hoàng Nam",
    "Lương Thùy Dương",
    "Cao Tiến Dũng",
    "Đoàn Hải Yến",
    "Tô Văn Hùng",
    "Lâm Khánh Chi",
    "Kiều Anh Tuấn",
    "Châu Mỹ Duyên",
    "Quách Minh Trí",
    "Hà Lan Phương",
    "Tăng Quốc Cường",
    "Vương Thanh Thảo",
]

_SIM_FIRST_NAMES = ["Nguyễn", "Trần", "Lê", "Phạm", "Hoàng", "Vũ", "Đặng", "Bùi", "Đỗ", "Ngô", "Dương", "Phan"]
_SIM_MIDDLE_NAMES = ["Văn", "Thị", "Minh", "Quốc", "Hồng", "Xuân", "Huy", "Tú", "Việt", "Ngọc", "Quý", "Đức"]
_SIM_LAST_NAMES = ["Phong", "Luận", "Bách", "Trang", "Toàn", "Đoàn", "Tài", "Phượng", "Anh", "Đạt", "Quân", "Huy", "Linh", "Nam", "Dũng", "Vy"]

SIM_REVIEW_TEMPLATES = [
    # Review thật chi tiết (tiếng Việt & tiếng Anh)
    (5, "Dùng gần 2 tuần thấy pin rất ổn định, hoàn thiện chắc chắn và giao hàng đóng gói cẩn thận."),
    (4, "Sản phẩm đúng mô tả, chất lượng xứng đáng tầm giá, chỉ có hộp ngoài hơi móp nhẹ lúc vận chuyển."),
    (5, "Bought this last week for daily work. Build quality feels solid and setup took under five minutes."),
    (4, "Good value for the price. Performance matches the specs, though the cable included is a bit short."),
    (3, "Dùng tạm ổn cho nhu cầu cơ bản, nhiệt độ hơi ấm khi chạy lâu nhưng chưa gặp lỗi vặt."),
    (2, "Hơi thất vọng về thời lượng pin thực tế thấp hơn quảng cáo, shop hỗ trợ đổi trả khá chậm."),
    (5, "Very reliable device so far. Battery lasts two full days and customer support answered quickly."),
    (4, "Kết nối ổn định, màn hình sắc nét, mua đúng đợt giảm giá nên rất hài lòng."),
    # Review ngắn/nghi seeding/bot để Admin thấy ML phân loại đa dạng
    (5, "Great product! Best ever! Highly recommend!"),
    (5, "Good good good 5 stars best shop!"),
    (5, "Sản phẩm tuyệt vời quá trời luôn mua ngay nhé 5 sao!"),
    (5, "Love it love it works great fast shipping!"),
]
INDEXES_ENSURED = False
SCAN_LOCK = threading.Lock()
SCAN_THREAD = None
SCAN_STATE = {
    "running": False,
    "phase": "idle",
    "processed": 0,
    "total": 0,
    "percent": 0.0,
    "batches_created": 0,
    "last_batch_id": None,
    "last_batch_key": None,
    "proposed_counts": {},
    "started_at": None,
    "finished_at": None,
    "message": "Sẵn sàng quét các bài review mới chưa phân loại.",
    "error": None,
}

ML_CATEGORY_LABELS = {
    CATEGORY_GENUINE: "Review thật · Hữu ích",
    CATEGORY_FAKE: "Nghi review giả",
    CATEGORY_BOT_BOOST: "Nghi bot · Nâng sao",
    CATEGORY_DUPLICATE: "Spam · Trùng lặp",
    CATEGORY_LOW_CONTENT: "Ít nội dung",
}

ALL_ML_CATEGORIES = (
    CATEGORY_GENUINE,
    CATEGORY_FAKE,
    CATEGORY_BOT_BOOST,
    CATEGORY_DUPLICATE,
    CATEGORY_LOW_CONTENT,
)

# Ánh xạ danh mục gốc trong dataset tiếng Anh sang 8 nhóm sản phẩm công nghệ của sàn
CSV_CATEGORY_TO_TECH = {
    "Electronics_5": "Thiết bị di động & máy tính cá nhân",
    "Books_5": "Thiết bị di động & máy tính cá nhân",
    "Kindle_Store_5": "Thiết bị di động & máy tính cá nhân",
    "Movies_and_TV_5": "Thiết bị âm thanh & hình ảnh",
    "Home_and_Kitchen_5": "Nhà thông minh & an ninh",
    "Tools_and_Home_Improvement_5": "Nhà thông minh & an ninh",
    "Sports_and_Outdoors_5": "Thiết bị đeo thông minh",
    "Clothing_Shoes_and_Jewelry_5": "Thiết bị đeo thông minh",
    "Toys_and_Games_5": "Linh kiện & phụ kiện máy tính",
    "Pet_Supplies_5": "Sức khỏe & giao thông thông minh",
}

DATASET_CUSTOMER_NAMES = [
    "Trần Hoàng Nam", "Lê Thu Hà", "Phạm Quốc Bảo", "Võ Minh Khôi", "Đặng Ngọc Ánh",
    "Bùi Thanh Tùng", "Hoàng Gia Huy", "Ngô Phương Thảo", "Đỗ Tuấn Kiệt", "Dương Khánh Linh",
    "Lý Minh Tuấn", "Vũ Hải Yến", "Phan Đức Anh", "Trịnh Bảo Châu", "Đinh Quang Vinh",
    "Hồ Thanh Trúc", "Mai Xuân Trường", "Cao Nhật Minh", "Lương Mỹ Duyên", "Tạ Quốc Hưng",
    "Nguyễn Hải Đăng", "Trần Khánh Vy", "Lê Minh Nhật", "Phạm Thanh Hằng", "Võ Quốc Khánh",
    "Đặng Tuấn Anh", "Bùi Ngọc Mai", "Hoàng Minh Đức", "Ngô Gia Bảo", "Đỗ Thu Trang",
    "Dương Hoàng Long", "Lý Thảo Nhi", "Vũ Quốc Toàn", "Phan Minh Châu", "Trịnh Hoàng Quân",
    "Đinh Thu Thủy", "Hồ Anh Tuấn", "Mai Phương Anh", "Cao Minh Triết", "Lương Quốc Việt",
    "Tạ Bích Ngọc", "Nguyễn Quốc Đạt", "Trần Minh Thư", "Lê Hoàng Phúc", "Phạm Bảo Ngọc",
    "Võ Thanh Sơn", "Đặng Minh Tâm", "Bùi Khánh Hòa", "Hoàng Thảo Vy", "Ngô Quốc Trung",
    "Đỗ Minh Khang", "Dương Thu Hiền", "Lý Gia Hưng", "Vũ Ngọc Hân", "Phan Tuấn Dũng",
    "Trịnh Thanh Hương", "Đinh Minh Quân", "Hồ Bảo Trâm", "Mai Quốc Huy", "Cao Thu Phương",
]


def _say(step, detail):
    print(f"[MARKETPLACE:{step}] {detail}", flush=True)


def configure_model(bundle, predictor, model_version=None, model_info=None):
    global MODEL_BUNDLE, PREDICTOR, MODEL_VERSION, MODEL_META
    MODEL_BUNDLE = bundle
    PREDICTOR = predictor
    if model_version:
        MODEL_VERSION = str(model_version).strip()
    if isinstance(model_info, dict):
        MODEL_META = {
            "version_tag": str(model_info.get("version_tag") or MODEL_VERSION),
            "algorithm_label": str(model_info.get("algorithm_label") or model_info.get("algorithm") or "Logistic Regression"),
            "artifact_sha256": str(model_info.get("artifact_sha256") or ""),
            "threshold": model_info.get("threshold"),
        }
    elif isinstance(bundle, dict):
        MODEL_META = {
            "version_tag": MODEL_VERSION,
            "algorithm_label": str(bundle.get("algorithm") or MODEL_META.get("algorithm_label") or "Logistic Regression"),
            "artifact_sha256": str(bundle.get("artifact_sha256") or MODEL_META.get("artifact_sha256") or ""),
            "threshold": bundle.get("threshold"),
        }


def _hash_password(password, salt=None):
    salt = salt or secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return f"{salt}${digest}"


def _verify_password(password, stored):
    if "$" not in str(stored):
        return False
    salt, expected = stored.split("$", 1)
    return hmac.compare_digest(_hash_password(password, salt), f"{salt}${expected}")


def _user_blockchain_identity(email, role="customer", account_kind="human"):
    """Tạo địa chỉ ví `0x...` và mã định danh SHA-256 mô phỏng cố định cho tài khoản.

    - Chuẩn hóa email về chữ thường rồi ghép vai trò và loại tài khoản làm chuỗi gốc.
    - Băm chuỗi gốc ra `identity_hash` (64 hex) và băm thêm tiền tố `wallet:` lấy 40 hex.
    - Giữ định danh ổn định qua các lần khởi động, không dùng khóa riêng/ví mạng công khai.
    """
    normalized_email = str(email or "").strip().lower()
    seed = f"trustreview-user:v1:{normalized_email}:{role}:{account_kind}".encode("utf-8")
    identity_hash = hashlib.sha256(seed).hexdigest()
    wallet_address = "0x" + hashlib.sha256(b"wallet:" + seed).hexdigest()[:40]
    return wallet_address, identity_hash


def _review_hash(text):
    cleaned = unicodedata.normalize("NFC", normalize_text(text))
    return hashlib.sha256(cleaned.encode("utf-8")).hexdigest()


def _json(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _read_body(handler):
    length = min(int(handler.headers.get("Content-Length", "0") or 0), 2_000_000)
    raw = handler.rfile.read(length) if length else b"{}"
    data = json.loads(raw.decode("utf-8"))
    if not isinstance(data, dict):
        raise ValueError("Payload JSON phải là object")
    return data


def _token(handler):
    auth = handler.headers.get("Authorization", "")
    if auth.lower().startswith("bearer "):
        return auth[7:].strip()
    return handler.headers.get("X-Marketplace-Token", "").strip()


def _current_user(cursor, handler):
    token = _token(handler)
    if not token:
        return None
    with SESSION_LOCK:
        user_id = SESSIONS.get(token)
    if not user_id:
        return None
    cursor.execute(
        """SELECT id, display_name, email, role, account_kind, is_active, wallet_address, identity_hash
           FROM marketplace_users WHERE id = %s""",
        (user_id,),
    )
    row = cursor.fetchone()
    if not row or not row[5]:
        return None
    wallet, id_hash = row[6], row[7]
    if not wallet or not id_hash:
        wallet, id_hash = _user_blockchain_identity(row[2], row[3], row[4])
    return {
        "id": int(row[0]),
        "display_name": row[1],
        "email": row[2],
        "role": row[3],
        "account_kind": row[4],
        "wallet_address": wallet,
        "identity_hash": (id_hash or "").strip(),
    }


def _require_user(cursor, handler, role=None):
    user = _current_user(cursor, handler)
    if user is None:
        return None, (401, {"error": "Bạn cần đăng nhập để thực hiện thao tác này."})
    if role and user["role"] != role:
        return None, (403, {"error": "Tài khoản hiện tại không có quyền quản trị chức năng này."})
    return user, None


def _public_user(user):
    return {
        "id": user["id"],
        "display_name": user["display_name"],
        "email": user["email"],
        "role": user["role"],
        "account_kind": user.get("account_kind", "human"),
        "wallet_address": user.get("wallet_address"),
        "identity_hash": user.get("identity_hash"),
    }


def _get_meta(cursor, key):
    cursor.execute("SELECT value FROM marketplace_system_meta WHERE key = %s", (key,))
    row = cursor.fetchone()
    return row[0] if row else None


def _set_meta(cursor, key, value):
    cursor.execute(
        """INSERT INTO marketplace_system_meta(key, value, updated_at)
           VALUES (%s, %s, now())
           ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()""",
        (key, str(value)),
    )


def _notify(cursor, event_type, title, message, entity_type=None, entity_id=None):
    cursor.execute(
        """INSERT INTO marketplace_notifications(event_type, title, message, entity_type, entity_id)
           VALUES (%s, %s, %s, %s, %s) RETURNING id""",
        (event_type, title, message, entity_type, entity_id),
    )
    row = cursor.fetchone()
    return int(row[0]) if row else None


def _notify_blockchain(cursor, level, title, message, source="marketplace", ref_kind=None, ref_id=None):
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS blockchain_notifications (
            id BIGSERIAL PRIMARY KEY,
            level TEXT NOT NULL DEFAULT 'info',
            title TEXT NOT NULL,
            message TEXT NOT NULL,
            source TEXT,
            ref_kind TEXT,
            ref_id TEXT,
            is_read BOOLEAN NOT NULL DEFAULT FALSE,
            resolved_at TIMESTAMPTZ,
            resolution_action TEXT,
            resolution_note TEXT,
            created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        )"""
    )
    cursor.execute(
        """INSERT INTO blockchain_notifications(level, title, message, source, ref_kind, ref_id)
           VALUES (%s, %s, %s, %s, %s, %s)""",
        (level, str(title)[:200], str(message), source, ref_kind, str(ref_id) if ref_id is not None else None),
    )


def _notification_query_link(event_type, entity_type, entity_id):
    """Sinh đường dẫn truy vấn trực tiếp đính kèm cho từng thông báo của Admin."""
    etype = str(entity_type or "").strip()
    eid = int(entity_id) if entity_id is not None else None

    if event_type == "ml_scan_report" or etype == "scan_batch":
        return {
            "tab": "reviews",
            "label": f"Mở danh sách duyệt ML{f' (Lô #{eid})' if eid else ''}",
            "params": {"batch_id": eid} if eid else {},
        }
    if etype == "complaint" or event_type.startswith("complaint"):
        return {
            "tab": "complaints",
            "label": f"Mở Report #{eid}" if eid else "Mở danh sách Report",
            "params": {"complaint_id": eid} if eid else {},
        }
    if etype == "review" and eid:
        return {
            "tab": "provenance",
            "label": f"Truy vấn nguồn gốc Review #{eid}",
            "params": {"review_id": eid},
        }
    if etype == "product" and eid:
        return {
            "tab": "provenance",
            "label": f"Truy vấn Shop & Sản phẩm #{eid}",
            "params": {"product_id": eid},
        }
    if etype == "user" and eid:
        return {
            "tab": "provenance",
            "label": f"Truy vấn tài khoản KH #{eid}",
            "params": {"user_id": eid},
        }
    if etype == "order" and eid:
        return {
            "tab": "provenance",
            "label": f"Truy vấn khách đặt Đơn #{eid}",
            "params": {"order_id": eid},
        }
    if event_type == "reviews_reset":
        return {
            "tab": "reviews",
            "label": "Mở Quét sàn & Dự đoán ML",
            "params": {},
        }
    return {
        "tab": "provenance",
        "label": "Mở tra cứu nguồn gốc",
        "params": {},
    }


def _event_and_provenance(cursor, review_id, product_id, actor_id, event_type, content_hash, old_status=None, new_status=None, details=None):
    """Ghi sự kiện nghiệp vụ và nối thêm một mắt xích mới vào chuỗi băm Provenance.

    - Lưu sự kiện gốc vào `marketplace_review_events` để lấy `event_id` và `occurred_at`.
    - Dùng `PROVENANCE_LOCK` đọc `record_hash` cuối cùng tránh 2 luồng đứt mắt xích.
    - Đóng JSON 6 trường (`sort_keys=True`), băm SHA-256 ra `record_hash` rồi chèn sổ.
    - Trả `record_hash` vừa niêm phong để hàm gọi đối chiếu hoặc hiển thị.
    """
    payload_dict = details or {}
    cursor.execute(
        """INSERT INTO marketplace_review_events(review_id, product_id, actor_id, event_type, old_status, new_status, details)
           VALUES (%s, %s, %s, %s, %s, %s, %s::jsonb) RETURNING id, occurred_at""",
        (review_id, product_id, actor_id, event_type, old_status, new_status, json.dumps(payload_dict, ensure_ascii=False)),
    )
    event_id, occurred_at = cursor.fetchone()
    # Khóa tuần tự hóa khi đọc đuôi chuỗi và ghi mắt xích mới để giữ liên kết liền mạch.
    with PROVENANCE_LOCK:
        cursor.execute("SELECT record_hash FROM marketplace_provenance ORDER BY id DESC LIMIT 1")
        prev = cursor.fetchone()
        previous_hash = prev[0].strip() if prev and prev[0] else None
        payload = json.dumps(
            {
                "review_id": review_id,
                "event_id": int(event_id),
                "content_hash": content_hash,
                "previous_record_hash": previous_hash,
                "event_type": event_type,
                "occurred_at": occurred_at.astimezone(timezone.utc).isoformat(),
            },
            sort_keys=True,
        )
        record_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        cursor.execute(
            """INSERT INTO marketplace_provenance(review_id, event_id, content_hash, previous_record_hash, record_hash, event_type, payload_text, sealed_payload_text)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (review_id, event_id, content_hash, previous_hash, record_hash, event_type, payload, payload),
        )
    return record_hash


def _create_prediction_batch(cursor, source_file, source, review_count=0, file_sha256=None, batch_key=None):
    """Mở một lô dự đoán ML mới (`leaf_version=2`) để gom lá trước khi tính Merkle root.

    - Tự sinh `batch_key` theo thời gian UTC + hậu tố ngẫu nhiên nếu không truyền sẵn.
    - Chèn dòng vào `marketplace_prediction_batches` và trả `(batch_id, batch_key)`.
    """
    key = batch_key or f"{source}-{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}-{secrets.token_hex(3)}"
    cursor.execute(
        """INSERT INTO marketplace_prediction_batches(batch_key, source_file, file_sha256, model_version, source, review_count, leaf_version)
           VALUES (%s, %s, %s, %s, %s, %s, 2) RETURNING id, batch_key""",
        (key, source_file, file_sha256, MODEL_VERSION, source, int(review_count)),
    )
    row = cursor.fetchone()
    return int(row[0]), row[1]


def _batch_snapshot_rows(cursor, batch_id):
    """Đọc toàn bộ bản ghi nguồn của một lô để dựng cả lá Merkle v2 lẫn bản chụp khôi phục."""
    cursor.execute(
        """SELECT p.id, r.id, r.normalized_hash, r.ml_category,
                  p.predicted_label, p.fake_probability, p.model_version
           FROM marketplace_predictions p
           JOIN marketplace_reviews r ON r.id = p.review_id
           WHERE p.batch_id = %s AND r.removed_at IS NULL
           ORDER BY p.id""",
        (batch_id,),
    )
    rows = []
    for pred_id, rev_id, norm_hash, ml_cat, pred_lbl, fake_prob, model_ver in cursor.fetchall():
        rows.append(
            {
                "pred_id": int(pred_id),
                "review_id": int(rev_id),
                "normalized_hash": str(norm_hash or "").strip(),
                "ml_category": ml_cat,
                "predicted_label": int(pred_lbl) if pred_lbl is not None else 0,
                "fake_probability": float(fake_prob) if fake_prob is not None else 0.0,
                "model_version": str(model_ver or ""),
            }
        )
    return rows


def _batch_leaves(cursor, batch_id):
    """Dựng danh sách lá Merkle v2 cho toàn bộ review còn hiệu lực trong một lô.

    - Đọc các dòng chưa bị gỡ (`removed_at IS NULL`) theo đúng thứ tự `p.id`.
    - Băm từng dòng qua `ml_leaf_hash` (nội dung + nhóm + nhãn + xác suất + model).
    """
    return [
        ml_leaf_hash(
            row["normalized_hash"],
            row["ml_category"],
            row["predicted_label"],
            row["fake_probability"],
            row["model_version"],
        )
        for row in _batch_snapshot_rows(cursor, batch_id)
    ]


def _refresh_batch_merkle_root(cursor, batch_id):
    """Tính lại và lưu `merkle_root` v2 cùng bản chụp gốc (`sealed_snapshot`) của lô.

    - Gom dữ liệu qua `_batch_snapshot_rows`, băm lá v2 rồi tính đỉnh `ml_merkle_root`.
    - Cập nhật `review_count`, `leaf_version=2`, `merkle_root` và `sealed_snapshot`.
    """
    if not batch_id:
        return None
    snapshot = _batch_snapshot_rows(cursor, int(batch_id))
    leaves = [
        ml_leaf_hash(
            row["normalized_hash"],
            row["ml_category"],
            row["predicted_label"],
            row["fake_probability"],
            row["model_version"],
        )
        for row in snapshot
    ]
    root = ml_merkle_root(leaves)
    cursor.execute(
        """UPDATE marketplace_prediction_batches
           SET review_count = %s,
               leaf_version = 2,
               merkle_root = %s,
               sealed_snapshot = %s::jsonb
           WHERE id = %s""",
        (len(leaves), root, json.dumps(snapshot, ensure_ascii=False), int(batch_id)),
    )
    return root


def _ensure_performance_indexes(cursor):
    """Đảm bảo các index khóa ngoại và quét lô tồn tại trên cả volume DB cũ để tránh full-scan gây timeout."""
    global INDEXES_ENSURED
    if INDEXES_ENSURED:
        return
    statements = (
        "CREATE INDEX IF NOT EXISTS marketplace_predictions_review_idx ON marketplace_predictions(review_id)",
        "CREATE INDEX IF NOT EXISTS marketplace_reviews_scan_batch_idx ON marketplace_reviews(scan_batch_id)",
        "CREATE INDEX IF NOT EXISTS marketplace_reviews_unscanned_idx ON marketplace_reviews(id) WHERE removed_at IS NULL AND ml_status = 'not_processed'",
        "CREATE INDEX IF NOT EXISTS marketplace_review_events_review_idx ON marketplace_review_events(review_id)",
        "CREATE INDEX IF NOT EXISTS marketplace_complaints_review_idx ON marketplace_complaints(review_id)",
        "CREATE INDEX IF NOT EXISTS marketplace_provenance_event_idx ON marketplace_provenance(event_id)",
    )
    for sql_stmt in statements:
        cursor.execute(sql_stmt)
    INDEXES_ENSURED = True


def _refresh_review_batch_merkle_roots(cursor, review_ids, direct_batch_ids=None):
    """Tìm tất cả lô bị ảnh hưởng bởi tập review vừa sửa để niêm phong lại Merkle root.

    - Khởi tạo từ `direct_batch_ids`, sau đó tra thêm lô theo `review_ids` (chia cụm).
    - Gọi `_refresh_batch_merkle_root` cho từng `batch_id` không trùng lặp.
    """
    batch_ids = {int(bid) for bid in (direct_batch_ids or []) if bid is not None}
    ids = sorted({int(rid) for rid in (review_ids or []) if rid is not None})
    for start in range(0, len(ids), SQL_ID_CHUNK_SIZE):
        chunk = ids[start : start + SQL_ID_CHUNK_SIZE]
        placeholders = ",".join(["%s"] * len(chunk))
        cursor.execute(
            f"""SELECT DISTINCT batch_id
                FROM marketplace_predictions
                WHERE review_id IN ({placeholders}) AND batch_id IS NOT NULL""",
            chunk,
        )
        for (batch_id,) in cursor.fetchall():
            if batch_id is not None:
                batch_ids.add(int(batch_id))
    for batch_id in sorted(batch_ids):
        _refresh_batch_merkle_root(cursor, batch_id)


def _ensure_users_and_identities(cursor):
    """Đảm bảo 4 tài khoản nội bộ (Admin, Owner, Auditor, Verifier), Khách mẫu và 60 KH tồn tại."""
    admin_wallet, admin_hash = _user_blockchain_identity("admin@marketplace.local", "admin", "sample")
    owner_wallet, owner_hash = _user_blockchain_identity("owner@marketplace.local", "owner", "sample")
    auditor_wallet, auditor_hash = _user_blockchain_identity("auditor@marketplace.local", "auditor", "sample")
    verifier_wallet, verifier_hash = _user_blockchain_identity("verifier@marketplace.local", "verifier", "sample")
    customer_wallet, customer_hash = _user_blockchain_identity("khachhang@marketplace.local", "customer", "sample")

    base_accounts = [
        ("Quản trị sàn", "admin@marketplace.local", "Admin@123", "SK-ADMIN-2026", "admin", "sample", admin_wallet, admin_hash),
        ("Chủ sở hữu hệ thống (Owner)", "owner@marketplace.local", "Owner@123", "SK-OWNER-2026", "owner", "sample", owner_wallet, owner_hash),
        ("Kiểm toán viên (Auditor)", "auditor@marketplace.local", "Auditor@123", "SK-AUDITOR-2026", "auditor", "sample", auditor_wallet, auditor_hash),
        ("Người xác thực (Verifier)", "verifier@marketplace.local", "Verifier@123", "SK-VERIFIER-2026", "verifier", "sample", verifier_wallet, verifier_hash),
        ("Nguyễn Đình Duy", "khachhang@marketplace.local", "KhachHang@123", None, "customer", "sample", customer_wallet, customer_hash),
    ]
    cursor.execute("ALTER TABLE marketplace_users ADD COLUMN IF NOT EXISTS secret_key_hash TEXT")
    for name, email, password, secret_key, role, kind, wallet, id_hash in base_accounts:
        secret_hash = _hash_password(secret_key) if secret_key else None
        cursor.execute(
            """INSERT INTO marketplace_users(display_name, email, password_hash, secret_key_hash, role, account_kind, wallet_address, identity_hash, is_active)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s, TRUE)
               ON CONFLICT (email) DO UPDATE
               SET display_name = CASE
                       WHEN marketplace_users.email = 'khachhang@marketplace.local'
                        AND marketplace_users.display_name = 'Nguyễn Minh Anh'
                       THEN EXCLUDED.display_name
                       ELSE marketplace_users.display_name
                   END,
                   wallet_address = COALESCE(marketplace_users.wallet_address, EXCLUDED.wallet_address),
                   identity_hash = COALESCE(marketplace_users.identity_hash, EXCLUDED.identity_hash),
                   secret_key_hash = COALESCE(marketplace_users.secret_key_hash, EXCLUDED.secret_key_hash),
                   is_active = TRUE""",
            (name, email, _hash_password(password), secret_hash, role, kind, wallet, id_hash),
        )

    dataset_pwd = _hash_password("Dataset@123")
    for idx, full_name in enumerate(DATASET_CUSTOMER_NAMES, start=1):
        email = f"khach{idx:02d}@blockchain-id.local"
        wallet, id_hash = _user_blockchain_identity(email, "customer", "dataset")
        cursor.execute(
            """INSERT INTO marketplace_users(display_name, email, password_hash, role, account_kind, wallet_address, identity_hash, is_active)
               VALUES (%s, %s, %s, 'customer', 'dataset', %s, %s, TRUE)
               ON CONFLICT (email) DO UPDATE
               SET display_name = EXCLUDED.display_name,
                   wallet_address = EXCLUDED.wallet_address,
                   identity_hash = EXCLUDED.identity_hash""",
            (full_name, email, dataset_pwd, wallet, id_hash),
        )

    # Bổ sung ví & identity_hash cho mọi tài khoản cũ chưa có
    cursor.execute("SELECT id, email, role, account_kind FROM marketplace_users WHERE wallet_address IS NULL OR identity_hash IS NULL")
    for uid, email, role, kind in cursor.fetchall():
        wallet, id_hash = _user_blockchain_identity(email, role, kind)
        cursor.execute(
            "UPDATE marketplace_users SET wallet_address = %s, identity_hash = %s WHERE id = %s",
            (wallet, id_hash, int(uid)),
        )


def _ensure_shops_and_catalog(cursor):
    """Đảm bảo 50 sản phẩm công nghệ thuộc 8 Shop chính hãng luôn đầy đủ và gắn mã định danh Blockchain."""
    cursor.execute("SELECT id FROM marketplace_users WHERE role = 'admin' ORDER BY id LIMIT 1")
    admin_row = cursor.fetchone()
    admin_id = int(admin_row[0]) if admin_row else None

    # Chỉ giữ đúng 50 sản phẩm chuẩn trong danh mục; dữ liệu giả lập KH được quản lý theo vòng 100 KH.
    cursor.execute("DELETE FROM marketplace_products WHERE is_simulated = TRUE")

    cursor.execute("SELECT id, name, category FROM marketplace_products ORDER BY id")
    existing_by_name = {row[1]: int(row[0]) for row in cursor.fetchall()}

    for item in TECH_CATALOG:
        shop = get_shop_for_category(item["category"])
        price = deterministic_price(item["slug"], *item["price"])
        img = catalog_image_url(item["img"])
        if item["name"] in existing_by_name:
            pid = existing_by_name[item["name"]]
            cursor.execute(
                """UPDATE marketplace_products
                   SET category = %s,
                       description = %s,
                       image_url = %s,
                       shop_code = %s,
                       shop_name = %s,
                       shop_wallet = %s,
                       shop_hash = %s,
                       status = 'active',
                       is_simulated = FALSE,
                       deleted_at = NULL
                   WHERE id = %s""",
                (
                    item["category"],
                    item["desc"],
                    img,
                    shop["shop_code"],
                    shop["shop_name"],
                    shop["shop_wallet"],
                    shop["shop_hash"],
                    pid,
                ),
            )
        else:
            cursor.execute(
                """INSERT INTO marketplace_products(
                       seller_id, shop_code, shop_name, shop_wallet, shop_hash,
                       category, name, description, price, image_url, status, is_simulated
                   )
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, 'active', FALSE)""",
                (
                    admin_id,
                    shop["shop_code"],
                    shop["shop_name"],
                    shop["shop_wallet"],
                    shop["shop_hash"],
                    item["category"],
                    item["name"],
                    item["desc"],
                    price,
                    img,
                ),
            )

    # Cập nhật mọi sản phẩm còn thiếu thông tin shop
    cursor.execute("SELECT id, category FROM marketplace_products WHERE shop_code IS NULL OR shop_hash IS NULL")
    for pid, category in cursor.fetchall():
        shop = get_shop_for_category(category)
        cursor.execute(
            """UPDATE marketplace_products
               SET shop_code = %s, shop_name = %s, shop_wallet = %s, shop_hash = %s
               WHERE id = %s""",
            (shop["shop_code"], shop["shop_name"], shop["shop_wallet"], shop["shop_hash"], int(pid)),
        )


def _seed_sample_customer_order(cursor):
    """Đảm bảo tài khoản khách mẫu có sẵn 1 đơn hàng đã giao để trải nghiệm viết review ngay."""
    cursor.execute("SELECT id FROM marketplace_users WHERE email = 'khachhang@marketplace.local'")
    buyer_row = cursor.fetchone()
    if not buyer_row:
        return
    buyer_id = int(buyer_row[0])
    cursor.execute("SELECT count(*) FROM marketplace_orders WHERE buyer_id = %s", (buyer_id,))
    if int(cursor.fetchone()[0]) > 0:
        return
    cursor.execute("SELECT id, name, price FROM marketplace_products WHERE status = 'active' ORDER BY id LIMIT 2")
    products = cursor.fetchall()
    if not products:
        return
    total = sum(float(p[2]) for p in products)
    cursor.execute(
        """INSERT INTO marketplace_orders(buyer_id, status, total_amount, is_simulated, delivered_at)
           VALUES (%s, 'delivered', %s, FALSE, now()) RETURNING id""",
        (buyer_id, total),
    )
    order_id = int(cursor.fetchone()[0])
    for pid, pname, price in products:
        cursor.execute(
            """INSERT INTO marketplace_order_items(order_id, product_id, product_name_snapshot, quantity, unit_price)
               VALUES (%s, %s, %s, 1, %s)""",
            (order_id, int(pid), pname, price),
        )


def _import_csv_reviews_unscanned(connection, update_scan_state=False):
    """Đọc toàn bộ review từ CSV gốc vào sàn ở trạng thái CHƯA QUÉT ML (not_processed, ml_category=NULL)."""
    if not RAW_CSV_PATH.exists():
        _say("CSV", f"Không tìm thấy {RAW_CSV_PATH}; bỏ qua nạp CSV.")
        return 0

    cursor = connection.cursor()
    try:
        cursor.execute("SELECT id, category FROM marketplace_products WHERE status = 'active' ORDER BY id")
        product_rows = cursor.fetchall()
        if not product_rows:
            return 0
        all_product_ids = [int(r[0]) for r in product_rows]
        products_by_cat = {}
        for pid, cat in product_rows:
            products_by_cat.setdefault(cat, []).append(int(pid))

        cursor.execute("SELECT id FROM marketplace_users WHERE account_kind = 'dataset' ORDER BY id")
        dataset_user_ids = [int(r[0]) for r in cursor.fetchall()]
        if not dataset_user_ids:
            cursor.execute("SELECT id FROM marketplace_users WHERE role = 'customer' ORDER BY id")
            dataset_user_ids = [int(r[0]) for r in cursor.fetchall()]

        inserted = 0
        chunk_rows = []
        with open(RAW_CSV_PATH, "r", encoding="utf-8", newline="") as file:
            reader = csv.DictReader(file)
            for row_number, row in enumerate(reader, start=1):
                content = " ".join(str(row.get("text_") or row.get("text") or "").split())
                if not content:
                    continue
                try:
                    rating = max(1, min(5, int(round(float(row.get("rating", 5))))))
                except (TypeError, ValueError):
                    rating = 5

                raw_cat = str(row.get("category") or "").strip()
                tech_cat = CSV_CATEGORY_TO_TECH.get(raw_cat)
                candidate_pids = products_by_cat.get(tech_cat) or all_product_ids
                digest = _review_hash(content)
                digest_num = int(digest[:8], 16)
                product_id = candidate_pids[(row_number + digest_num) % len(candidate_pids)]
                user_id = dataset_user_ids[(row_number * 7 + digest_num) % len(dataset_user_ids)] if dataset_user_ids else None
                source_label = str(row.get("label") or "").strip() or None

                chunk_rows.append((product_id, user_id, row_number, content, digest, rating, source_label))
                if len(chunk_rows) >= 2000:
                    inserted += _flush_csv_chunk(cursor, chunk_rows)
                    connection.commit()
                    chunk_rows.clear()
                    if update_scan_state:
                        with SCAN_LOCK:
                            SCAN_STATE["message"] = (
                                f"Đang nạp lại dữ liệu gốc... đã tạo {inserted:,} bài review chờ quét ML."
                            )

            if chunk_rows:
                inserted += _flush_csv_chunk(cursor, chunk_rows)
                connection.commit()
                chunk_rows.clear()

        _say("CSV", f"Đã nạp {inserted} bài review gốc ở trạng thái chờ quét ML (not_processed).")
        return inserted
    finally:
        cursor.close()


def _flush_csv_chunk(cursor, rows):
    values_sql = ",".join(["(%s, %s, 'csv', %s, %s, %s, %s, %s, 'dataset_import', 'not_processed', 'pending')"] * len(rows))
    params = []
    for product_id, user_id, row_number, content, digest, rating, source_label in rows:
        params.extend([product_id, user_id, row_number, content, digest, rating, source_label])

    cursor.execute(
        f"""INSERT INTO marketplace_reviews(
                product_id, user_id, source, source_row, content, normalized_hash,
                rating, source_label, verification_status, ml_status, moderation_status
            )
            VALUES {values_sql}
            ON CONFLICT (source, source_row) DO NOTHING
            RETURNING id, normalized_hash, source_row""",
        params,
    )
    inserted_rows = cursor.fetchall()
    if not inserted_rows:
        return 0

    prov_sql = []
    prov_params = []
    for review_id, digest, source_row in inserted_rows:
        clean_digest = str(digest).strip()
        payload = json.dumps(
            {
                "event_type": "csv_import",
                "review_id": int(review_id),
                "source_row": int(source_row),
                "content_hash": clean_digest,
            },
            sort_keys=True,
        )
        rec_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
        prov_sql.append("(%s, %s, NULL, %s, 'csv_import', %s)")
        prov_params.extend([int(review_id), clean_digest, rec_hash, payload])

    cursor.execute(
        f"""INSERT INTO marketplace_provenance(review_id, content_hash, previous_record_hash, record_hash, event_type, payload_text)
            VALUES {",".join(prov_sql)}
            ON CONFLICT (record_hash) DO NOTHING""",
        prov_params,
    )
    return len(inserted_rows)


def _wipe_and_recreate_reviews(connection, actor_id=None, update_scan_state=False):
    """Gỡ bỏ hoàn toàn các bài review, tag và dự đoán cũ rồi tạo lại từ đầu để ML quét lại toàn bộ."""
    cursor = connection.cursor()
    try:
        # Dùng TRUNCATE ... RESTART IDENTITY CASCADE thay cho DELETE từng bảng để
        # giải phóng tức thì >40.000 dòng mà không quét hàng tỷ dead-tuple khóa ngoại.
        cursor.execute(
            """TRUNCATE TABLE
                   marketplace_predictions,
                   marketplace_prediction_batches,
                   marketplace_complaints,
                   marketplace_provenance,
                   marketplace_review_events,
                   marketplace_reviews
               RESTART IDENTITY CASCADE"""
        )
        _ensure_performance_indexes(cursor)
        _ensure_users_and_identities(cursor)
        _ensure_shops_and_catalog(cursor)
        cursor.execute(
            """DELETE FROM marketplace_notifications
               WHERE event_type IN ('ml_scan_report', 'duplicate_removed', 'suspected_fake', 'simulation_toggle')"""
        )
        _seed_sample_customer_order(cursor)
        connection.commit()
    finally:
        cursor.close()

    inserted = _import_csv_reviews_unscanned(connection, update_scan_state=update_scan_state)

    cursor = connection.cursor()
    try:
        _set_meta(cursor, "reviews_reset_v2", datetime.now(timezone.utc).isoformat())
        _notify(
            cursor,
            "reviews_reset",
            "Đã tạo lại toàn bộ Review về trạng thái chờ quét ML",
            f"Hệ thống đã gỡ bỏ dữ liệu phân loại cũ và nạp mới {inserted} bài review (chưa gắn tag). Admin có thể bấm Quét sàn để mô hình ML dự đoán ngầm.",
            "review",
            None,
        )
        connection.commit()
    finally:
        cursor.close()
    return inserted


def initialize(connection):
    _say("SCHEMA", f"Nạp schema marketplace từ {MARKETPLACE_SCHEMA_PATH.name}")
    sql = Path(MARKETPLACE_SCHEMA_PATH).read_text(encoding="utf-8")
    cursor = connection.cursor()
    try:
        for statement in [part.strip() for part in sql.split(";") if part.strip()]:
            cursor.execute(statement)
        _ensure_performance_indexes(cursor)
        _ensure_users_and_identities(cursor)
        _ensure_shops_and_catalog(cursor)
        _seed_sample_customer_order(cursor)
        reset_marker = _get_meta(cursor, "reviews_reset_v2")
        cursor.execute("SELECT count(*) FROM marketplace_reviews")
        existing_reviews = int(cursor.fetchone()[0])
        connection.commit()
    finally:
        cursor.close()

    if not reset_marker:
        _say("RESET", "Khởi tạo sạch toàn bộ review lần đầu cho kiến trúc duyệt ML v2...")
        _wipe_and_recreate_reviews(connection)
    elif existing_reviews == 0:
        _import_csv_reviews_unscanned(connection)

    _say("READY", "Marketplace đã sẵn sàng (đã khai tử mô phỏng tự động).")


def _predict_batch_items(items, seen_hashes):
    """
    Dự đoán theo lô cho danh sách review: [(review_id, content, rating, source, normalized_hash), ...].
    Trả về danh sách kết quả phân loại đầy đủ 5 lớp để trình Admin phê duyệt.
    """
    if not items:
        return []

    vectorizer = MODEL_BUNDLE.get("vectorizer") if isinstance(MODEL_BUNDLE, dict) else None
    classifier = MODEL_BUNDLE.get("classifier") if isinstance(MODEL_BUNDLE, dict) else None

    prepared = []
    for review_id, content, rating, source, norm_hash in items:
        english_text = content
        used_translation = False
        trans_similarity = None
        if source == "user" and content and TRANSLATE_ENABLED:
            try:
                tr = translate_to_english(content)
                if tr.get("translated_text"):
                    english_text = tr["translated_text"]
                    used_translation = bool(tr.get("used_translation", False))
                    if tr.get("back_translated_text"):
                        trans_similarity = text_similarity(content, tr["back_translated_text"])
            except Exception:
                english_text = content
        prepared.append((int(review_id), content, english_text, int(rating), source, str(norm_hash).strip(), used_translation, trans_similarity))

    results = []
    if vectorizer is not None and classifier is not None and MODEL_BUNDLE is not None:
        threshold = float(MODEL_BUNDLE.get("threshold", 0.5))
        slope = float(MODEL_BUNDLE.get("platt_slope", 1.0))
        intercept = float(MODEL_BUNDLE.get("platt_intercept", 0.0))
        analyzer = vectorizer.build_analyzer()
        vocabulary = vectorizer.vocabulary_
        positive_index = list(classifier.classes_).index(1)

        texts = [item[2] for item in prepared]
        matrix = vectorizer.transform(texts)
        raw_probs = classifier.predict_proba(matrix)[:, positive_index]

        for idx, (review_id, orig_text, eng_text, rating, source, norm_hash, used_tr, tr_sim) in enumerate(prepared):
            tokens = analyzer(eng_text)
            known_ratio = (sum(1 for t in tokens if t in vocabulary) / len(tokens)) if tokens else 0.0
            p_raw = float(raw_probs[idx])
            clipped = min(max(p_raw, CALIBRATION_EPSILON), 1.0 - CALIBRATION_EPSILON)
            logit = math.log(clipped / (1.0 - clipped))
            prob_fake = 1.0 / (1.0 + math.exp(-(slope * logit + intercept)))
            predicted_label = 1 if prob_fake >= threshold else 0

            is_dup = norm_hash in seen_hashes
            seen_hashes.add(norm_hash)

            cls = classify_review(
                text=eng_text,
                probability_fake=prob_fake,
                threshold=threshold,
                rating=rating,
                is_duplicate=is_dup,
                known_token_ratio=known_ratio,
                used_translation=used_tr,
                translation_similarity=tr_sim,
            )
            proposed_cat = cls["primary_category"]
            ml_status = "processed_real" if proposed_cat == CATEGORY_GENUINE else "processed_suspected_fake"
            results.append({
                "review_id": review_id,
                "normalized_hash": norm_hash,
                "probability_fake": round(prob_fake, 6),
                "predicted_label": predicted_label,
                "proposed_category": proposed_cat,
                "category_basis": cls["category_basis"],
                "flags": cls["flags"],
                "reason_codes": cls["reason_codes"],
                "is_useful": bool(cls["is_useful"]),
                "ml_status": ml_status,
            })
    elif PREDICTOR is not None:
        for review_id, orig_text, eng_text, rating, source, norm_hash, used_tr, tr_sim in prepared:
            pred = PREDICTOR(MODEL_BUNDLE, eng_text)
            prob_fake = float(pred.get("probability_fake_raw", pred.get("probability_fake", 0.0)))
            threshold = float(pred.get("threshold", 0.5))
            known_ratio = float(pred.get("known_token_ratio", 1.0))
            predicted_label = int(pred.get("label", 1 if prob_fake >= threshold else 0))

            is_dup = norm_hash in seen_hashes
            seen_hashes.add(norm_hash)

            cls = classify_review(
                text=eng_text,
                probability_fake=prob_fake,
                threshold=threshold,
                rating=rating,
                is_duplicate=is_dup,
                known_token_ratio=known_ratio,
                used_translation=used_tr,
                translation_similarity=tr_sim,
            )
            proposed_cat = cls["primary_category"]
            ml_status = "processed_real" if proposed_cat == CATEGORY_GENUINE else "processed_suspected_fake"
            results.append({
                "review_id": review_id,
                "normalized_hash": norm_hash,
                "probability_fake": round(prob_fake, 6),
                "predicted_label": predicted_label,
                "proposed_category": proposed_cat,
                "category_basis": cls["category_basis"],
                "flags": cls["flags"],
                "reason_codes": cls["reason_codes"],
                "is_useful": bool(cls["is_useful"]),
                "ml_status": ml_status,
            })

    return results


def _background_scan_worker(actor_id=None, reset_all=False):
    """Quét dự đoán ML theo lô trong luồng nền để không làm đứng giao diện web.

    - Nếu `reset_all=True`: xóa sạch review cũ và nạp lại CSV gốc trước khi quét.
    - Đọc review chưa quét theo từng cụm `SCAN_CHUNK_SIZE`, chia vào lô `BATCH_MAX_REVIEWS`.
    - Chạy mô hình qua `_predict_batch_items`, ghi kết quả vào DB ở trạng thái chờ duyệt.
    - Tính `merkle_root` khi đầy lô hoặc hết dữ liệu, rồi cập nhật tiến độ `SCAN_STATE`.
    """
    if MODEL_BUNDLE is None and PREDICTOR is None:
        with SCAN_LOCK:
            SCAN_STATE.update({
                "running": False,
                "phase": "error",
                "error": "Mô hình học máy chưa được nạp.",
                "message": "Không thể quét sàn do mô hình chưa sẵn sàng.",
                "finished_at": datetime.now(timezone.utc).isoformat(),
            })
        return

    connection = None
    try:
        connection = db.connect(timeout=180)
        if reset_all:
            with SCAN_LOCK:
                SCAN_STATE.update({
                    "phase": "resetting",
                    "message": "Đang gỡ bỏ nhanh toàn bộ review cũ và nạp lại dữ liệu gốc...",
                })
            _wipe_and_recreate_reviews(connection, actor_id=actor_id, update_scan_state=True)

        cursor = connection.cursor()
        _ensure_performance_indexes(cursor)
        connection.commit()
        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE ml_status = 'not_processed' AND removed_at IS NULL")
        total_to_scan = int(cursor.fetchone()[0])

        if total_to_scan == 0:
            cursor.close()
            with SCAN_LOCK:
                SCAN_STATE.update({
                    "running": False,
                    "phase": "completed",
                    "processed": 0,
                    "total": 0,
                    "percent": 100.0,
                    "finished_at": datetime.now(timezone.utc).isoformat(),
                    "message": "Không có review mới chưa quét. Các bài đã quét trước đó sẽ không bị quét lại.",
                    "error": None,
                })
            return

        # Tải tập hash đã quét trước đó để phát hiện trùng lặp xuyên suốt toàn sàn
        cursor.execute(
            "SELECT DISTINCT normalized_hash FROM marketplace_reviews WHERE ml_status <> 'not_processed' AND removed_at IS NULL"
        )
        seen_hashes = {str(r[0]).strip() for r in cursor.fetchall() if r[0]}
        cursor.close()

        with SCAN_LOCK:
            SCAN_STATE.update({
                "phase": "scanning",
                "processed": 0,
                "total": total_to_scan,
                "percent": 0.0,
                "batches_created": 0,
                "proposed_counts": {cat: 0 for cat in ALL_ML_CATEGORIES},
                "message": f"Đang quét ngầm 0/{total_to_scan} bài review...",
            })

        processed = 0
        batches_created = 0
        last_batch_id = None
        last_batch_key = None
        current_batch_id = None
        current_batch_key = None
        current_batch_count = 0
        proposed_counts = {cat: 0 for cat in ALL_ML_CATEGORIES}
        last_id = 0

        while not WORKER_STOP.is_set():
            cursor = connection.cursor()
            try:
                cursor.execute(
                    """SELECT id, content, rating, source, normalized_hash
                       FROM marketplace_reviews
                       WHERE ml_status = 'not_processed' AND removed_at IS NULL AND id > %s
                       ORDER BY id ASC
                       LIMIT %s""",
                    (last_id, SCAN_CHUNK_SIZE),
                )
                rows = cursor.fetchall()
                if not rows:
                    if current_batch_id is not None:
                        _refresh_batch_merkle_root(cursor, current_batch_id)
                        connection.commit()
                    break

                last_id = int(rows[-1][0])
                # Đầy ngưỡng lô hoặc hết dữ liệu thì đóng lô và niêm phong Merkle root v2.
                if current_batch_id is None or current_batch_count >= BATCH_MAX_REVIEWS:
                    if current_batch_id is not None:
                        _refresh_batch_merkle_root(cursor, current_batch_id)
                    batches_created += 1
                    current_batch_id, current_batch_key = _create_prediction_batch(
                        cursor,
                        source_file=f"marketplace-scan-lot-{batches_created}",
                        source="model",
                        review_count=0,
                    )
                    current_batch_count = 0
                    last_batch_id = current_batch_id
                    last_batch_key = current_batch_key

                predictions = _predict_batch_items(rows, seen_hashes)
                update_sql = []
                update_params = []
                pred_sql = []
                pred_params = []
                for item in predictions:
                    cat = item["proposed_category"]
                    proposed_counts[cat] = proposed_counts.get(cat, 0) + 1
                    update_sql.append("(%s::bigint, %s, %s::numeric, %s, %s, %s, %s::jsonb, %s::jsonb, %s::boolean, %s::bigint)")
                    update_params.extend([
                        item["review_id"],
                        item["ml_status"],
                        item["probability_fake"],
                        MODEL_VERSION,
                        cat,
                        item["category_basis"],
                        json.dumps(item["flags"], ensure_ascii=False),
                        json.dumps(item["reason_codes"], ensure_ascii=False),
                        item["is_useful"],
                        current_batch_id,
                    ])
                    pred_sql.append("(%s, %s, %s, %s, %s, %s)")
                    pred_params.extend([
                        item["review_id"],
                        current_batch_id,
                        MODEL_VERSION,
                        item["predicted_label"],
                        item["probability_fake"],
                        item["ml_status"],
                    ])

                if update_sql:
                    cursor.execute(
                        f"""UPDATE marketplace_reviews AS r
                            SET ml_status = v.ml_status,
                                ml_probability = v.ml_probability,
                                model_version = v.model_version,
                                ml_proposed_category = v.ml_proposed_category,
                                ml_category = NULL,
                                ml_category_basis = v.ml_category_basis,
                                ml_flags = v.ml_flags,
                                ml_reason_codes = v.ml_reason_codes,
                                ml_is_useful = v.ml_is_useful,
                                ml_scanned_at = now(),
                                scan_batch_id = v.scan_batch_id,
                                moderation_status = 'pending'
                            FROM (VALUES {",".join(update_sql)}) AS v(
                                review_id, ml_status, ml_probability, model_version,
                                ml_proposed_category, ml_category_basis, ml_flags,
                                ml_reason_codes, ml_is_useful, scan_batch_id
                            )
                            WHERE r.id = v.review_id""",
                        update_params,
                    )

                if pred_sql:
                    cursor.execute(
                        f"""INSERT INTO marketplace_predictions(
                                review_id, batch_id, model_version, predicted_label, fake_probability, status
                            )
                            VALUES {",".join(pred_sql)}""",
                        pred_params,
                    )

                current_batch_count += len(predictions)
                processed += len(predictions)
                if current_batch_count >= BATCH_MAX_REVIEWS:
                    _refresh_batch_merkle_root(cursor, current_batch_id)
                    current_batch_id = None
                    current_batch_count = 0

                connection.commit()
            finally:
                cursor.close()

            pct = round((processed / max(1, total_to_scan)) * 100.0, 1)
            with SCAN_LOCK:
                SCAN_STATE.update({
                    "processed": processed,
                    "total": total_to_scan,
                    "percent": min(99.9, pct) if processed < total_to_scan else 100.0,
                    "batches_created": batches_created,
                    "last_batch_id": last_batch_id,
                    "last_batch_key": last_batch_key,
                    "proposed_counts": dict(proposed_counts),
                    "message": f"Đang quét ngầm {processed}/{total_to_scan} bài review ({pct:.1f}%)...",
                })

        # Tổng kết & nộp báo cáo đã check sẵn cho Admin duyệt
        cursor = connection.cursor()
        try:
            summary_parts = [
                f"{ML_CATEGORY_LABELS[cat]}: {proposed_counts.get(cat, 0)}"
                for cat in ALL_ML_CATEGORIES
                if proposed_counts.get(cat, 0) > 0
            ]
            summary_text = " · ".join(summary_parts) if summary_parts else "Không có mục mới"
            msg = (
                f"Mô hình ML đã dự đoán xong {processed} bài review ({batches_created} lô Merkle) và check sẵn danh sách chờ duyệt. "
                f"Phân bổ dự kiến: {summary_text}."
            )
            _notify(
                cursor,
                "ml_scan_report",
                f"Báo cáo quét ML hoàn tất ({processed} review chờ Admin duyệt)",
                msg,
                "scan_batch",
                last_batch_id,
            )
            _notify_blockchain(
                cursor,
                "info",
                f"Hoàn tất quét ML {processed} review trên sàn",
                msg,
                source="ml-scan",
                ref_kind="batch",
                ref_id=last_batch_key or str(last_batch_id or ""),
            )
            _set_meta(
                cursor,
                "last_scan_summary",
                json.dumps(
                    {
                        "processed": processed,
                        "batches_created": batches_created,
                        "last_batch_id": last_batch_id,
                        "last_batch_key": last_batch_key,
                        "proposed_counts": proposed_counts,
                        "finished_at": datetime.now(timezone.utc).isoformat(),
                    },
                    ensure_ascii=False,
                ),
            )
            connection.commit()
        finally:
            cursor.close()

        with SCAN_LOCK:
            SCAN_STATE.update({
                "running": False,
                "phase": "completed",
                "processed": processed,
                "total": total_to_scan,
                "percent": 100.0,
                "batches_created": batches_created,
                "last_batch_id": last_batch_id,
                "last_batch_key": last_batch_key,
                "proposed_counts": dict(proposed_counts),
                "finished_at": datetime.now(timezone.utc).isoformat(),
                "message": f"Đã quét xong {processed} bài review và gửi danh sách check sẵn cho Admin phê duyệt.",
                "error": None,
            })
        _say("SCAN", f"Hoàn tất quét ngầm {processed} review ({batches_created} lô).")
    except Exception as error:
        if connection is not None:
            try:
                connection.rollback()
            except Exception:
                pass
        _say("SCAN ERROR", f"{type(error).__name__}: {error}")
        with SCAN_LOCK:
            SCAN_STATE.update({
                "running": False,
                "phase": "error",
                "error": f"{type(error).__name__}: {error}",
                "message": f"Quét ngầm gặp lỗi: {error}",
                "finished_at": datetime.now(timezone.utc).isoformat(),
            })
    finally:
        if connection is not None:
            connection.close()


def _trigger_background_scan(actor_id=None, reset_all=False):
    global SCAN_THREAD
    with SCAN_LOCK:
        if SCAN_STATE["running"]:
            return False, dict(SCAN_STATE)
        SCAN_STATE.update({
            "running": True,
            "phase": "resetting" if reset_all else "starting",
            "processed": 0,
            "total": 0,
            "percent": 0.0,
            "batches_created": 0,
            "proposed_counts": {},
            "started_at": datetime.now(timezone.utc).isoformat(),
            "finished_at": None,
            "message": "Đang khởi tạo tiến trình quét ML chạy ngầm...",
            "error": None,
        })
        snapshot = dict(SCAN_STATE)

    SCAN_THREAD = threading.Thread(
        target=_background_scan_worker,
        kwargs={"actor_id": actor_id, "reset_all": bool(reset_all)},
        name="marketplace-ml-scan",
        daemon=True,
    )
    SCAN_THREAD.start()
    return True, snapshot


def _sim_ascii_slug(text):
    normalized = unicodedata.normalize("NFD", str(text or "")).replace("đ", "d").replace("Đ", "d")
    stripped = "".join(ch for ch in normalized if unicodedata.category(ch) != "Mn")
    parts = ["".join(c for c in p.lower() if c.isalnum()) for p in stripped.split()]
    return ".".join(p for p in parts if p) or "khach"


def _sim_pick_name(seq):
    if seq <= len(SIM_PRIORITY_NAMES):
        return SIM_PRIORITY_NAMES[seq - 1]
    return f"{random.choice(_SIM_FIRST_NAMES)} {random.choice(_SIM_MIDDLE_NAMES)} {random.choice(_SIM_LAST_NAMES)}"


def _sim_register_customer(cursor, full_name, seq):
    """Đăng ký 1 tài khoản khách hàng giả lập kèm PBKDF2-HMAC-SHA256, ví 0x... và identity_hash."""
    slug = _sim_ascii_slug(full_name)
    email = f"{slug}.{seq}@sim-customer.local"
    raw_password = f"SimPass@{seq:03d}"
    pwd_hash = _hash_password(raw_password)
    seed_str = f"trustreview-user:v1:{email}:customer:simulated"
    wallet, id_hash = _user_blockchain_identity(email, "customer", "simulated")
    cursor.execute(
        """INSERT INTO marketplace_users(display_name, email, password_hash, role, account_kind, wallet_address, identity_hash, is_active)
           VALUES (%s, %s, %s, 'customer', 'simulated', %s, %s, TRUE)
           ON CONFLICT (email) DO UPDATE
           SET display_name = EXCLUDED.display_name,
               wallet_address = EXCLUDED.wallet_address,
               identity_hash = EXCLUDED.identity_hash,
               is_active = TRUE
           RETURNING id""",
        (full_name, email, pwd_hash, wallet, id_hash),
    )
    user_id = int(cursor.fetchone()[0])
    return {
        "user_id": user_id,
        "display_name": full_name,
        "email": email,
        "seed": seed_str,
        "password_hash_preview": f"{pwd_hash[:18]}…{pwd_hash[-10:]}",
        "wallet_address": wallet,
        "identity_hash": id_hash,
    }


def _sim_reset_cycle(cursor):
    """Khi đạt trần 100 tài khoản giả lập: xóa sạch tài khoản simulated và dữ liệu liên quan, giữ nguyên hash-chain."""
    cursor.execute("DELETE FROM marketplace_reviews WHERE source = 'simulation'")
    cursor.execute(
        """DELETE FROM marketplace_orders
           WHERE is_simulated = TRUE
              OR buyer_id IN (SELECT id FROM marketplace_users WHERE account_kind = 'simulated')"""
    )
    cursor.execute("DELETE FROM marketplace_users WHERE account_kind = 'simulated'")
    with SIM_LOCK:
        SIM_STATE["reset_count"] += 1
        SIM_STATE["seq"] = 0
        SIM_LOG.insert(
            0,
            {
                "kind": "cycle_reset",
                "occurred_at": datetime.now(timezone.utc).isoformat(),
                "message": f"Đã chạm giới hạn {SIM_MAX_CUSTOMERS} tài khoản giả lập — xóa sạch dữ liệu giả lập cũ và khởi tạo vòng mới.",
            },
        )
        del SIM_LOG[SIM_LOG_MAX_ITEMS:]


def _sim_ensure_initial_pool(cursor):
    cursor.execute("SELECT count(*) FROM marketplace_users WHERE account_kind = 'simulated'")
    count = int(cursor.fetchone()[0])
    if count == 0:
        for i in range(1, SIM_INITIAL_CUSTOMERS + 1):
            _sim_register_customer(cursor, _sim_pick_name(i), i)
        with SIM_LOCK:
            SIM_STATE["seq"] = max(SIM_STATE["seq"], SIM_INITIAL_CUSTOMERS)
            SIM_STATE["total_accounts_registered"] += SIM_INITIAL_CUSTOMERS
        return SIM_INITIAL_CUSTOMERS
    return count


def _sim_run_one_step(force_register=False):
    """Thực hiện 1 chu kỳ giả lập: (tùy chọn đăng ký KH mới) -> đặt & giao hàng -> viết review not_processed."""
    connection = db.connect()
    try:
        cursor = connection.cursor()
        try:
            cursor.execute("SELECT count(*) FROM marketplace_users WHERE account_kind = 'simulated'")
            sim_count = int(cursor.fetchone()[0])
            if sim_count >= SIM_MAX_CUSTOMERS:
                _sim_reset_cycle(cursor)
                sim_count = 0

            if sim_count == 0:
                sim_count = _sim_ensure_initial_pool(cursor)

            registered_info = None
            should_register = bool(force_register) or (
                sim_count < SIM_MAX_CUSTOMERS and random.random() < SIM_REGISTER_PROBABILITY
            )
            if should_register:
                with SIM_LOCK:
                    SIM_STATE["seq"] += 1
                    next_seq = SIM_STATE["seq"]
                new_name = _sim_pick_name(next_seq)
                registered_info = _sim_register_customer(cursor, new_name, next_seq)
                buyer_id = registered_info["user_id"]
                buyer_name = registered_info["display_name"]
                buyer_email = registered_info["email"]
                buyer_wallet = registered_info["wallet_address"]
                buyer_id_hash = registered_info["identity_hash"]
                sim_count += 1
                with SIM_LOCK:
                    SIM_STATE["total_accounts_registered"] += 1
            else:
                cursor.execute(
                    """SELECT id, display_name, email, wallet_address, identity_hash
                       FROM marketplace_users
                       WHERE account_kind = 'simulated' AND is_active = TRUE
                       ORDER BY random() LIMIT 1"""
                )
                urow = cursor.fetchone()
                if not urow:
                    return None
                buyer_id, buyer_name, buyer_email, buyer_wallet, buyer_id_hash = (
                    int(urow[0]), str(urow[1]), str(urow[2]), str(urow[3] or ""), str(urow[4] or ""),
                )

            cursor.execute(
                """SELECT id, name, price
                   FROM marketplace_products
                   WHERE status = 'active'
                   ORDER BY random() LIMIT 1"""
            )
            prow = cursor.fetchone()
            if not prow:
                return None
            product_id, product_name, unit_price = int(prow[0]), str(prow[1]), float(prow[2])

            # Bước 1: Đặt đơn & xác nhận giao hàng
            cursor.execute(
                """INSERT INTO marketplace_orders(buyer_id, status, total_amount, is_simulated, delivered_at)
                   VALUES (%s, 'delivered', %s, TRUE, now()) RETURNING id""",
                (buyer_id, unit_price),
            )
            order_id = int(cursor.fetchone()[0])
            cursor.execute(
                """INSERT INTO marketplace_order_items(order_id, product_id, product_name_snapshot, quantity, unit_price)
                   VALUES (%s, %s, %s, 1, %s) RETURNING id""",
                (order_id, product_id, product_name, unit_price),
            )
            order_item_id = int(cursor.fetchone()[0])

            # Bước 2: Viết review ở trạng thái chưa quét ML (not_processed) + nối chuỗi Provenance
            rating, content = random.choice(SIM_REVIEW_TEMPLATES)
            norm_hash = _review_hash(content)
            cursor.execute(
                """INSERT INTO marketplace_reviews(
                       product_id, user_id, order_item_id, source, content, normalized_hash,
                       rating, verification_status, ml_status, moderation_status
                   )
                   VALUES (%s, %s, %s, 'simulation', %s, %s, %s, 'verified_purchase', 'not_processed', 'pending')
                   RETURNING id""",
                (product_id, buyer_id, order_item_id, content, norm_hash, int(rating)),
            )
            review_id = int(cursor.fetchone()[0])
            record_hash = _event_and_provenance(
                cursor,
                review_id,
                product_id,
                buyer_id,
                "simulation_review_created",
                norm_hash,
                None,
                "not_processed",
                {"order_id": order_id, "rating": int(rating), "new_account": bool(registered_info)},
            )
            connection.commit()

            entry = {
                "kind": "register_and_review" if registered_info else "order_and_review",
                "occurred_at": datetime.now(timezone.utc).isoformat(),
                "user_id": buyer_id,
                "display_name": buyer_name,
                "email": buyer_email,
                "wallet_address": buyer_wallet,
                "identity_hash": buyer_id_hash,
                "password_hash_preview": registered_info["password_hash_preview"] if registered_info else None,
                "seed": registered_info["seed"] if registered_info else None,
                "order_id": order_id,
                "product_id": product_id,
                "product_name": product_name,
                "review_id": review_id,
                "rating": int(rating),
                "content": content,
                "record_hash": record_hash,
                "sim_customers_count": sim_count,
            }
            with SIM_LOCK:
                SIM_STATE["total_reviews_created"] += 1
                SIM_STATE["total_orders_created"] += 1
                SIM_STATE["last_run_at"] = entry["occurred_at"]
                SIM_STATE["last_error"] = None
                SIM_LOG.insert(0, entry)
                del SIM_LOG[SIM_LOG_MAX_ITEMS:]
            return entry
        finally:
            cursor.close()
    except Exception as error:
        connection.rollback()
        with SIM_LOCK:
            SIM_STATE["last_error"] = f"{type(error).__name__}: {error}"
        raise
    finally:
        connection.close()


def _simulation_loop():
    """Luồng nền tự động chạy bộ giả lập 100 review/giờ (~36 giây/lượt)."""
    # Chờ 8 giây đầu sau khi server khởi động để nhường tài nguyên mở cổng HTTP.
    if WORKER_STOP.wait(8.0):
        return
    while not WORKER_STOP.is_set():
        with SIM_LOCK:
            enabled = bool(SIM_STATE["enabled"])
        if enabled:
            try:
                _sim_run_one_step(force_register=False)
            except Exception as error:
                _say("SIM ERROR", f"{type(error).__name__}: {error}")
        wait_seconds = random.uniform(SIM_INTERVAL_MIN_SECONDS, SIM_INTERVAL_MAX_SECONDS)
        if WORKER_STOP.wait(wait_seconds):
            break


def _get_simulation_status(cursor):
    cursor.execute("SELECT count(*) FROM marketplace_users WHERE account_kind = 'simulated'")
    sim_customers = int(cursor.fetchone()[0])
    cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE source = 'simulation' AND removed_at IS NULL")
    sim_reviews = int(cursor.fetchone()[0])
    with SIM_LOCK:
        state = dict(SIM_STATE)
        recent = list(SIM_LOG[:20])
    state["sim_customers"] = sim_customers
    state["sim_reviews"] = sim_reviews
    state["recent_events"] = recent
    return state


def start_workers():
    """Khởi động vòng đời tiến trình nền (bộ giả lập 100 review/giờ tự bật khi server chạy)."""
    global SIM_THREAD
    WORKER_STOP.clear()
    if SIM_THREAD is None or not SIM_THREAD.is_alive():
        SIM_THREAD = threading.Thread(target=_simulation_loop, name="marketplace-traffic-sim", daemon=True)
        SIM_THREAD.start()


def stop_workers():
    WORKER_STOP.set()
    if SCAN_THREAD is not None and SCAN_THREAD.is_alive():
        SCAN_THREAD.join(timeout=2)
    if SIM_THREAD is not None and SIM_THREAD.is_alive():
        SIM_THREAD.join(timeout=2)


def _format_reasons(reason_codes_raw):
    if not reason_codes_raw:
        return []
    codes = reason_codes_raw
    if isinstance(codes, str):
        try:
            codes = json.loads(codes)
        except Exception:
            return []
    if not isinstance(codes, list):
        return []
    rendered = []
    for entry in codes:
        if isinstance(entry, list) and entry:
            rendered.append(render_reason(entry))
        elif isinstance(entry, str):
            rendered.append(entry)
    return rendered


def _star_breakdown_for_clause(cursor, where_sql, params):
    cursor.execute(
        f"""SELECT rating, count(*)
            FROM marketplace_reviews r
            WHERE {where_sql}
            GROUP BY rating""",
        params,
    )
    stars = {str(star): 0 for star in range(1, 6)}
    total = 0
    weighted = 0
    for rating_val, cnt in cursor.fetchall():
        r_int = int(rating_val)
        c_int = int(cnt)
        if 1 <= r_int <= 5:
            stars[str(r_int)] = c_int
            total += c_int
            weighted += r_int * c_int
    avg_rating = round(weighted / total, 2) if total > 0 else 0.0
    return {
        "avg_rating": avg_rating,
        "total": total,
        "stars": stars,
    }


def _products_payload(cursor, query, user):
    where = ["p.status = 'active'"]
    params = []
    q = (query.get("q") or [""])[0].strip()
    category = (query.get("category") or [""])[0].strip()
    shop_code = (query.get("shop_code") or [""])[0].strip()
    rating_basis = (query.get("rating_basis") or ["useful"])[0].strip().lower()

    if q:
        where.append("(p.name ILIKE %s OR p.description ILIKE %s OR p.category ILIKE %s OR p.shop_name ILIKE %s)")
        params.extend([f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%"])
    if category and category != "all":
        where.append("p.category = %s")
        params.append(category)
    if shop_code and shop_code != "all":
        where.append("p.shop_code = %s")
        params.append(shop_code)
    for key, op in (("min_price", ">="), ("max_price", "<=")):
        val = (query.get(key) or [""])[0].strip()
        if val:
            where.append(f"p.price {op} %s")
            params.append(float(val))

    sort = (query.get("sort") or ["newest"])[0]
    rating_expr = "all_avg" if rating_basis == "all" else "useful_avg"
    count_expr = "all_cnt" if rating_basis == "all" else "useful_cnt"
    order_sql = {
        "price_asc": "p.price ASC",
        "price_desc": "p.price DESC",
        "rating_desc": f"{rating_expr} DESC, {count_expr} DESC, p.id DESC",
        "reviews_desc": f"{count_expr} DESC, p.id DESC",
    }.get(sort, "p.created_at DESC, p.id DESC")

    cursor.execute(
        f"""SELECT p.id, p.name, p.description, p.category, p.price, p.image_url, p.created_at,
                   p.shop_code, p.shop_name, p.shop_wallet, p.shop_hash,
                   coalesce(avg(r.rating) FILTER (WHERE r.moderation_status = 'approved' AND r.ml_category = 'genuine'), 0)::float AS useful_avg,
                   count(r.id) FILTER (WHERE r.moderation_status = 'approved' AND r.ml_category = 'genuine') AS useful_cnt,
                   count(r.id) FILTER (WHERE r.moderation_status = 'approved') AS approved_cnt,
                   coalesce(avg(r.rating), 0)::float AS all_avg,
                   count(r.id) AS all_cnt
            FROM marketplace_products p
            LEFT JOIN marketplace_reviews r ON r.product_id = p.id AND r.removed_at IS NULL
            WHERE {' AND '.join(where)}
            GROUP BY p.id
            ORDER BY {order_sql}
            LIMIT 120""",
        params,
    )
    rows = cursor.fetchall()

    favs = set()
    if user:
        cursor.execute("SELECT product_id FROM marketplace_favorites WHERE user_id = %s", (user["id"],))
        favs = {int(r[0]) for r in cursor.fetchall()}

    min_rating = float((query.get("min_rating") or [0])[0] or 0)
    products = []
    for r in rows:
        useful_avg = round(float(r[11]), 2)
        useful_cnt = int(r[12])
        approved_cnt = int(r[13])
        all_avg = round(float(r[14]), 2)
        all_cnt = int(r[15])
        active_rating = all_avg if rating_basis == "all" else useful_avg
        active_count = all_cnt if rating_basis == "all" else useful_cnt
        if active_rating < min_rating:
            continue
        products.append({
            "id": int(r[0]),
            "name": r[1],
            "description": r[2],
            "category": r[3],
            "price": float(r[4]),
            "image_url": r[5],
            "created_at": r[6],
            "shop_code": r[7],
            "shop_name": r[8],
            "shop_wallet": r[9],
            "shop_hash": (r[10] or "").strip(),
            "rating": active_rating,
            "review_count": active_count,
            "useful_rating": useful_avg,
            "useful_review_count": useful_cnt,
            "approved_review_count": approved_cnt,
            "all_rating": all_avg,
            "all_review_count": all_cnt,
            "rating_basis": rating_basis,
            "is_favorite": int(r[0]) in favs,
        })

    cursor.execute("SELECT DISTINCT category FROM marketplace_products WHERE status = 'active' ORDER BY category")
    categories = [r[0] for r in cursor.fetchall()]
    cursor.execute("SELECT DISTINCT shop_code, shop_name FROM marketplace_products WHERE status = 'active' ORDER BY shop_name")
    shops = [{"code": r[0], "name": r[1]} for r in cursor.fetchall() if r[0]]

    return {
        "products": products,
        "categories": categories,
        "shops": shops,
        "rating_basis": rating_basis,
    }


def _product_detail(cursor, product_id, user, query=None):
    query = query or {}
    filter_mode = (query.get("filter_mode") or ["useful"])[0].strip().lower()
    star_raw = (query.get("star") or ["all"])[0].strip().lower()
    review_limit = min(500, max(1, int((query.get("review_limit") or [10])[0] or 10)))
    review_offset = max(0, int((query.get("review_offset") or [0])[0] or 0))

    cursor.execute(
        """SELECT p.id, p.name, p.description, p.category, p.price, p.image_url, p.status,
                  p.shop_code, p.shop_name, p.shop_wallet, p.shop_hash
           FROM marketplace_products p
           WHERE p.id = %s AND p.status <> 'deleted'""",
        (product_id,),
    )
    p = cursor.fetchone()
    if not p:
        return None

    useful_stats = _star_breakdown_for_clause(
        cursor,
        "r.product_id = %s AND r.removed_at IS NULL AND r.moderation_status = 'approved' AND r.ml_category = 'genuine'",
        [product_id],
    )
    all_stats = _star_breakdown_for_clause(
        cursor,
        "r.product_id = %s AND r.removed_at IS NULL",
        [product_id],
    )

    cursor.execute(
        """SELECT
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category = 'genuine'),
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category = 'suspected_fake'),
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category = 'suspected_bot_boost'),
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category = 'spam_duplicate'),
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category = 'low_content'),
               count(*) FILTER (WHERE moderation_status = 'approved'),
               count(*) FILTER (WHERE moderation_status <> 'approved')
           FROM marketplace_reviews
           WHERE product_id = %s AND removed_at IS NULL""",
        (product_id,),
    )
    tc = cursor.fetchone()
    tag_counts = {
        "genuine": int(tc[0] or 0),
        "suspected_fake": int(tc[1] or 0),
        "suspected_bot_boost": int(tc[2] or 0),
        "spam_duplicate": int(tc[3] or 0),
        "low_content": int(tc[4] or 0),
        "approved_total": int(tc[5] or 0),
        "unapproved_total": int(tc[6] or 0),
    }

    mode_where = ["r.product_id = %s", "r.removed_at IS NULL"]
    mode_params = [product_id]
    if filter_mode == "all":
        pass  # Hiển thị tất cả, không lọc thật/giả/bot/spam/chưa duyệt
    elif filter_mode == "approved_all":
        mode_where.append("r.moderation_status = 'approved'")
    elif filter_mode in ALL_ML_CATEGORIES and filter_mode != CATEGORY_GENUINE:
        mode_where.append("r.moderation_status = 'approved' AND r.ml_category = %s")
        mode_params.append(filter_mode)
    else:
        filter_mode = "useful"
        mode_where.append("r.moderation_status = 'approved' AND r.ml_category = 'genuine'")

    active_stats = _star_breakdown_for_clause(cursor, " AND ".join(mode_where), mode_params)

    list_where = list(mode_where)
    list_params = list(mode_params)
    selected_star = None
    if star_raw in ("1", "2", "3", "4", "5"):
        selected_star = int(star_raw)
        list_where.append("r.rating = %s")
        list_params.append(selected_star)

    where_clause = " AND ".join(list_where)
    cursor.execute(f"SELECT count(*) FROM marketplace_reviews r WHERE {where_clause}", list_params)
    filtered_total = int(cursor.fetchone()[0])

    cursor.execute(
        f"""SELECT r.id, r.rating, r.content, r.verification_status, r.ml_status, r.ml_probability,
                   r.registered_at, r.user_id, coalesce(u.display_name, 'Khách hàng định danh'),
                   u.wallet_address, u.identity_hash, u.account_kind,
                   r.source, r.moderation_status, r.ml_category, r.ml_reason_codes, r.normalized_hash,
                   (SELECT b.batch_key FROM marketplace_predictions mp
                    JOIN marketplace_prediction_batches b ON b.id = mp.batch_id
                    WHERE mp.review_id = r.id ORDER BY mp.id DESC LIMIT 1) AS batch_key,
                   (SELECT b.merkle_root FROM marketplace_predictions mp
                    JOIN marketplace_prediction_batches b ON b.id = mp.batch_id
                    WHERE mp.review_id = r.id ORDER BY mp.id DESC LIMIT 1) AS batch_merkle_root
            FROM marketplace_reviews r
            LEFT JOIN marketplace_users u ON u.id = r.user_id
            WHERE {where_clause}
            ORDER BY r.registered_at DESC, r.id DESC
            LIMIT %s OFFSET %s""",
        list_params + [review_limit, review_offset],
    )
    review_rows = cursor.fetchall()

    reviews = []
    for r in review_rows:
        official_tag = r[14] if r[13] == "approved" else None
        batch_key = r[17]
        batch_merkle_root = (r[18] or "").strip() if r[18] else None
        reviews.append({
            "id": int(r[0]),
            "rating": int(r[1]),
            "content": r[2],
            "verification_status": r[3],
            "ml_status": r[4],
            "ml_probability": float(r[5]) if r[5] is not None else None,
            "registered_at": r[6],
            "user_id": int(r[7]) if r[7] is not None else None,
            "author": r[8],
            "author_wallet": r[9],
            "author_identity_hash": (r[10] or "").strip() if r[10] else None,
            "author_kind": r[11] or "dataset",
            "source": r[12],
            "moderation_status": r[13],
            "ml_category": official_tag,
            "ml_category_label": ML_CATEGORY_LABELS.get(official_tag) if official_tag else (
                "Từ chối gắn tag ML" if r[13] == "rejected" else "Chưa gắn tag ML (chờ duyệt)"
            ),
            "ml_reasons": _format_reasons(r[15]) if official_tag else [],
            "normalized_hash": (r[16] or "").strip(),
            "batch_key": batch_key,
            "merkle_root": batch_merkle_root,
            "merkle_sealed": bool(batch_key and batch_merkle_root),
        })

    can_review_items = []
    if user:
        cursor.execute(
            """SELECT oi.id, o.id
               FROM marketplace_order_items oi
               JOIN marketplace_orders o ON o.id = oi.order_id
               LEFT JOIN marketplace_reviews r ON r.order_item_id = oi.id AND r.removed_at IS NULL
               WHERE o.buyer_id = %s AND o.status = 'delivered' AND oi.product_id = %s AND r.id IS NULL
               ORDER BY o.delivered_at DESC NULLS LAST""",
            (user["id"], product_id),
        )
        can_review_items = [{"order_item_id": int(r[0]), "order_id": int(r[1])} for r in cursor.fetchall()]

    display_stats = all_stats if filter_mode == "all" else useful_stats

    return {
        "id": int(p[0]),
        "name": p[1],
        "description": p[2],
        "category": p[3],
        "price": float(p[4]),
        "image_url": p[5],
        "status": p[6],
        "shop_code": p[7],
        "shop_name": p[8],
        "shop_wallet": p[9],
        "shop_hash": (p[10] or "").strip(),
        "rating": display_stats["avg_rating"],
        "review_count": display_stats["total"],
        "useful_stats": useful_stats,
        "all_stats": all_stats,
        "active_stats": active_stats,
        "tag_counts": tag_counts,
        "filter_mode": filter_mode,
        "selected_star": selected_star,
        "filtered_review_total": filtered_total,
        "review_limit": review_limit,
        "review_offset": review_offset,
        "has_more_reviews": (review_offset + len(reviews)) < filtered_total,
        "reviews": reviews,
        "eligible_review_items": can_review_items,
    }


def _user_profile_and_history(cursor, target_user_id, include_private=False, limit=10, offset=0):
    cursor.execute(
        """SELECT id, display_name, email, role, account_kind, is_active, created_at, wallet_address, identity_hash
           FROM marketplace_users WHERE id = %s""",
        (target_user_id,),
    )
    u = cursor.fetchone()
    if not u:
        return None
    wallet, id_hash = u[7], (u[8] or "").strip()
    if not wallet or not id_hash:
        wallet, id_hash = _user_blockchain_identity(u[2], u[3], u[4])

    cursor.execute(
        """SELECT
               count(*),
               coalesce(avg(rating), 0)::float,
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category = 'genuine'),
               count(*) FILTER (WHERE moderation_status = 'approved' AND ml_category <> 'genuine'),
               count(*) FILTER (WHERE verification_status = 'verified_purchase')
           FROM marketplace_reviews
           WHERE user_id = %s AND removed_at IS NULL""",
        (target_user_id,),
    )
    st = cursor.fetchone()
    total_reviews = int(st[0] or 0)

    cursor.execute("SELECT count(*) FROM marketplace_orders WHERE buyer_id = %s", (target_user_id,))
    order_count = int(cursor.fetchone()[0] or 0)

    cursor.execute(
        """SELECT r.id, r.rating, r.content, r.registered_at, r.normalized_hash,
                  r.moderation_status, r.ml_category, r.ml_proposed_category, r.ml_status, r.ml_probability,
                  p.id, coalesce(p.name, 'Sản phẩm không xác định'),
                  coalesce(p.shop_name, 'TrustReview Mall'), p.shop_code, p.shop_wallet,
                  (SELECT b.batch_key FROM marketplace_predictions mp
                   JOIN marketplace_prediction_batches b ON b.id = mp.batch_id
                   WHERE mp.review_id = r.id ORDER BY mp.id DESC LIMIT 1) AS batch_key
           FROM marketplace_reviews r
           LEFT JOIN marketplace_products p ON p.id = r.product_id
           WHERE r.user_id = %s AND r.removed_at IS NULL
           ORDER BY r.registered_at DESC, r.id DESC
           LIMIT %s OFFSET %s""",
        (target_user_id, limit, offset),
    )
    reviews = []
    for row in cursor.fetchall():
        official_tag = row[6] if row[5] == "approved" else None
        item = {
            "id": int(row[0]),
            "rating": int(row[1]),
            "content": row[2],
            "registered_at": row[3],
            "normalized_hash": (row[4] or "").strip(),
            "moderation_status": row[5],
            "ml_category": official_tag,
            "ml_category_label": ML_CATEGORY_LABELS.get(official_tag) if official_tag else (
                "Từ chối quyết định ML" if row[5] == "rejected" else "Chưa gắn tag ML"
            ),
            "product_id": int(row[10]) if row[10] is not None else None,
            "product_name": row[11],
            "shop_name": row[12],
            "shop_code": row[13],
            "shop_wallet": row[14],
            "batch_key": row[15],
            "customer_name": u[1],
            "customer_wallet": wallet,
        }
        if include_private:
            item["ml_proposed_category"] = row[7]
            item["ml_proposed_label"] = ML_CATEGORY_LABELS.get(row[7]) if row[7] else None
            item["ml_status"] = row[8]
            item["ml_probability"] = float(row[9]) if row[9] is not None else None
        reviews.append(item)

    email_str = u[2]
    if not include_private and "@" in email_str:
        local, domain = email_str.split("@", 1)
        email_str = f"{local[:3]}***@{domain}"

    return {
        "user": {
            "id": int(u[0]),
            "display_name": u[1],
            "email": email_str,
            "role": u[3],
            "account_kind": u[4],
            "is_active": bool(u[5]),
            "created_at": u[6],
            "wallet_address": wallet,
            "identity_hash": id_hash,
        },
        "stats": {
            "total_reviews": total_reviews,
            "avg_rating": round(float(st[1] or 0.0), 2),
            "approved_useful_count": int(st[2] or 0),
            "approved_flagged_count": int(st[3] or 0),
            "verified_purchase_count": int(st[4] or 0),
            "order_count": order_count,
        },
        "reviews": reviews,
        "total": total_reviews,
        "limit": limit,
        "offset": offset,
        "has_more": (offset + len(reviews)) < total_reviews,
    }


def _admin_scan_status(cursor):
    cursor.execute(
        """SELECT
               count(*) FILTER (WHERE removed_at IS NULL),
               count(*) FILTER (WHERE removed_at IS NULL AND ml_status = 'not_processed'),
               count(*) FILTER (WHERE removed_at IS NULL AND ml_status <> 'not_processed' AND moderation_status = 'pending'),
               count(*) FILTER (WHERE removed_at IS NULL AND moderation_status = 'approved'),
               count(*) FILTER (WHERE removed_at IS NULL AND moderation_status = 'rejected')
           FROM marketplace_reviews"""
    )
    counts = cursor.fetchone()
    with SCAN_LOCK:
        state = dict(SCAN_STATE)
    state.update({
        "total_active_reviews": int(counts[0] or 0),
        "unscanned_count": int(counts[1] or 0),
        "pending_approval_count": int(counts[2] or 0),
        "approved_count": int(counts[3] or 0),
        "rejected_count": int(counts[4] or 0),
        "model_version": MODEL_VERSION,
        "model_algorithm": MODEL_META.get("algorithm_label", ""),
        "model_sha256": MODEL_META.get("artifact_sha256", ""),
        "model_threshold": MODEL_META.get("threshold"),
    })
    return state


def _admin_notifications_list(cursor, admin_id, limit=60):
    cursor.execute(
        """SELECT n.id, n.event_type, n.title, n.message, n.entity_type, n.entity_id,
                  n.is_read, n.created_at,
                  COALESCE(s.saved, FALSE) AS saved,
                  COALESCE(s.hidden, FALSE) AS hidden
           FROM marketplace_notifications n
           LEFT JOIN marketplace_notification_state s
                  ON s.notification_id = n.id AND s.admin_id = %s
           ORDER BY n.created_at DESC, n.id DESC
           LIMIT %s""",
        (admin_id, limit),
    )
    items = []
    for r in cursor.fetchall():
        link = _notification_query_link(r[1], r[4], r[5])
        items.append({
            "id": int(r[0]),
            "event_type": r[1],
            "title": r[2],
            "message": r[3],
            "entity_type": r[4],
            "entity_id": int(r[5]) if r[5] is not None else None,
            "is_read": bool(r[6]),
            "created_at": r[7],
            "saved": bool(r[8]),
            "hidden": bool(r[9]),
            "query_link": link,
        })
    return items


def _admin_dashboard(cursor, admin_id):
    scan_status = _admin_scan_status(cursor)

    cursor.execute(
        """SELECT coalesce(ml_category, 'unapproved'), count(*)
           FROM marketplace_reviews
           WHERE removed_at IS NULL AND moderation_status = 'approved'
           GROUP BY ml_category"""
    )
    official_tags = {cat: 0 for cat in ALL_ML_CATEGORIES}
    for cat, cnt in cursor.fetchall():
        if cat in official_tags:
            official_tags[cat] = int(cnt)

    cursor.execute(
        """SELECT coalesce(ml_proposed_category, 'unknown'), count(*)
           FROM marketplace_reviews
           WHERE removed_at IS NULL AND ml_status <> 'not_processed' AND moderation_status = 'pending'
           GROUP BY ml_proposed_category"""
    )
    pending_proposed = {cat: 0 for cat in ALL_ML_CATEGORIES}
    for cat, cnt in cursor.fetchall():
        if cat in pending_proposed:
            pending_proposed[cat] = int(cnt)

    cursor.execute("SELECT count(*) FROM marketplace_complaints WHERE status IN ('open', 'reviewing')")
    open_complaints = int(cursor.fetchone()[0] or 0)

    cursor.execute("SELECT count(*) FROM marketplace_provenance")
    provenance_records = int(cursor.fetchone()[0] or 0)

    cursor.execute("SELECT count(*) FROM marketplace_prediction_batches")
    batch_count = int(cursor.fetchone()[0] or 0)

    cursor.execute(
        """SELECT c.id, c.review_id, coalesce(u.display_name, 'Khách hàng'), u.id, u.wallet_address,
                  c.reason, c.content_snapshot, c.review_hash, c.status, c.resolution_note, c.created_at,
                  p.id, coalesce(p.name, 'Sản phẩm'), coalesce(p.shop_name, 'TrustReview Mall'),
                  r.ml_category, r.moderation_status
           FROM marketplace_complaints c
           LEFT JOIN marketplace_users u ON u.id = c.submitted_by
           LEFT JOIN marketplace_reviews r ON r.id = c.review_id
           LEFT JOIN marketplace_products p ON p.id = r.product_id
           ORDER BY CASE WHEN c.status IN ('open', 'reviewing') THEN 0 ELSE 1 END, c.created_at DESC
           LIMIT 200"""
    )
    complaints = [
        {
            "id": int(r[0]),
            "review_id": int(r[1]) if r[1] is not None else None,
            "submitted_by": r[2],
            "submitted_by_id": int(r[3]) if r[3] is not None else None,
            "submitted_by_wallet": r[4],
            "reason": r[5],
            "content_snapshot": r[6],
            "review_hash": (r[7] or "").strip(),
            "status": r[8],
            "resolution_note": r[9],
            "created_at": r[10],
            "product_id": int(r[11]) if r[11] is not None else None,
            "product_name": r[12],
            "shop_name": r[13],
            "review_ml_category": r[14] if r[15] == "approved" else None,
            "review_moderation_status": r[15],
        }
        for r in cursor.fetchall()
    ]

    cursor.execute(
        """SELECT b.id, b.batch_key, b.source_file, b.model_version, b.review_count, b.merkle_root, b.created_at,
                  count(r.id) FILTER (WHERE r.moderation_status = 'pending') AS pending_in_batch
           FROM marketplace_prediction_batches b
           LEFT JOIN marketplace_reviews r ON r.scan_batch_id = b.id AND r.removed_at IS NULL
           GROUP BY b.id
           ORDER BY b.created_at DESC, b.id DESC
           LIMIT 20"""
    )
    recent_batches = [
        {
            "id": int(r[0]),
            "batch_key": r[1],
            "source_file": r[2],
            "model_version": r[3],
            "review_count": int(r[4] or 0),
            "merkle_root": (r[5] or "").strip() if r[5] else None,
            "created_at": r[6],
            "pending_count": int(r[7] or 0),
        }
        for r in cursor.fetchall()
    ]

    return {
        "counts": {
            "total_reviews": scan_status["total_active_reviews"],
            "unscanned_reviews": scan_status["unscanned_count"],
            "pending_approval": scan_status["pending_approval_count"],
            "approved_reviews": scan_status["approved_count"],
            "rejected_reviews": scan_status["rejected_count"],
            "open_complaints": open_complaints,
            "provenance_records": provenance_records,
            "prediction_batches": batch_count,
        },
        "official_tag_counts": official_tags,
        "pending_proposed_counts": pending_proposed,
        "scan_status": scan_status,
        "recent_batches": recent_batches,
        "notifications": _admin_notifications_list(cursor, admin_id, limit=150),
        "complaints": complaints,
        "ml_category_labels": ML_CATEGORY_LABELS,
        "simulation": _get_simulation_status(cursor),
    }


def _admin_pending_ml_reviews(cursor, query):
    """
    Trả danh sách các review đã được ML dự đoán xong, mặc định thu gọn 10 review,
    để Admin xem xét (mặc định check sẵn) và phê duyệt gắn tag chính thức.
    """
    status_filter = (query.get("view") or ["pending"])[0].strip().lower()
    batch_id_raw = (query.get("batch_id") or [""])[0].strip()
    product_id_raw = (query.get("product_id") or [""])[0].strip()
    proposed_cat = (query.get("category") or ["all"])[0].strip()
    q = (query.get("q") or [""])[0].strip()
    limit = min(500, max(1, int((query.get("limit") or [10])[0] or 10)))
    offset = max(0, int((query.get("offset") or [0])[0] or 0))

    where = ["r.removed_at IS NULL", "r.ml_status <> 'not_processed'"]
    params = []

    if status_filter == "approved":
        where.append("r.moderation_status = 'approved'")
    elif status_filter == "rejected":
        where.append("r.moderation_status = 'rejected'")
    elif status_filter == "all_scanned":
        pass
    else:
        status_filter = "pending"
        where.append("r.moderation_status = 'pending'")

    if batch_id_raw.isdigit():
        where.append("r.scan_batch_id = %s")
        params.append(int(batch_id_raw))
    if product_id_raw.isdigit():
        where.append("r.product_id = %s")
        params.append(int(product_id_raw))
    if proposed_cat and proposed_cat != "all":
        col = "r.ml_category" if status_filter == "approved" else "r.ml_proposed_category"
        where.append(f"{col} = %s")
        params.append(proposed_cat)
    if q:
        where.append("(r.content ILIKE %s OR p.name ILIKE %s OR p.shop_name ILIKE %s OR u.display_name ILIKE %s)")
        params.extend([f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%"])

    clause = " AND ".join(where)
    cursor.execute(
        f"""SELECT count(*)
            FROM marketplace_reviews r
            LEFT JOIN marketplace_products p ON p.id = r.product_id
            LEFT JOIN marketplace_users u ON u.id = r.user_id
            WHERE {clause}""",
        params,
    )
    total = int(cursor.fetchone()[0] or 0)

    cursor.execute(
        f"""SELECT r.id, r.product_id, coalesce(p.name, 'Sản phẩm'), coalesce(p.shop_name, 'TrustReview Mall'),
                   p.shop_code, r.user_id, coalesce(u.display_name, 'Khách hàng'), u.wallet_address,
                   r.rating, r.content, r.source, r.ml_status, r.ml_probability,
                   r.ml_proposed_category, r.ml_category, r.moderation_status, r.ml_reason_codes,
                   r.normalized_hash, r.registered_at, r.scan_batch_id,
                   (SELECT count(*) FROM marketplace_reviews r2
                    WHERE r2.product_id = r.product_id AND r2.removed_at IS NULL) AS product_total_reviews
            FROM marketplace_reviews r
            LEFT JOIN marketplace_products p ON p.id = r.product_id
            LEFT JOIN marketplace_users u ON u.id = r.user_id
            WHERE {clause}
            ORDER BY r.id DESC
            LIMIT %s OFFSET %s""",
        params + [limit, offset],
    )

    items = []
    for r in cursor.fetchall():
        prop_cat = r[13]
        off_cat = r[14] if r[15] == "approved" else None
        items.append({
            "id": int(r[0]),
            "product_id": int(r[1]) if r[1] is not None else None,
            "product_name": r[2],
            "shop_name": r[3],
            "shop_code": r[4],
            "user_id": int(r[5]) if r[5] is not None else None,
            "author": r[6],
            "author_wallet": r[7],
            "rating": int(r[8]),
            "content": r[9],
            "source": r[10],
            "ml_status": r[11],
            "ml_probability": float(r[12]) if r[12] is not None else None,
            "ml_proposed_category": prop_cat,
            "ml_proposed_label": ML_CATEGORY_LABELS.get(prop_cat, prop_cat or "Chưa rõ"),
            "ml_category": off_cat,
            "ml_category_label": ML_CATEGORY_LABELS.get(off_cat) if off_cat else None,
            "moderation_status": r[15],
            "reasons": _format_reasons(r[16]),
            "normalized_hash": (r[17] or "").strip(),
            "registered_at": r[18],
            "scan_batch_id": int(r[19]) if r[19] is not None else None,
            "product_total_reviews": int(r[20] or 0),
            "prechecked": r[15] == "pending",
        })

    selected_product = None
    if product_id_raw.isdigit():
        cursor.execute(
            "SELECT id, name, shop_name, shop_code, category FROM marketplace_products WHERE id = %s",
            (int(product_id_raw),),
        )
        prow = cursor.fetchone()
        if prow:
            selected_product = {
                "id": int(prow[0]),
                "name": prow[1],
                "shop_name": prow[2],
                "shop_code": prow[3],
                "category": prow[4],
            }

    return {
        "view": status_filter,
        "items": items,
        "total": total,
        "limit": limit,
        "offset": offset,
        "has_more": (offset + len(items)) < total,
        "selected_product": selected_product,
        "ml_category_labels": ML_CATEGORY_LABELS,
    }


def _admin_approve_ml_decisions(cursor, admin_user, body):
    """Chốt quyết định duyệt/từ chối tag ML của Admin và đồng bộ lại sổ toàn vẹn.

    - Lọc danh sách review hợp lệ theo trang hiện tại hoặc toàn bộ bộ lọc (`all_filtered`).
    - Nhóm giữ chọn được gắn `approved` + `ml_category`; nhóm bỏ chọn thành `rejected`.
    - Niêm phong lại Merkle root v2 cho các lô bị ảnh hưởng để xác minh không lệch.
    - Ghi Provenance riêng nếu `<= 25` bài, ngược lại ghi 1 bản ghi đại diện lô duyệt.
    """
    _ensure_performance_indexes(cursor)
    scope = str(body.get("scope") or "page").strip().lower()
    excluded_ids = {int(x) for x in (body.get("excluded_ids") or []) if str(x).isdigit() or isinstance(x, int)}
    note = str(body.get("note") or "").strip()[:300] or None

    direct_batch_ids = set()
    if scope == "all_filtered":
        where = ["removed_at IS NULL", "ml_status <> 'not_processed'", "moderation_status = 'pending'"]
        params = []
        batch_id = body.get("batch_id")
        product_id = body.get("product_id")
        category = str(body.get("category") or "all").strip()
        q = str(body.get("q") or "").strip()
        if batch_id and str(batch_id).isdigit():
            where.append("scan_batch_id = %s")
            params.append(int(batch_id))
        if product_id and str(product_id).isdigit():
            where.append("product_id = %s")
            params.append(int(product_id))
        if category and category != "all":
            where.append("ml_proposed_category = %s")
            params.append(category)
        if q:
            where.append("content ILIKE %s")
            params.append(f"%{q}%")
        cursor.execute(f"SELECT id, scan_batch_id FROM marketplace_reviews WHERE {' AND '.join(where)}", params)
        target_ids = []
        for r_id, s_bid in cursor.fetchall():
            target_ids.append(int(r_id))
            if s_bid is not None:
                direct_batch_ids.add(int(s_bid))
    else:
        raw_ids = body.get("candidate_ids") or body.get("review_ids") or []
        target_ids = [int(x) for x in raw_ids if str(x).isdigit() or isinstance(x, int)]
        if target_ids:
            verified_ids = []
            for start in range(0, len(target_ids), SQL_ID_CHUNK_SIZE):
                chunk = target_ids[start : start + SQL_ID_CHUNK_SIZE]
                placeholders = ",".join(["%s"] * len(chunk))
                cursor.execute(
                    f"""SELECT id, scan_batch_id FROM marketplace_reviews
                        WHERE id IN ({placeholders}) AND removed_at IS NULL AND ml_status <> 'not_processed'""",
                    chunk,
                )
                for r_id, s_bid in cursor.fetchall():
                    verified_ids.append(int(r_id))
                    if s_bid is not None:
                        direct_batch_ids.add(int(s_bid))
            target_ids = verified_ids

    if not target_ids:
        return {"approved_count": 0, "rejected_count": 0, "message": "Không có bài review chờ duyệt nào trong phạm vi đã chọn."}

    approved_ids = [rid for rid in target_ids if rid not in excluded_ids]
    rejected_ids = [rid for rid in target_ids if rid in excluded_ids]

    for start in range(0, len(approved_ids), SQL_ID_CHUNK_SIZE):
        chunk = approved_ids[start : start + SQL_ID_CHUNK_SIZE]
        placeholders = ",".join(["%s"] * len(chunk))
        cursor.execute(
            f"""UPDATE marketplace_reviews
                SET moderation_status = 'approved',
                    ml_category = COALESCE(ml_proposed_category, 'genuine'),
                    moderated_by = %s,
                    moderated_at = now(),
                    moderation_note = %s
                WHERE id IN ({placeholders})""",
            [admin_user["id"], note] + chunk,
        )

    for start in range(0, len(rejected_ids), SQL_ID_CHUNK_SIZE):
        chunk = rejected_ids[start : start + SQL_ID_CHUNK_SIZE]
        placeholders = ",".join(["%s"] * len(chunk))
        cursor.execute(
            f"""UPDATE marketplace_reviews
                SET moderation_status = 'rejected',
                    ml_category = NULL,
                    moderated_by = %s,
                    moderated_at = now(),
                    moderation_note = %s
                WHERE id IN ({placeholders})""",
            [admin_user["id"], note or "Admin bỏ chọn - Từ chối quyết định ML"] + chunk,
        )

    # Cập nhật lại Merkle root v2 cho các batch bị ảnh hưởng (ưu tiên direct_batch_ids để không phải quét lại bảng lớn)
    _refresh_review_batch_merkle_roots(
        cursor,
        [] if direct_batch_ids else (approved_ids + rejected_ids),
        direct_batch_ids=direct_batch_ids,
    )

    # Ghi nhận sự kiện provenance đại diện cho lô phê duyệt (hoặc từng bài nếu số lượng nhỏ <= 25)
    sample_ids = (approved_ids + rejected_ids)[:25]
    if len(approved_ids) + len(rejected_ids) <= 25:
        placeholders = ",".join(["%s"] * len(sample_ids))
        cursor.execute(
            f"SELECT id, product_id, normalized_hash, moderation_status, ml_category FROM marketplace_reviews WHERE id IN ({placeholders})",
            sample_ids,
        )
        for rid, pid, nhash, mod_st, ml_cat in cursor.fetchall():
            _event_and_provenance(
                cursor,
                int(rid),
                int(pid) if pid else None,
                admin_user["id"],
                "ml_approved" if mod_st == "approved" else "ml_rejected",
                str(nhash).strip(),
                "pending",
                mod_st,
                {"official_ml_category": ml_cat, "note": note},
            )
    else:
        anchor_id = (approved_ids or rejected_ids)[0]
        cursor.execute("SELECT product_id, normalized_hash FROM marketplace_reviews WHERE id = %s", (anchor_id,))
        arow = cursor.fetchone()
        if arow:
            _event_and_provenance(
                cursor,
                int(anchor_id),
                int(arow[0]) if arow[0] else None,
                admin_user["id"],
                "ml_batch_approved",
                str(arow[1]).strip(),
                "pending",
                "approved",
                {
                    "approved_count": len(approved_ids),
                    "rejected_count": len(rejected_ids),
                    "note": note,
                },
            )

    anchor_ref = (approved_ids or rejected_ids)[0]
    _notify(
        cursor,
        "ml_approved",
        f"Đã phê duyệt {len(approved_ids)} tag ML · Từ chối {len(rejected_ids)} bài",
        f"Admin {admin_user['display_name']} đã chính thức gắn tag ML cho {len(approved_ids)} bài review và đánh dấu từ chối {len(rejected_ids)} bài.",
        "review",
        anchor_ref,
    )

    return {
        "approved_count": len(approved_ids),
        "rejected_count": len(rejected_ids),
        "message": f"Đã chính thức gắn tag ML cho {len(approved_ids)} bài review"
        + (f" và đánh dấu từ chối {len(rejected_ids)} quyết định ML." if rejected_ids else "."),
    }


def _admin_provenance_query(cursor, query):
    """Truy vết nguồn gốc đa chiều cho Admin qua review, sản phẩm, tài khoản hoặc từ khóa.

    - Chế độ `review_id`: ghép review, shop, ví/hash người mua, lô Merkle và chuỗi Provenance.
    - Tự suy `user_id` khi người dùng tra theo `order_id` của đơn hàng.
    - Hỗ trợ thêm chế độ `product`, `user` và tìm kiếm tự do (`search`) có phân trang.
    """
    review_id_raw = (query.get("review_id") or [""])[0].strip()
    product_id_raw = (query.get("product_id") or [""])[0].strip()
    user_id_raw = (query.get("user_id") or [""])[0].strip()
    order_id_raw = (query.get("order_id") or [""])[0].strip()
    q = (query.get("q") or [""])[0].strip()
    limit = min(500, max(1, int((query.get("limit") or [10])[0] or 10)))
    offset = max(0, int((query.get("offset") or [0])[0] or 0))

    if order_id_raw.isdigit() and not user_id_raw:
        cursor.execute("SELECT buyer_id FROM marketplace_orders WHERE id = %s", (int(order_id_raw),))
        orow = cursor.fetchone()
        if orow and orow[0]:
            user_id_raw = str(int(orow[0]))

    if review_id_raw.isdigit():
        rid = int(review_id_raw)
        cursor.execute(
            """SELECT r.id, r.rating, r.content, r.source, r.source_row, r.verification_status,
                      r.normalized_hash, r.ml_status, r.ml_probability, r.model_version,
                      r.ml_proposed_category, r.ml_category, r.moderation_status, r.moderation_note,
                      r.ml_reason_codes, r.registered_at, r.moderated_at,
                      p.id, coalesce(p.name, 'Sản phẩm'), coalesce(p.category, 'Khác'), p.price,
                      coalesce(p.shop_name, 'TrustReview Mall'), p.shop_code, p.shop_wallet, p.shop_hash,
                      u.id, coalesce(u.display_name, 'Khách hàng'), u.email, u.account_kind,
                      u.wallet_address, u.identity_hash,
                      (SELECT b.batch_key FROM marketplace_predictions mp
                       JOIN marketplace_prediction_batches b ON b.id = mp.batch_id
                       WHERE mp.review_id = r.id ORDER BY mp.id DESC LIMIT 1) AS batch_key,
                      (SELECT b.merkle_root FROM marketplace_predictions mp
                       JOIN marketplace_prediction_batches b ON b.id = mp.batch_id
                       WHERE mp.review_id = r.id ORDER BY mp.id DESC LIMIT 1) AS merkle_root
               FROM marketplace_reviews r
               LEFT JOIN marketplace_products p ON p.id = r.product_id
               LEFT JOIN marketplace_users u ON u.id = r.user_id
               WHERE r.id = %s""",
            (rid,),
        )
        r = cursor.fetchone()
        if not r:
            return {"mode": "review", "found": False}

        cursor.execute(
            """SELECT mp.id, mp.event_type, mp.content_hash, mp.previous_record_hash, mp.record_hash,
                      mp.payload_text, mp.recorded_at, coalesce(au.display_name, 'Hệ thống Blockchain')
               FROM marketplace_provenance mp
               LEFT JOIN marketplace_review_events e ON e.id = mp.event_id
               LEFT JOIN marketplace_users au ON au.id = e.actor_id
               WHERE mp.review_id = %s
               ORDER BY mp.id ASC""",
            (rid,),
        )
        chain_events = [
            {
                "id": int(ev[0]),
                "event_type": ev[1],
                "content_hash": (ev[2] or "").strip(),
                "previous_record_hash": (ev[3] or "").strip() if ev[3] else None,
                "record_hash": (ev[4] or "").strip(),
                "payload_text": ev[5],
                "recorded_at": ev[6],
                "actor": ev[7],
            }
            for ev in cursor.fetchall()
        ]

        customer_profile = _user_profile_and_history(cursor, int(r[25]), include_private=True, limit=10, offset=0) if r[25] else None
        official_cat = r[11] if r[12] == "approved" else None

        return {
            "mode": "review",
            "found": True,
            "review": {
                "id": int(r[0]),
                "rating": int(r[1]),
                "content": r[2],
                "source": r[3],
                "source_row": r[4],
                "verification_status": r[5],
                "normalized_hash": (r[6] or "").strip(),
                "ml_status": r[7],
                "ml_probability": float(r[8]) if r[8] is not None else None,
                "model_version": r[9],
                "ml_proposed_category": r[10],
                "ml_proposed_label": ML_CATEGORY_LABELS.get(r[10]) if r[10] else None,
                "ml_category": official_cat,
                "ml_category_label": ML_CATEGORY_LABELS.get(official_cat) if official_cat else None,
                "moderation_status": r[12],
                "moderation_note": r[13],
                "reasons": _format_reasons(r[14]),
                "registered_at": r[15],
                "moderated_at": r[16],
                "batch_key": r[31],
                "merkle_root": (r[32] or "").strip() if r[32] else None,
            },
            "shop_product": {
                "product_id": int(r[17]) if r[17] is not None else None,
                "product_name": r[18],
                "category": r[19],
                "price": float(r[20] or 0),
                "shop_name": r[21],
                "shop_code": r[22],
                "shop_wallet": r[23],
                "shop_hash": (r[24] or "").strip() if r[24] else None,
            },
            "customer": customer_profile,
            "provenance_chain": chain_events,
        }

    if product_id_raw.isdigit():
        pid = int(product_id_raw)
        cursor.execute(
            """SELECT id, name, category, description, price, shop_name, shop_code, shop_wallet, shop_hash
               FROM marketplace_products WHERE id = %s""",
            (pid,),
        )
        p = cursor.fetchone()
        if not p:
            return {"mode": "product", "found": False}

        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE product_id = %s AND removed_at IS NULL", (pid,))
        total_reviews = int(cursor.fetchone()[0] or 0)

        cursor.execute(
            """SELECT r.id, r.rating, r.content, r.moderation_status, r.ml_category, r.ml_proposed_category,
                      r.ml_probability, r.normalized_hash, r.registered_at,
                      u.id, coalesce(u.display_name, 'Khách hàng'), u.wallet_address
               FROM marketplace_reviews r
               LEFT JOIN marketplace_users u ON u.id = r.user_id
               WHERE r.product_id = %s AND r.removed_at IS NULL
               ORDER BY r.registered_at DESC, r.id DESC
               LIMIT %s OFFSET %s""",
            (pid, limit, offset),
        )
        reviews = [
            {
                "id": int(rv[0]),
                "rating": int(rv[1]),
                "content": rv[2],
                "moderation_status": rv[3],
                "ml_category": rv[4] if rv[3] == "approved" else None,
                "ml_category_label": ML_CATEGORY_LABELS.get(rv[4]) if rv[3] == "approved" and rv[4] else None,
                "ml_proposed_category": rv[5],
                "ml_proposed_label": ML_CATEGORY_LABELS.get(rv[5]) if rv[5] else None,
                "ml_probability": float(rv[6]) if rv[6] is not None else None,
                "normalized_hash": (rv[7] or "").strip(),
                "registered_at": rv[8],
                "user_id": int(rv[9]) if rv[9] is not None else None,
                "author": rv[10],
                "author_wallet": rv[11],
            }
            for rv in cursor.fetchall()
        ]
        return {
            "mode": "product",
            "found": True,
            "shop_product": {
                "product_id": int(p[0]),
                "product_name": p[1],
                "category": p[2],
                "description": p[3],
                "price": float(p[4]),
                "shop_name": p[5],
                "shop_code": p[6],
                "shop_wallet": p[7],
                "shop_hash": (p[8] or "").strip() if p[8] else None,
            },
            "reviews": reviews,
            "total": total_reviews,
            "limit": limit,
            "offset": offset,
            "has_more": (offset + len(reviews)) < total_reviews,
        }

    if user_id_raw.isdigit():
        profile = _user_profile_and_history(cursor, int(user_id_raw), include_private=True, limit=limit, offset=offset)
        if not profile:
            return {"mode": "user", "found": False}
        return {"mode": "user", "found": True, **profile}

    # Tìm kiếm tổng hợp theo từ khóa / mã review / địa chỉ ví 0x / hash SHA-256 / tên Shop / tên Khách hàng
    review_matches = []
    user_matches = []
    product_matches = []
    if q:
        if q.lstrip("#").isdigit():
            rid_try = int(q.lstrip("#"))
            cursor.execute(
                """SELECT r.id, r.rating, r.content, r.moderation_status, r.ml_category,
                          coalesce(p.shop_name, 'Shop'), coalesce(p.name, 'Sản phẩm'),
                          coalesce(u.display_name, 'Khách hàng'), u.wallet_address, r.normalized_hash
                   FROM marketplace_reviews r
                   LEFT JOIN marketplace_products p ON p.id = r.product_id
                   LEFT JOIN marketplace_users u ON u.id = r.user_id
                   WHERE r.id = %s AND r.removed_at IS NULL""",
                (rid_try,),
            )
            review_matches.extend(cursor.fetchall())

        cursor.execute(
            """SELECT r.id, r.rating, r.content, r.moderation_status, r.ml_category,
                      coalesce(p.shop_name, 'Shop'), coalesce(p.name, 'Sản phẩm'),
                      coalesce(u.display_name, 'Khách hàng'), u.wallet_address, r.normalized_hash
               FROM marketplace_reviews r
               LEFT JOIN marketplace_products p ON p.id = r.product_id
               LEFT JOIN marketplace_users u ON u.id = r.user_id
               WHERE r.removed_at IS NULL
                 AND (r.normalized_hash ILIKE %s OR r.content ILIKE %s)
               ORDER BY r.id DESC LIMIT 10""",
            (f"{q}%", f"%{q}%"),
        )
        seen_rids = {int(x[0]) for x in review_matches}
        for row in cursor.fetchall():
            if int(row[0]) not in seen_rids:
                review_matches.append(row)

        cursor.execute(
            """SELECT u.id, u.display_name, u.email, u.account_kind, u.wallet_address, u.identity_hash,
                      (SELECT count(*) FROM marketplace_reviews r WHERE r.user_id = u.id AND r.removed_at IS NULL)
               FROM marketplace_users u
               WHERE u.display_name ILIKE %s OR u.email ILIKE %s
                  OR u.wallet_address ILIKE %s OR u.identity_hash ILIKE %s
               ORDER BY u.id ASC LIMIT 10""",
            (f"%{q}%", f"%{q}%", f"%{q}%", f"{q}%"),
        )
        user_matches = cursor.fetchall()

        cursor.execute(
            """SELECT p.id, p.name, p.category, p.shop_name, p.shop_code, p.shop_wallet,
                      (SELECT count(*) FROM marketplace_reviews r WHERE r.product_id = p.id AND r.removed_at IS NULL)
               FROM marketplace_products p
               WHERE p.status = 'active'
                 AND (p.name ILIKE %s OR p.shop_name ILIKE %s OR p.shop_code ILIKE %s OR p.shop_wallet ILIKE %s)
               ORDER BY p.id ASC LIMIT 10""",
            (f"%{q}%", f"%{q}%", f"%{q}%", f"%{q}%"),
        )
        product_matches = cursor.fetchall()
    else:
        cursor.execute(
            """SELECT u.id, u.display_name, u.email, u.account_kind, u.wallet_address, u.identity_hash,
                      (SELECT count(*) FROM marketplace_reviews r WHERE r.user_id = u.id AND r.removed_at IS NULL) AS cnt
               FROM marketplace_users u
               WHERE u.role = 'customer'
               ORDER BY cnt DESC, u.id ASC LIMIT 10"""
        )
        user_matches = cursor.fetchall()
        cursor.execute(
            """SELECT p.id, p.name, p.category, p.shop_name, p.shop_code, p.shop_wallet,
                      (SELECT count(*) FROM marketplace_reviews r WHERE r.product_id = p.id AND r.removed_at IS NULL) AS cnt
               FROM marketplace_products p
               WHERE p.status = 'active'
               ORDER BY cnt DESC, p.id ASC LIMIT 10"""
        )
        product_matches = cursor.fetchall()

    return {
        "mode": "search",
        "query": q,
        "reviews": [
            {
                "id": int(r[0]),
                "rating": int(r[1]),
                "content": r[2],
                "moderation_status": r[3],
                "ml_category": r[4] if r[3] == "approved" else None,
                "ml_category_label": ML_CATEGORY_LABELS.get(r[4]) if r[3] == "approved" and r[4] else None,
                "shop_name": r[5],
                "product_name": r[6],
                "author": r[7],
                "author_wallet": r[8],
                "normalized_hash": (r[9] or "").strip(),
            }
            for r in review_matches
        ],
        "users": [
            {
                "id": int(u[0]),
                "display_name": u[1],
                "email": u[2],
                "account_kind": u[3],
                "wallet_address": u[4],
                "identity_hash": (u[5] or "").strip() if u[5] else None,
                "review_count": int(u[6] or 0),
            }
            for u in user_matches
        ],
        "products": [
            {
                "id": int(p[0]),
                "product_name": p[1],
                "category": p[2],
                "shop_name": p[3],
                "shop_code": p[4],
                "shop_wallet": p[5],
                "review_count": int(p[6] or 0),
            }
            for p in product_matches
        ],
    }


def handle_request(handler, method):
    parsed = urlsplit(handler.path)
    path = parsed.path
    if not path.startswith("/api/marketplace/"):
        return False
    query = parse_qs(parsed.query)
    connection = None
    try:
        body = _read_body(handler) if method == "POST" else {}
        is_heavy_admin_op = method == "POST" and path in (
            "/api/marketplace/admin/ml/approve",
            "/api/marketplace/admin/reviews/reset",
        )
        connection = db.connect(timeout=120 if is_heavy_admin_op else None)
        cursor = connection.cursor()
        status, payload = _route(connection, cursor, handler, method, path[len("/api/marketplace"):], query, body)
        if status < 400:
            connection.commit()
        else:
            connection.rollback()
        _json(handler, status, payload)
    except (ValueError, json.JSONDecodeError) as error:
        if connection:
            connection.rollback()
        _json(handler, 400, {"error": str(error)})
    except Exception as error:
        if connection:
            connection.rollback()
        _say("API ERROR", f"{method} {path} -> {type(error).__name__}: {error}")
        _json(handler, 500, {"error": f"Lỗi xử lý API marketplace ({type(error).__name__})."})
    finally:
        if connection:
            connection.close()
    return True


def _route(connection, cursor, handler, method, path, query, body):
    user = _current_user(cursor, handler)

    if method == "GET" and path in ("/auth/me", "/session"):
        return 200, {"user": _public_user(user) if user else None}

    if method == "POST" and path == "/auth/register":
        name = " ".join(str(body.get("display_name", "")).split())[:80]
        email = str(body.get("email", "")).strip().lower()[:120]
        password = str(body.get("password", ""))
        if len(name) < 2 or "@" not in email or len(password) < 6:
            return 400, {"error": "Nhập tên hiển thị, email hợp lệ và mật khẩu từ 6 ký tự."}
        cursor.execute("SELECT 1 FROM marketplace_users WHERE email = %s", (email,))
        if cursor.fetchone():
            return 409, {"error": "Email này đã tồn tại."}
        wallet, id_hash = _user_blockchain_identity(email, "customer", "human")
        cursor.execute(
            """INSERT INTO marketplace_users(display_name, email, password_hash, role, account_kind, wallet_address, identity_hash)
               VALUES (%s, %s, %s, 'customer', 'human', %s, %s) RETURNING id""",
            (name, email, _hash_password(password), wallet, id_hash),
        )
        uid = int(cursor.fetchone()[0])
        _notify(
            cursor,
            "user_registered",
            "Tài khoản khách hàng mới định danh Blockchain",
            f"{name} ({wallet[:10]}...{wallet[-6:]}) vừa đăng ký trên sàn.",
            "user",
            uid,
        )
        token = secrets.token_urlsafe(32)
        with SESSION_LOCK:
            SESSIONS[token] = uid
        return 201, {
            "token": token,
            "user": {
                "id": uid,
                "display_name": name,
                "email": email,
                "role": "customer",
                "account_kind": "human",
                "wallet_address": wallet,
                "identity_hash": id_hash,
            },
        }

    if method == "POST" and path == "/auth/login":
        email = str(body.get("email", "")).strip().lower()
        password = str(body.get("password", ""))
        cursor.execute(
            """SELECT id, display_name, email, password_hash, role, account_kind, is_active, wallet_address, identity_hash
               FROM marketplace_users WHERE email = %s""",
            (email,),
        )
        row = cursor.fetchone()
        if not row or not _verify_password(password, row[3]):
            return 401, {"error": "Email hoặc mật khẩu không đúng."}
        if not row[6]:
            return 403, {"error": "Tài khoản đang bị tạm khóa."}
        wallet, id_hash = row[7], (row[8] or "").strip()
        if not wallet or not id_hash:
            wallet, id_hash = _user_blockchain_identity(row[2], row[4], row[5])
            cursor.execute("UPDATE marketplace_users SET wallet_address=%s, identity_hash=%s WHERE id=%s", (wallet, id_hash, int(row[0])))
        token = secrets.token_urlsafe(32)
        with SESSION_LOCK:
            SESSIONS[token] = int(row[0])
        return 200, {
            "token": token,
            "user": {
                "id": int(row[0]),
                "display_name": row[1],
                "email": row[2],
                "role": row[4],
                "account_kind": row[5],
                "wallet_address": wallet,
                "identity_hash": id_hash,
            },
        }

    if method == "POST" and path == "/auth/logout":
        with SESSION_LOCK:
            SESSIONS.pop(_token(handler), None)
        return 200, {"ok": True}

    if method == "GET" and path == "/products":
        return 200, _products_payload(cursor, query, user)

    if method == "GET" and path == "/product":
        pid = int((query.get("id") or [0])[0])
        detail = _product_detail(cursor, pid, user, query=query)
        return (200, detail) if detail else (404, {"error": "Không tìm thấy sản phẩm."})

    if method == "GET" and path == "/provenance/user":
        uid = int((query.get("id") or [0])[0] or 0)
        limit = min(100, max(1, int((query.get("limit") or [10])[0] or 10)))
        offset = max(0, int((query.get("offset") or [0])[0] or 0))
        is_admin = bool(user and user["role"] == "admin")
        profile = _user_profile_and_history(cursor, uid, include_private=is_admin, limit=limit, offset=offset)
        return (200, profile) if profile else (404, {"error": "Không tìm thấy hồ sơ khách hàng."})

    if method == "GET" and path == "/favorites":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        cursor.execute(
            """SELECT p.id, p.name, p.category, p.price, p.image_url, p.shop_name, p.shop_code
               FROM marketplace_favorites f
               JOIN marketplace_products p ON p.id = f.product_id
               WHERE f.user_id = %s AND p.status = 'active'
               ORDER BY f.created_at DESC""",
            (user["id"],),
        )
        items = [
            {
                "id": int(r[0]),
                "name": r[1],
                "category": r[2],
                "price": float(r[3]),
                "image_url": r[4],
                "shop_name": r[5],
                "shop_code": r[6],
            }
            for r in cursor.fetchall()
        ]
        return 200, {"favorites": items}

    if method == "POST" and path == "/favorites/toggle":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        pid = int(body.get("product_id", 0))
        cursor.execute("DELETE FROM marketplace_favorites WHERE user_id=%s AND product_id=%s RETURNING product_id", (user["id"], pid))
        if cursor.fetchone():
            return 200, {"saved": False}
        cursor.execute("INSERT INTO marketplace_favorites(user_id, product_id) VALUES (%s, %s) ON CONFLICT DO NOTHING", (user["id"], pid))
        return 200, {"saved": True}

    if method == "POST" and path == "/orders/place":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        items = body.get("items") or [{"product_id": body.get("product_id"), "quantity": body.get("quantity", 1)}]
        resolved, total = [], 0.0
        for item in items[:20]:
            pid, qty = int(item.get("product_id", 0)), max(1, min(20, int(item.get("quantity", 1))))
            cursor.execute("SELECT id, name, price, shop_name FROM marketplace_products WHERE id=%s AND status='active'", (pid,))
            p = cursor.fetchone()
            if not p:
                return 404, {"error": f"Sản phẩm #{pid} không còn bán."}
            resolved.append((int(p[0]), p[1], qty, float(p[2]), p[3]))
            total += float(p[2]) * qty
        cursor.execute(
            "INSERT INTO marketplace_orders(buyer_id, status, total_amount, is_simulated) VALUES (%s, 'placed', %s, FALSE) RETURNING id",
            (user["id"], total),
        )
        oid = int(cursor.fetchone()[0])
        for pid, name, qty, price, _shop_name in resolved:
            cursor.execute(
                "INSERT INTO marketplace_order_items(order_id, product_id, product_name_snapshot, quantity, unit_price) VALUES (%s, %s, %s, %s, %s)",
                (oid, pid, name, qty, price),
            )
        _notify(
            cursor,
            "order_placed",
            f"Đơn hàng #{oid} mới từ {user['display_name']}",
            f"Khách hàng {user['display_name']} ({user['wallet_address'][:10]}...) vừa đặt đơn #{oid}.",
            "order",
            oid,
        )
        return 201, {"order_id": oid, "status": "placed", "total_amount": total}

    if method == "POST" and path == "/orders/confirm-delivery":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        oid = int(body.get("order_id", 0))
        cursor.execute(
            """UPDATE marketplace_orders
               SET status = 'delivered', delivered_at = COALESCE(delivered_at, now())
               WHERE id = %s AND buyer_id = %s AND status IN ('placed', 'shipped')
               RETURNING id""",
            (oid, user["id"]),
        )
        if not cursor.fetchone():
            return 404, {"error": "Không tìm thấy đơn hàng chờ xác nhận nhận hàng của bạn."}
        return 200, {"ok": True, "order_id": oid, "status": "delivered"}

    if method == "GET" and path == "/orders/my":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        cursor.execute(
            "SELECT id, status, total_amount, placed_at, delivered_at FROM marketplace_orders WHERE buyer_id=%s ORDER BY placed_at DESC LIMIT 60",
            (user["id"],),
        )
        orders = []
        for o in cursor.fetchall():
            cursor.execute(
                """SELECT oi.id, oi.product_id, oi.product_name_snapshot, oi.quantity, oi.unit_price,
                          r.id, r.moderation_status, r.ml_category, coalesce(p.shop_name, 'TrustReview Mall')
                   FROM marketplace_order_items oi
                   LEFT JOIN marketplace_products p ON p.id = oi.product_id
                   LEFT JOIN marketplace_reviews r ON r.order_item_id = oi.id AND r.removed_at IS NULL
                   WHERE oi.order_id = %s""",
                (o[0],),
            )
            items = [
                {
                    "order_item_id": int(i[0]),
                    "product_id": i[1],
                    "product_name": i[2],
                    "quantity": int(i[3]),
                    "unit_price": float(i[4]),
                    "review_id": int(i[5]) if i[5] else None,
                    "review_moderation_status": i[6],
                    "review_ml_category": i[7] if i[6] == "approved" else None,
                    "review_ml_label": ML_CATEGORY_LABELS.get(i[7]) if i[6] == "approved" and i[7] else None,
                    "shop_name": i[8],
                }
                for i in cursor.fetchall()
            ]
            orders.append({
                "id": int(o[0]),
                "status": o[1],
                "total_amount": float(o[2]),
                "placed_at": o[3],
                "delivered_at": o[4],
                "items": items,
            })
        return 200, {"orders": orders}

    if method == "POST" and path == "/reviews/create":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        order_item_id = int(body.get("order_item_id", 0))
        rating = max(1, min(5, int(body.get("rating", 5))))
        content = " ".join(str(body.get("content", "")).split())[:5000]
        cursor.execute(
            """SELECT oi.product_id, o.buyer_id, o.status, p.name, p.shop_name
               FROM marketplace_order_items oi
               JOIN marketplace_orders o ON o.id = oi.order_id
               LEFT JOIN marketplace_products p ON p.id = oi.product_id
               WHERE oi.id = %s""",
            (order_item_id,),
        )
        row = cursor.fetchone()
        if not row or int(row[1]) != user["id"]:
            return 403, {"error": "Bạn chỉ có thể đánh giá sản phẩm thuộc đơn hàng của chính mình."}
        if row[2] != "delivered":
            return 400, {"error": "Hãy bấm 'Xác nhận đã nhận hàng' trước khi gửi đánh giá."}
        cursor.execute("SELECT 1 FROM marketplace_reviews WHERE order_item_id=%s AND removed_at IS NULL", (order_item_id,))
        if cursor.fetchone():
            return 409, {"error": "Mục đơn hàng này đã được bạn đánh giá trước đó."}

        digest = _review_hash(content)
        # Không tự động gắn tag phân loại khi mới gửi — chờ Admin chạy Quét sàn & Phê duyệt!
        cursor.execute(
            """INSERT INTO marketplace_reviews(
                   product_id, user_id, order_item_id, source, content, normalized_hash,
                   rating, verification_status, ml_status, ml_category, ml_proposed_category, moderation_status
               )
               VALUES (%s, %s, %s, 'user', %s, %s, %s, 'verified_purchase', 'not_processed', NULL, NULL, 'pending')
               RETURNING id""",
            (row[0], user["id"], order_item_id, content, digest, rating),
        )
        rid = int(cursor.fetchone()[0])
        record_hash = _event_and_provenance(
            cursor,
            rid,
            row[0],
            user["id"],
            "review_registered",
            digest,
            None,
            "not_processed",
            {
                "rating": rating,
                "shop_name": row[4],
                "product_name": row[3],
                "customer_wallet": user.get("wallet_address"),
            },
        )
        _notify(
            cursor,
            "review_created",
            f"Review mới #{rid} chưa gắn tag ML ({row[4] or 'Shop'})",
            f"{user['display_name']} vừa đánh giá “{row[3] or 'Sản phẩm'}”. Hãy chạy Quét sàn để mô hình ML phân loại và duyệt tag.",
            "review",
            rid,
        )
        return 201, {
            "review_id": rid,
            "content_hash": digest,
            "provenance_hash": record_hash,
            "ml_status": "not_processed",
            "moderation_status": "pending",
            "message": "Đã ghi nhận review lên sổ provenance! Bài đánh giá sẽ hiển thị trong bộ lọc Hữu ích sau khi Admin quét ML và phê duyệt.",
        }

    if method == "POST" and path == "/complaints/create":
        user, err = _require_user(cursor, handler)
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})
        review_id = int(body.get("review_id", 0))
        reason = " ".join(str(body.get("reason", "")).split())[:500]
        if len(reason) < 5:
            return 400, {"error": "Vui lòng mô tả lý do báo cáo cụ thể hơn (tối thiểu 5 ký tự)."}
        cursor.execute(
            """SELECT r.id, r.product_id, r.content, r.normalized_hash, coalesce(p.shop_name, 'Shop'), coalesce(p.name, 'Sản phẩm')
               FROM marketplace_reviews r
               LEFT JOIN marketplace_products p ON p.id = r.product_id
               WHERE r.id = %s AND r.removed_at IS NULL""",
            (review_id,),
        )
        row = cursor.fetchone()
        if not row:
            return 404, {"error": "Không tìm thấy review cần báo cáo."}
        digest = row[3].strip()
        cursor.execute(
            """INSERT INTO marketplace_complaints(review_id, submitted_by, reason, content_snapshot, review_hash)
               VALUES (%s, %s, %s, %s, %s) RETURNING id""",
            (review_id, user["id"], reason, row[2], digest),
        )
        cid = int(cursor.fetchone()[0])
        _event_and_provenance(
            cursor,
            review_id,
            row[1],
            user["id"],
            "complaint_submitted",
            digest,
            None,
            "open",
            {"complaint_id": cid, "reason": reason, "reporter_wallet": user.get("wallet_address")},
        )
        _notify(
            cursor,
            "complaint_created",
            f"Report #{cid} từ khách hàng đối với Review #{review_id}",
            f"{user['display_name']} báo cáo bài đánh giá tại {row[4]} · {row[5]}: “{reason[:90]}”",
            "complaint",
            cid,
        )
        _notify_blockchain(
            cursor,
            "warning",
            f"Report khách hàng #{cid} cho Review #{review_id}",
            f"Khách hàng {user['display_name']} gửi khiếu nại: {reason}",
            source="customer-report",
            ref_kind="review",
            ref_id=str(review_id),
        )
        return 201, {"complaint_id": cid, "review_hash": digest}

    # --- CÁC CHỨC NĂNG QUẢN TRỊ TRỌNG TÂM CỦA ADMIN ---
    if path.startswith("/admin/"):
        user, err = _require_user(cursor, handler, role="admin")
        if err or user is None:
            return err or (401, {"error": "Vui lòng đăng nhập."})

        if method == "GET" and path == "/admin/dashboard":
            return 200, _admin_dashboard(cursor, user["id"])

        if method == "GET" and path == "/admin/ml/scan-status":
            return 200, _admin_scan_status(cursor)

        if method == "POST" and path == "/admin/ml/scan":
            reset_all = bool(body.get("reset_all", False))
            started, state = _trigger_background_scan(actor_id=user["id"], reset_all=reset_all)
            return (202 if started else 200), {"started": started, "scan_status": state}

        if method == "POST" and path == "/admin/reviews/reset":
            with SCAN_LOCK:
                if SCAN_STATE["running"]:
                    return 409, {"error": "Tiến trình quét ML đang chạy ngầm, vui lòng đợi hoàn tất trước khi tạo lại."}
            connection.commit()
            inserted = _wipe_and_recreate_reviews(connection, actor_id=user["id"])
            auto_scan = bool(body.get("start_scan", True))
            scan_state = None
            if auto_scan:
                _, scan_state = _trigger_background_scan(actor_id=user["id"], reset_all=False)
            else:
                fresh_cur = connection.cursor()
                try:
                    scan_state = _admin_scan_status(fresh_cur)
                finally:
                    fresh_cur.close()
            return 200, {
                "ok": True,
                "recreated_reviews": inserted,
                "scan_started": auto_scan,
                "scan_status": scan_state,
            }

        if method == "GET" and path == "/admin/ml/pending":
            return 200, _admin_pending_ml_reviews(cursor, query)

        if method == "POST" and path == "/admin/ml/approve":
            result = _admin_approve_ml_decisions(cursor, user, body)
            return 200, result

        if method == "GET" and path == "/admin/provenance/query":
            return 200, _admin_provenance_query(cursor, query)

        if method == "POST" and path == "/admin/complaints/status":
            cid = int(body.get("complaint_id", 0))
            status = str(body.get("status", "resolved")).strip()
            note = " ".join(str(body.get("resolution_note", "")).split())[:500] or None
            hide_review = bool(body.get("remove_review", False))
            force_tag = str(body.get("assign_ml_category") or "").strip() or None

            if status not in ("open", "reviewing", "resolved", "dismissed"):
                return 400, {"error": "Trạng thái xử lý report không hợp lệ."}
            cursor.execute(
                """UPDATE marketplace_complaints
                   SET status = %s,
                       resolution_note = %s,
                       resolved_by = %s,
                       resolved_at = CASE WHEN %s IN ('resolved', 'dismissed') THEN now() ELSE NULL END
                   WHERE id = %s
                   RETURNING review_id, review_hash""",
                (status, note, user["id"], status, cid),
            )
            row = cursor.fetchone()
            if not row:
                return 404, {"error": "Không tìm thấy report cần phê duyệt."}
            review_id, review_hash = row[0], (row[1] or "").strip()

            if review_id:
                cursor.execute("SELECT product_id FROM marketplace_reviews WHERE id = %s", (review_id,))
                prow = cursor.fetchone()
                pid = int(prow[0]) if prow and prow[0] else None
                if status == "resolved" and force_tag in ALL_ML_CATEGORIES:
                    cursor.execute(
                        """UPDATE marketplace_reviews
                           SET moderation_status = 'approved',
                               ml_category = %s,
                               ml_status = CASE WHEN %s = 'genuine' THEN 'processed_real' ELSE 'processed_suspected_fake' END,
                               moderated_by = %s,
                               moderated_at = now(),
                               moderation_note = %s
                           WHERE id = %s""",
                        (force_tag, force_tag, user["id"], note or f"Gắn tag từ Report #{cid}", int(review_id)),
                    )
                    _refresh_review_batch_merkle_roots(cursor, [int(review_id)])
                if status == "resolved" and hide_review:
                    cursor.execute(
                        "UPDATE marketplace_reviews SET removed_at = now(), removed_reason = 'complaint_resolved' WHERE id = %s",
                        (int(review_id),),
                    )
                    _refresh_review_batch_merkle_roots(cursor, [int(review_id)])

                _event_and_provenance(
                    cursor,
                    int(review_id),
                    pid,
                    user["id"],
                    "complaint_moderated",
                    review_hash,
                    None,
                    status,
                    {
                        "complaint_id": cid,
                        "resolution_note": note,
                        "assign_ml_category": force_tag,
                        "remove_review": hide_review,
                    },
                )
            _notify(
                cursor,
                "complaint_updated",
                f"Đã phê duyệt Report #{cid} ({status})",
                note or f"Report #{cid} đã chuyển sang trạng thái {status}.",
                "review" if review_id else "complaint",
                int(review_id) if review_id else cid,
            )
            return 200, {"ok": True, "complaint_id": cid, "status": status}

        if method == "GET" and path == "/admin/simulation/status":
            return 200, _get_simulation_status(cursor)

        if method == "POST" and path == "/admin/simulation/toggle":
            with SIM_LOCK:
                if "enabled" in body:
                    SIM_STATE["enabled"] = bool(body.get("enabled"))
                else:
                    SIM_STATE["enabled"] = not bool(SIM_STATE["enabled"])
                now_enabled = SIM_STATE["enabled"]
            return 200, {"ok": True, "enabled": now_enabled, **_get_simulation_status(cursor)}

        if method == "POST" and path == "/admin/simulation/step":
            force_reg = bool(body.get("force_register", True))
            entry = _sim_run_one_step(force_register=force_reg)
            return 200, {"ok": True, "entry": entry, **_get_simulation_status(cursor)}

        if method == "POST" and path == "/admin/notifications/read":
            nid = body.get("id")
            if nid:
                cursor.execute("UPDATE marketplace_notifications SET is_read = TRUE WHERE id = %s", (int(nid),))
            else:
                cursor.execute("UPDATE marketplace_notifications SET is_read = TRUE WHERE is_read = FALSE")
            return 200, {"ok": True}

        if method == "POST" and path == "/admin/notifications/state":
            nid = int(body.get("id", 0))
            if nid <= 0:
                return 400, {"error": "Thiếu id thông báo hợp lệ."}
            cursor.execute("SELECT 1 FROM marketplace_notifications WHERE id = %s", (nid,))
            if not cursor.fetchone():
                return 404, {"error": "Không tìm thấy thông báo."}
            cursor.execute(
                "SELECT saved, hidden FROM marketplace_notification_state WHERE notification_id=%s AND admin_id=%s",
                (nid, user["id"]),
            )
            cur_row = cursor.fetchone()
            saved = bool(cur_row[0]) if cur_row else False
            hidden = bool(cur_row[1]) if cur_row else False
            if "saved" in body:
                saved = bool(body.get("saved"))
            if "hidden" in body:
                hidden = bool(body.get("hidden"))
            cursor.execute(
                """INSERT INTO marketplace_notification_state(notification_id, admin_id, saved, hidden, updated_at)
                   VALUES (%s, %s, %s, %s, now())
                   ON CONFLICT (notification_id, admin_id)
                   DO UPDATE SET saved = EXCLUDED.saved, hidden = EXCLUDED.hidden, updated_at = now()""",
                (nid, user["id"], saved, hidden),
            )
            return 200, {"ok": True, "id": nid, "saved": saved, "hidden": hidden}

        if method == "POST" and path == "/admin/notifications/unhide-all":
            cursor.execute(
                "UPDATE marketplace_notification_state SET hidden = FALSE, updated_at = now() WHERE admin_id = %s AND hidden = TRUE",
                (user["id"],),
            )
            return 200, {"ok": True}

    return 404, {"error": "Endpoint không tồn tại."}
