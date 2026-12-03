"""Review Provenance Registry marketplace: PostgreSQL-backed demo APIs and workers."""

import _bootstrap
import csv
import hashlib
import json
import os
import random
import re
import secrets
import threading
import time
from datetime import datetime, timezone
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit

import db
from classify import normalize_text
from config import (
    MARKETPLACE_DIR,
    MARKETPLACE_ASSETS_DIR,
    MARKETPLACE_RAW_CSV_PATH,
    MARKETPLACE_SCHEMA_PATH,
    MARKETPLACE_TRAIN_CSV_PATH,
    MODEL_PATH,
    BLOCKCHAIN_SAMPLE_BATCH_DIR,
)
from marketplace_catalog import CATALOG as TECH_CATALOG, pick_price, image_url as catalog_image_url, get_random_catalog_item

SCHEMA_PATH = MARKETPLACE_SCHEMA_PATH
SESSION_COOKIE = "marketplace_session"
SESSIONS = {}
SESSION_LOCK = threading.Lock()
WORKER_STOP = threading.Event()
WORKERS = []
MODEL_BUNDLE = None
PREDICTOR = None
MAX_ACTIVE_REVIEWS_PER_TEXT = 3
SCAN_INTERVAL_SECONDS = 30
SIMULATION_INTERVAL_SECONDS = 30
ACTION_GAP_SECONDS = 5
SIMULATED_REVIEW_LIMIT = 200
SIMULATED_EVENT_RETENTION_DAYS = 30
SIMULATED_PRICE_CAP = 2_000_000


def _say(stage, message):
    print(f"[SAN:{stage}] {message}", flush=True)


def configure_model(bundle, predict_function):
    global MODEL_BUNDLE, PREDICTOR
    MODEL_BUNDLE = bundle
    PREDICTOR = predict_function


def _password_hash(password, salt=None):
    salt = salt or secrets.token_bytes(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 160_000)
    return f"pbkdf2_sha256${salt.hex()}${digest.hex()}"


def _verify_password(password, encoded):
    try:
        algorithm, salt_hex, digest_hex = encoded.split("$", 2)
        if algorithm != "pbkdf2_sha256":
            return False
        candidate = _password_hash(password, bytes.fromhex(salt_hex)).split("$")[-1]
        return secrets.compare_digest(candidate, digest_hex)
    except (ValueError, TypeError):
        return False


def _hash_text(text):
    normalized = " ".join(str(text).split()).casefold()
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()


TECH_CATALOG_NAMES = [item["name"] for item in TECH_CATALOG]


def _category_label(raw):
    value = re.sub(r"_\d+$", "", str(raw or "")).replace("_", " ").strip()
    return value.title() if value else "Sản phẩm tổng hợp"


def _product_title(category):
    normalized = category.casefold()
    names = {
        "books": "Tuyển chọn sách và ấn phẩm",
        "home and kitchen": "Đồ dùng gia đình tuyển chọn",
        "electronics": "Thiết bị điện tử tuyển chọn",
        "beauty": "Chăm sóc cá nhân tuyển chọn",
        "clothing shoes and jewelry": "Thời trang và phụ kiện",
        "pet supplies": "Đồ dùng cho thú cưng",
        "sports and outdoors": "Dụng cụ thể thao và dã ngoại",
        "tools and home improvement": "Dụng cụ gia đình tiện ích",
        "toys and games": "Đồ chơi và trò chơi",
        "grocery and gourmet food": "Thực phẩm và đặc sản",
        "kindle store": "Sách điện tử tuyển chọn",
    }
    return names.get(normalized, f"Sản phẩm {category}")


def _tech_catalog_id_map(cursor):
    cursor.execute(
        "SELECT id, name FROM marketplace_products WHERE name = ANY(%s)",
        (TECH_CATALOG_NAMES,),
    )
    return {str(name): int(pid) for pid, name in cursor.fetchall()}


def _ensure_tech_catalog(cursor, connection):
    """Tạo/đồng bộ 50 sản phẩm công nghệ cho storefront và mô phỏng."""
    existing = _tech_catalog_id_map(cursor)
    for item in TECH_CATALOG:
        if item["name"] in existing:
            cursor.execute(
                """UPDATE marketplace_products
                   SET category=%s, description=%s, image_url=%s, status='active',
                       is_simulated=FALSE, updated_at=now(), deleted_at=NULL
                   WHERE id=%s""",
                (item["category"], item["desc"], catalog_image_url(item["img"]), existing[item["name"]]),
            )
            continue
        cursor.execute(
            """INSERT INTO marketplace_products(category,name,description,price,image_url,status,is_simulated)
               VALUES (%s,%s,%s,%s,%s,'active',FALSE) RETURNING id""",
            (
                item["category"],
                item["name"],
                item["desc"],
                pick_price(*item["price"]),
                catalog_image_url(item["img"]),
            ),
        )
        existing[item["name"]] = int(cursor.fetchone()[0])
    # Ẩn sản phẩm mô phỏng/cũ không thuộc danh mục 50 sản phẩm công nghệ
    cursor.execute(
        """UPDATE marketplace_products
           SET status='hidden', updated_at=now()
           WHERE status='active' AND name <> ALL(%s)""",
        (TECH_CATALOG_NAMES,),
    )
    connection.commit()
    return existing


def _pick_tech_product_id(existing_map, seed_value):
    names = sorted(existing_map)
    if not names:
        return None
    idx = int(hashlib.sha256(str(seed_value).encode("utf-8")).hexdigest(), 16) % len(names)
    return existing_map[names[idx]]


def _sync_existing_review_products(cursor, tech_map):
    cursor.execute(
        """SELECT id, source_row, product_id
           FROM marketplace_reviews
           WHERE source='csv' AND source_row < 1000000 AND product_id IS NOT NULL"""
    )
    updates = []
    for review_id, source_row, current_product_id in cursor.fetchall():
        product_id = _pick_tech_product_id(tech_map, source_row or review_id)
        if current_product_id != product_id:
            updates.append((review_id, product_id))

    batch_size = 1000
    for offset in range(0, len(updates), batch_size):
        batch = updates[offset:offset + batch_size]
        values = ",".join(["(%s::bigint,%s::bigint)"] * len(batch))
        parameters = [value for row in batch for value in row]
        cursor.execute(
            f"""UPDATE marketplace_reviews AS review
                SET product_id = mapping.product_id
                FROM (VALUES {values}) AS mapping(review_id, product_id)
                WHERE review.id = mapping.review_id
                  AND review.product_id IS DISTINCT FROM mapping.product_id""",
            parameters,
        )


def _notify(cursor, event_type, title, message, entity_type=None, entity_id=None):
    cursor.execute(
        """INSERT INTO marketplace_notifications
           (event_type,title,message,entity_type,entity_id)
           VALUES (%s,%s,%s,%s,%s)""",
        (event_type, title, message, entity_type, entity_id),
    )


def _event(cursor, event_type, details, review_id=None, product_id=None, actor_id=None,
           old_status=None, new_status=None):
    cursor.execute(
        """INSERT INTO marketplace_review_events
           (review_id,product_id,actor_id,event_type,old_status,new_status,details)
           VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb) RETURNING id""",
        (review_id, product_id, actor_id, event_type, old_status, new_status,
         json.dumps(details, ensure_ascii=False)),
    )
    return int(cursor.fetchone()[0])


def _provenance(cursor, event_id, event_type, digest, review_id=None):
    cursor.execute("SELECT pg_advisory_xact_lock(403912771)")
    cursor.execute("SELECT record_hash FROM marketplace_provenance ORDER BY id DESC LIMIT 1")
    row = cursor.fetchone()
    previous = row[0] if row else None
    timestamp = datetime.now(timezone.utc).isoformat(timespec="microseconds")
    payload = f"{previous or ''}|{digest}|{event_type}|{event_id}|{timestamp}"
    record_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    cursor.execute(
        """INSERT INTO marketplace_provenance
           (review_id,event_id,content_hash,previous_record_hash,record_hash,event_type,payload_text)
           VALUES (%s,%s,%s,%s,%s,%s,%s)""",
        (review_id, event_id, digest, previous, record_hash, event_type, payload),
    )
    return record_hash


def initialize(connection):
    """Create the dedicated schema and seed CSV reviews once, with visible boot stages."""
    _say("DB 1/5", "Tạo/đối chiếu các bảng marketplace riêng")
    sql = SCHEMA_PATH.read_text(encoding="utf-8")
    cursor = connection.cursor()
    try:
        for statement in db.split_sql_statements(sql):
            cursor.execute(statement)
        cursor.execute(
            "UPDATE marketplace_products SET price=%s,updated_at=now() WHERE is_simulated AND price>%s",
            (SIMULATED_PRICE_CAP, SIMULATED_PRICE_CAP),
        )
        connection.commit()
    finally:
        cursor.close()

    _say("DB 2/5", "Tạo tài khoản demo và cấu hình giới hạn mô phỏng")
    cursor = connection.cursor()
    try:
        samples = [
            ("Quản trị viên Review Registry", "admin@review.local", "Admin@Review2026!", "admin", "sample"),
            ("Khách hàng mẫu", "khach@review.local", "Review@1234", "customer", "sample"),
        ]
        for name, email, password, role, kind in samples:
            cursor.execute(
                """INSERT INTO marketplace_users(display_name,email,password_hash,role,account_kind)
                   VALUES (%s,%s,%s,%s,%s) ON CONFLICT(email) DO NOTHING""",
                (name, email, _password_hash(password), role, kind),
            )
        cursor.execute(
            """INSERT INTO marketplace_simulation_state(singleton_id)
               VALUES (1) ON CONFLICT(singleton_id) DO NOTHING"""
        )
        connection.commit()
    finally:
        cursor.close()

    _say("DB 3/5", "Nạp review từ CSV gốc (chạy một lần, bỏ qua dòng đã có)")
    _import_original_csv(connection)
    _say("DB 4/5", "Loading sample CSV batches and running model predictions")
    _import_sample_batches(connection)
    _say("DB 5/5", "Hoàn tất khởi tạo dữ liệu sàn")


def _import_original_csv(connection):
    if not MARKETPLACE_RAW_CSV_PATH.is_file():
        raise FileNotFoundError(f"Không tìm thấy CSV nguồn: {MARKETPLACE_RAW_CSV_PATH}")
    cursor = connection.cursor()
    try:
        _say("CSV", "Đảm bảo danh mục 50 sản phẩm công nghệ cho sàn")
        tech_map = _ensure_tech_catalog(cursor, connection)
        if not tech_map:
            raise RuntimeError("Không tạo được danh mục sản phẩm công nghệ")

        cursor.execute("""SELECT count(*),min(source_row),max(source_row)
                          FROM marketplace_reviews WHERE source='csv' AND source_row < 1000000""")
        existing, first_source_row, last_source_row = cursor.fetchone()
        existing = int(existing)
        if existing:
            _say("CSV", f"Đã có {existing:,} review CSV; đối chiếu các dòng còn thiếu")

        source_row_count = 0
        with MARKETPLACE_RAW_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            if not {"text_", "category"}.issubset(set(reader.fieldnames or [])):
                raise ValueError("CSV nguồn cần có các cột category và text_")
            for _ in reader:
                source_row_count += 1

        if existing == source_row_count and first_source_row == 1 and last_source_row == source_row_count:
            cursor.execute("""SELECT count(*) FROM marketplace_reviews r
                              LEFT JOIN marketplace_provenance p ON p.review_id=r.id
                              WHERE r.source='csv' AND r.source_row < 1000000 AND p.id IS NULL""")
            if int(cursor.fetchone()[0]) == 0:
                _say("CSV", f"Đã đồng bộ đủ {existing:,} review và provenance; bỏ qua ghi lại CSV")
                _sync_existing_review_products(cursor, tech_map)
                # Hide legacy category products
                cursor.execute(
                    "UPDATE marketplace_products SET status='hidden', updated_at=now() "
                    "WHERE is_simulated=FALSE AND status='active' AND name <> ALL(%s) AND description LIKE %s",
                    (list(TECH_CATALOG_NAMES), "%danh mục trong bộ dữ liệu review%"),
                )
                connection.commit()
                return

        insert = """INSERT INTO marketplace_reviews
            (product_id,source,source_row,content,normalized_hash,rating,source_label,
             verification_status,ml_status)
            VALUES (%s,'csv',%s,%s,%s,%s,%s,'dataset_import','not_processed')
            ON CONFLICT(source,source_row) DO NOTHING"""
        row_index = 0
        batch = []
        with MARKETPLACE_RAW_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            for row_index, row in enumerate(reader, 1):
                text = " ".join(str(row.get("text_") or "").split())
                if not text:
                    continue
                rating = 5
                try:
                    rating = max(1, min(5, round(float(row.get("rating") or 5))))
                except (TypeError, ValueError):
                    pass
                pid = _pick_tech_product_id(tech_map, row_index)
                batch.append((pid, row_index, text, _hash_text(text),
                              rating, str(row.get("label") or "OR/CG")))
                if len(batch) >= 1000:
                    cursor.executemany(insert, batch)
                    connection.commit()
                    batch.clear()
                    if row_index % 10_000 == 0:
                        _say("CSV", f"Đã đọc {row_index:,} dòng")
        if batch:
            cursor.executemany(insert, batch)
            connection.commit()

        cursor.execute("""SELECT r.id,r.source_row,r.normalized_hash FROM marketplace_reviews r
                       LEFT JOIN marketplace_provenance p ON p.review_id=r.id
                       WHERE r.source='csv' AND r.source_row < 1000000 AND p.id IS NULL""")
        provenance_rows = []
        for review_id, source_row, digest in cursor.fetchall():
            payload = f"csv|{source_row}|{digest}"
            record_hash = hashlib.sha256(payload.encode("utf-8")).hexdigest()
            provenance_rows.append((review_id, digest, record_hash, payload))
        cursor.executemany(
            """INSERT INTO marketplace_provenance(review_id,content_hash,record_hash,event_type,payload_text)
               VALUES (%s,%s,%s,'csv_import',%s) ON CONFLICT(record_hash) DO NOTHING""",
            provenance_rows,
        )

        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE source='csv' AND source_row < 1000000")
        imported = int(cursor.fetchone()[0])
        newly_added = max(0, imported - existing)
        if newly_added:
            _notify(cursor, "csv_import", "Đã đồng bộ dữ liệu review",
                    f"Đã nạp thêm {newly_added:,} review từ CSV gốc.", "import", None)
        # Hide legacy category products
        cursor.execute(
            "UPDATE marketplace_products SET status='hidden', updated_at=now() "
            "WHERE is_simulated=FALSE AND status='active' AND name <> ALL(%s)",
            (list(TECH_CATALOG_NAMES),),
        )
        connection.commit()
        _say("CSV", f"Tổng {imported:,} review CSV sau đối chiếu {row_index:,} dòng nguồn")
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()


def _import_sample_batches(connection):
    files = sorted(BLOCKCHAIN_SAMPLE_BATCH_DIR.glob("*.csv"))
    if not files:
        _say("BATCH CSV", f"No sample CSV files found in {BLOCKCHAIN_SAMPLE_BATCH_DIR}")
        return
    if MODEL_BUNDLE is None or PREDICTOR is None:
        raise RuntimeError("The model must be loaded before sample batches are imported")

    for file_index, path in enumerate(files):
        file_hash = hashlib.sha256(path.read_bytes()).hexdigest()
        batch_key = f"csv-{path.stem.lower()}-{file_hash[:10]}"
        cursor = connection.cursor()
        try:
            cursor.execute("SELECT 1 FROM marketplace_prediction_batches WHERE batch_key=%s", (batch_key,))
            exists = cursor.fetchone() is not None
        finally:
            cursor.close()
        if exists:
            _say("BATCH CSV", f"Skipped already loaded file {path.name}")
            continue
        with path.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            if not {"category", "text_"}.issubset(set(reader.fieldnames or [])):
                raise ValueError(f"Sample batch {path.name} needs category and text_ columns")
            rows = []
            for row_index, row in enumerate(reader, 1):
                text = " ".join(str(row.get("text_") or "").split())
                if not text:
                    continue
                rating = 5
                try:
                    rating = max(1, min(5, round(float(row.get("rating") or 5))))
                except (TypeError, ValueError):
                    pass
                rows.append((row_index, _category_label(row.get("category")), text, rating,
                             str(row.get("label") or ""), PREDICTOR(MODEL_BUNDLE, text)))
        if not rows:
            raise ValueError(f"Sample batch {path.name} contains no valid review rows")

        cursor = connection.cursor()
        try:
            cursor.execute(
                """INSERT INTO marketplace_prediction_batches
                   (batch_key,source_file,file_sha256,model_version,source,review_count)
                   VALUES (%s,%s,%s,%s,'csv',%s)
                   ON CONFLICT(batch_key) DO NOTHING RETURNING id""",
                (batch_key, path.name, file_hash, MODEL_PATH.name, len(rows)),
            )
            batch = cursor.fetchone()
            if not batch:
                connection.rollback()
                _say("BATCH CSV", f"Skipped already loaded file {path.name}")
                continue
            batch_id = int(batch[0])

            cursor.execute("SELECT category,id FROM marketplace_products WHERE status='active'")
            products = {str(category): int(product_id) for category, product_id in cursor.fetchall()}
            image_files = sorted(MARKETPLACE_ASSETS_DIR.glob("product-*.png"))
            categories = list(dict.fromkeys(row[1] for row in rows))
            for index, category in enumerate(categories):
                if category in products:
                    continue
                image = f"/marketplace/assets/{image_files[index % len(image_files)].name}" if image_files else "/marketplace/assets/no-image.png"
                cursor.execute(
                    """INSERT INTO marketplace_products(category,name,description,price,image_url,status)
                       VALUES (%s,%s,%s,%s,%s,'active') RETURNING id""",
                    (category, _product_title(category), "Sample product for review batch.",
                     99_000 + index * 75_000, image),
                )
                products[category] = int(cursor.fetchone()[0])

            for row_index, category, text, rating, source_label, prediction in rows:
                digest = _hash_text(text)
                status = "processed_suspected_fake" if prediction["label"] == 1 else "processed_real"
                source_row = 1_000_000 + file_index * 100_000 + row_index
                cursor.execute(
                    """INSERT INTO marketplace_reviews
                       (product_id,source,source_row,content,normalized_hash,rating,source_label,
                        verification_status,ml_status,ml_probability,model_version)
                       VALUES (%s,'csv',%s,%s,%s,%s,%s,'dataset_import',%s,%s,%s)
                       RETURNING id""",
                    (products[category], source_row, text, digest, rating, source_label,
                     status, prediction["probability_fake_raw"], MODEL_PATH.name),
                )
                review_id = int(cursor.fetchone()[0])
                cursor.execute(
                    """INSERT INTO marketplace_predictions
                       (review_id,batch_id,model_version,predicted_label,fake_probability)
                       VALUES (%s,%s,%s,%s,%s)""",
                    (review_id, batch_id, MODEL_PATH.name, prediction["label"],
                     prediction["probability_fake_raw"]),
                )
                event_id = _event(
                    cursor, "review_ml_processed",
                    {"batch_id": batch_key, "source_file": path.name, "prediction": status},
                    review_id=review_id, product_id=products[category], new_status=status,
                )
                _provenance(cursor, event_id, "review_ml_processed", digest, review_id)

            _notify(cursor, "csv_batch_imported", "Sample review batch classified",
                    f"{path.name}: {len(rows)} review predictions stored in PostgreSQL.", "batch", batch_id)
            connection.commit()
            _say("BATCH CSV", f"Imported {path.name}: {len(rows)} reviews as {batch_key}")
        except Exception:
            connection.rollback()
            raise
        finally:
            cursor.close()


def start_workers():
    if WORKERS:
        return
    WORKER_STOP.clear()
    for target, name in ((_scan_loop, "marketplace-duplicate-scan"),
                         (_simulation_loop, "marketplace-simulation"),
                         (_product_retention_loop, "marketplace-product-retention")):
        thread = threading.Thread(target=target, name=name, daemon=True)
        thread.start()
        WORKERS.append(thread)
    _say("WORKER", "Bật quét trùng 30 giây, mô phỏng tuần tự và dọn sản phẩm quá hạn")


def stop_workers():
    WORKER_STOP.set()
    for thread in WORKERS:
        thread.join(timeout=2)
    WORKERS.clear()


def _scan_loop():
    while not WORKER_STOP.wait(SCAN_INTERVAL_SECONDS):
        connection = None
        try:
            connection = db.connect()
            cursor = connection.cursor()
            cursor.execute(
                """SELECT normalized_hash, count(*)
                   FROM marketplace_reviews WHERE removed_at IS NULL
                   GROUP BY normalized_hash HAVING count(*) > %s""",
                (MAX_ACTIVE_REVIEWS_PER_TEXT,),
            )
            groups = cursor.fetchall()
            removed = 0
            for digest, count in groups:
                cursor.execute(
                    """SELECT id,content,product_id,source FROM marketplace_reviews
                       WHERE normalized_hash=%s AND removed_at IS NULL
                       ORDER BY registered_at,id LIMIT 1""",
                    (digest,),
                )
                item = cursor.fetchone()
                if item is None:
                    continue
                oldest_id, content, product_id, source = item
                event_id = _event(cursor, "duplicate_review_removed",
                                  {"deleted_review_id": int(oldest_id), "hash": digest,
                                   "source": source, "content_excerpt": content[:140],
                                   "duplicate_count_before_removal": int(count)},
                                  product_id=product_id, old_status="active", new_status="removed")
                _provenance(cursor, event_id, "duplicate_review_removed", digest)
                cursor.execute("DELETE FROM marketplace_reviews WHERE id=%s", (oldest_id,))
                _notify(cursor, "duplicate_review_removed", "Đã dọn review trùng",
                        f"Đã xóa bản cũ nhất của nội dung lặp ({int(count)} bản trước khi dọn).",
                        "review", int(oldest_id))
                removed += 1
            cursor.execute("UPDATE marketplace_simulation_state SET last_scan_at=now() WHERE singleton_id=1")
            cursor.execute(
                "DELETE FROM marketplace_notifications WHERE created_at < now() - (%s * interval '1 day')",
                (SIMULATED_EVENT_RETENTION_DAYS,),
            )
            cursor.execute(
                """DELETE FROM marketplace_review_events
                   WHERE occurred_at < now() - (%s * interval '1 day')
                     AND event_type NOT IN ('review_marked_suspected_fake',
                                            'review_complaint_created',
                                            'duplicate_review_removed')""",
                (SIMULATED_EVENT_RETENTION_DAYS,),
            )
            connection.commit()
            _say("SCAN", f"Quét xong: {len(groups)} nhóm vượt ngưỡng; đã xóa bản cũ nhất ở {removed} nhóm")
            if not groups:
                _say("SCAN", "Không có review trùng vượt ngưỡng; thao tác xóa theo lịch mô phỏng vẫn chạy độc lập")
        except Exception as error:
            if connection:
                connection.rollback()
            _say("SCAN ERROR", f"DB/review-dedup: {error}")
        finally:
            if connection:
                connection.close()


def _simulation_loop():
    while not WORKER_STOP.wait(SIMULATION_INTERVAL_SECONDS):
        connection = None
        try:
            connection = db.connect()
            cursor = connection.cursor()
            cursor.execute("SELECT enabled FROM marketplace_simulation_state WHERE singleton_id=1")
            state = cursor.fetchone()
            connection.commit()
            cursor.close()
            if not state or not state[0]:
                continue
            connection.close()
            connection = None
            _say("SIM", "Bắt đầu chu kỳ giả lập; mỗi hành động cách nhau 5 giây")
            user_id = _sim_add_user()
            if WORKER_STOP.wait(ACTION_GAP_SECONDS):
                break
            product_id = _sim_add_product()
            if WORKER_STOP.wait(ACTION_GAP_SECONDS):
                break
            _sim_update_product(product_id)
            if WORKER_STOP.wait(ACTION_GAP_SECONDS):
                break
            _sim_hide_old_product(product_id)
            if WORKER_STOP.wait(ACTION_GAP_SECONDS):
                break
            order_id, item_id, bought_product = _sim_place_order(user_id, product_id)
            if WORKER_STOP.wait(ACTION_GAP_SECONDS):
                break
            _sim_deliver_order(order_id)
            if WORKER_STOP.wait(ACTION_GAP_SECONDS):
                break
            _sim_publish_review(user_id, item_id, bought_product)
            _say("SIM", "Chu kỳ hoàn tất: tài khoản → sản phẩm → cập nhật/ẩn → mua → giao thành công → review")
            connection = db.connect()
            cursor = connection.cursor()
            cursor.execute("UPDATE marketplace_simulation_state SET last_cycle_at=now(), cycle_count=cycle_count+1, updated_at=now() WHERE singleton_id=1")
            connection.commit()
            cursor.close()
        except Exception as error:
            if connection:
                connection.rollback()
            _say("SIM ERROR", f"simulation/workflow: {error}")
        finally:
            if connection:
                connection.close()


def _with_cursor(action):
    connection = db.connect()
    cursor = connection.cursor()
    try:
        result = action(connection, cursor)
        connection.commit()
        return result
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()
        connection.close()


def _sim_add_user():
    def work(conn, cur):
        cur.execute("SELECT id FROM marketplace_users WHERE account_kind='simulated' ORDER BY id DESC LIMIT 1")
        last = cur.fetchone()
        cur.execute("SELECT count(*) FROM marketplace_users WHERE account_kind='simulated'")
        if int(cur.fetchone()[0]) >= 50:
            if last:
                _say("SIM", "Giới hạn 50 tài khoản đạt; tái sử dụng tài khoản giả lập gần nhất")
                return int(last[0])
        label = secrets.token_hex(3)
        email = f"khach-{label}@simulation.local"
        cur.execute("INSERT INTO marketplace_users(display_name,email,password_hash,role,account_kind) VALUES (%s,%s,%s,'customer','simulated') RETURNING id",
                    (f"Khách mô phỏng {label.upper()}", email, _password_hash(secrets.token_urlsafe(12))))
        user_id = int(cur.fetchone()[0])
        _notify(cur, "user_created", "Tài khoản mô phỏng mới", f"{email} vừa được tạo trong sàn.", "user", user_id)
        return user_id
    return _with_cursor(work)


def _sim_add_product():
    def work(conn, cur):
        item = get_random_catalog_item()
        cur.execute("SELECT id, status FROM marketplace_products WHERE name=%s", (item["name"],))
        row = cur.fetchone()
        if row:
            pid, status = int(row[0]), str(row[1])
            if status != "active":
                cur.execute(
                    "UPDATE marketplace_products SET status='active', deleted_at=NULL, updated_at=now(), "
                    "category=%s, description=%s, image_url=%s, is_simulated=FALSE WHERE id=%s",
                    (item["category"], item["desc"], catalog_image_url(item["img"]), pid),
                )
            return pid
        cur.execute(
            """INSERT INTO marketplace_products(category,name,description,price,image_url,status,is_simulated)
               VALUES (%s,%s,%s,%s,%s,'active',FALSE) RETURNING id""",
            (item["category"], item["name"], item["desc"], pick_price(*item["price"]), catalog_image_url(item["img"])),
        )
        product_id = int(cur.fetchone()[0])
        _event(cur, "product_created", {"name": item["name"], "category": item["category"]}, product_id=product_id, new_status="active")
        _notify(cur, "product_created", "Sản phẩm mới được thêm", f"{item['name']} vừa được thêm vào sàn.", "product", product_id)
        return product_id
    return _with_cursor(work)


def _sim_update_product(product_id):
    if not product_id:
        return
    def work(conn, cur):
        cur.execute("UPDATE marketplace_products SET price=LEAST(round((price * 1.03)::numeric,2),%s), updated_at=now() WHERE id=%s AND status='active' AND price<%s RETURNING name,price", (SIMULATED_PRICE_CAP, product_id, SIMULATED_PRICE_CAP))
        row = cur.fetchone()
        if row:
            _event(cur, "product_updated", {"name": row[0], "new_price": float(row[1])}, product_id=product_id, old_status="active", new_status="updated")
            _notify(cur, "product_updated", "Thông tin sản phẩm được cập nhật", f"{row[0]} · Giá mới {row[1]}.", "product", product_id)
    _with_cursor(work)


def _sim_hide_old_product(new_product_id):
    def work(conn, cur):
        cur.execute("SELECT id,name FROM marketplace_products WHERE is_simulated AND status='active' AND id<>%s ORDER BY created_at LIMIT 1", (new_product_id or -1,))
        row = cur.fetchone()
        if not row:
            return
        cur.execute("UPDATE marketplace_products SET status='deleted', deleted_at=now(), updated_at=now() WHERE id=%s", (row[0],))
        _event(cur, "product_soft_deleted", {"name": row[1], "purge_after_days": 30}, product_id=int(row[0]), old_status="active", new_status="deleted")
        _notify(cur, "product_deleted", "Sản phẩm đã được ẩn", f"{row[1]} chuyển sang trạng thái đã xóa; sẽ dọn sau 30 ngày.", "product", int(row[0]))
    _with_cursor(work)


def _sim_place_order(user_id, preferred_product_id=None):
    def work(conn, cur):
        product = None
        if preferred_product_id:
            cur.execute("SELECT id,name,price FROM marketplace_products WHERE id=%s AND status='active'", (preferred_product_id,))
            product = cur.fetchone()
        if not product:
            cur.execute("SELECT id,name,price FROM marketplace_products WHERE status='active' AND is_simulated=FALSE ORDER BY id LIMIT 1")
            product = cur.fetchone()
        if not product:
            cur.execute("SELECT id,name,price FROM marketplace_products WHERE status='active' ORDER BY id LIMIT 1")
            product = cur.fetchone()
        if not product:
            raise RuntimeError("Không có sản phẩm hoạt động để tạo đơn mô phỏng")
        cur.execute("SELECT max_simulated_orders FROM marketplace_simulation_state WHERE singleton_id=1")
        cap = int(cur.fetchone()[0])
        cur.execute("SELECT count(*) FROM marketplace_orders WHERE is_simulated")
        if int(cur.fetchone()[0]) >= cap:
            cur.execute("DELETE FROM marketplace_orders WHERE id=(SELECT id FROM marketplace_orders WHERE is_simulated ORDER BY placed_at LIMIT 1)")
        cur.execute("INSERT INTO marketplace_orders(buyer_id,status,total_amount,is_simulated) VALUES (%s,'placed',%s,TRUE) RETURNING id", (user_id, product[2]))
        order_id = int(cur.fetchone()[0])
        cur.execute("INSERT INTO marketplace_order_items(order_id,product_id,product_name_snapshot,unit_price) VALUES (%s,%s,%s,%s) RETURNING id", (order_id, product[0], product[1], product[2]))
        item_id = int(cur.fetchone()[0])
        _notify(cur, "order_placed", "Đơn hàng mô phỏng mới", f"Đơn #{order_id} đang chờ giao đến khách.", "order", order_id)
        return order_id, item_id, int(product[0])
    return _with_cursor(work)


def _sim_deliver_order(order_id):
    def work(conn, cur):
        cur.execute("UPDATE marketplace_orders SET status='delivered', delivered_at=now() WHERE id=%s RETURNING buyer_id", (order_id,))
        row = cur.fetchone()
        if row:
            _event(cur, "order_delivered", {"order_id": order_id, "buyer_id": int(row[0])}, actor_id=int(row[0]), old_status="placed", new_status="delivered")
            _notify(cur, "order_delivered", "Đơn hàng đã giao thành công", f"Đơn #{order_id} đủ điều kiện gửi review.", "order", order_id)
    _with_cursor(work)


def _daily_prediction_batch(cursor, family):
    batch_key = f"{family}-{datetime.now(timezone.utc):%Y%m%d}"
    cursor.execute(
        """INSERT INTO marketplace_prediction_batches
           (batch_key,model_version,source,review_count)
           VALUES (%s,%s,'model',1)
           ON CONFLICT(batch_key) DO UPDATE
           SET review_count=marketplace_prediction_batches.review_count+1
           RETURNING id""",
        (batch_key, MODEL_PATH.name),
    )
    return int(cursor.fetchone()[0]), batch_key


def _sample_training_review():
    if not MARKETPLACE_TRAIN_CSV_PATH.is_file():
        raise FileNotFoundError(f"Thiếu tập huấn luyện: {MARKETPLACE_TRAIN_CSV_PATH}")
    # Use reservoir sampling so the worker does not load the training split into memory.
    chosen = None
    with MARKETPLACE_TRAIN_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for index, row in enumerate(reader, 1):
            text = " ".join(str(row.get("text_") or row.get("text") or "").split())
            if text and random.randrange(index) == 0:
                chosen = (text, row.get("label"), row.get("rating"))
    if not chosen:
        raise ValueError("Không tìm thấy nội dung review trong train.csv")
    return chosen


def _sim_publish_review(user_id, item_id, product_id):
    text, label, rating = _sample_training_review()
    if PREDICTOR is None or MODEL_BUNDLE is None:
        raise RuntimeError("Mô hình dự đoán chưa được nạp")
    prediction = PREDICTOR(MODEL_BUNDLE, text)
    ml_status = "processed_suspected_fake" if prediction["label"] == 1 else "processed_real"
    try:
        rating = max(1, min(5, round(float(rating)))) if rating else 5
    except (TypeError, ValueError):
        rating = 5
    def work(conn, cur):
        cur.execute("SELECT count(*) FROM marketplace_reviews WHERE source='simulation'")
        if int(cur.fetchone()[0]) >= SIMULATED_REVIEW_LIMIT:
            cur.execute("SELECT id FROM marketplace_reviews WHERE source='simulation' ORDER BY registered_at LIMIT 1")
            oldest = cur.fetchone()
            if oldest:
                _event(cur, "simulation_review_rotated", {"removed_review_id": int(oldest[0]), "reason": "retention_cap"}, product_id=product_id, old_status="active", new_status="removed")
                cur.execute("DELETE FROM marketplace_reviews WHERE id=%s", (oldest[0],))
        digest = _hash_text(text)
        cur.execute("INSERT INTO marketplace_reviews(product_id,user_id,order_item_id,source,content,normalized_hash,rating,source_label,verification_status,ml_status,ml_probability,model_version) VALUES (%s,%s,%s,'simulation',%s,%s,%s,%s,'verified_purchase',%s,%s,%s) RETURNING id", (product_id,user_id,item_id,text,digest,rating,str(label or "không có nhãn"),ml_status,prediction["probability_fake_raw"],MODEL_PATH.name))
        review_id = int(cur.fetchone()[0])
        batch_id, batch_key = _daily_prediction_batch(cur, "simulation")
        cur.execute("INSERT INTO marketplace_predictions(review_id,batch_id,predicted_label,fake_probability,model_version) VALUES (%s,%s,%s,%s,%s)", (review_id,batch_id,prediction["label"],prediction["probability_fake_raw"],MODEL_PATH.name))
        event_id = _event(cur, "review_registered", {"review_id": review_id, "hash": digest, "verification": "verified_purchase"}, review_id=review_id, product_id=product_id, actor_id=user_id, new_status="registered")
        _provenance(cur, event_id, "review_registered", digest, review_id)
        prediction_event = _event(cur, "review_ml_processed", {"batch_id": batch_key, "prediction": ml_status, "probability_fake": prediction["probability_fake"]}, review_id=review_id, product_id=product_id, actor_id=user_id, old_status="not_processed", new_status=ml_status)
        _provenance(cur, prediction_event, "review_ml_processed", digest, review_id)
        _notify(cur, "review_created", "Review mới được đăng ký", "Khách đã nhận hàng và gửi review từ tập huấn luyện.", "review", review_id)
    _with_cursor(work)


def _product_retention_loop():
    while not WORKER_STOP.wait(60):
        connection = None
        try:
            connection = db.connect()
            cursor = connection.cursor()
            cursor.execute("SELECT id,name FROM marketplace_products WHERE status='deleted' AND deleted_at < now() - interval '30 days' ORDER BY deleted_at LIMIT 200")
            rows = cursor.fetchall()
            for product_id, name in rows:
                _event(cursor, "product_permanently_deleted", {"name": name, "product_id": int(product_id), "retention_days": 30}, product_id=int(product_id), old_status="deleted", new_status="purged")
                cursor.execute("DELETE FROM marketplace_products WHERE id=%s", (product_id,))
            if rows:
                _notify(cursor, "products_purged", "Đã dọn sản phẩm hết hạn lưu trữ", f"Đã xóa vĩnh viễn {len(rows)} sản phẩm quá hạn 30 ngày.", "product", None)
            connection.commit()
            if rows:
                _say("RETENTION", f"Đã xóa vĩnh viễn {len(rows)} sản phẩm quá 30 ngày")
        except Exception as error:
            if connection:
                connection.rollback()
            _say("RETENTION ERROR", f"DB/product-retention: {error}")
        finally:
            if connection:
                connection.close()


def _read_session(handler):
    cookie = SimpleCookie()
    cookie.load(handler.headers.get("Cookie", ""))
    morsel = cookie.get(SESSION_COOKIE)
    token = morsel.value if morsel else ""
    with SESSION_LOCK:
        return SESSIONS.get(token)


def _set_session(handler, user):
    token = secrets.token_urlsafe(32)
    with SESSION_LOCK:
        SESSIONS[token] = user
    handler.send_header("Set-Cookie", f"{SESSION_COOKIE}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400")


def _clear_session(handler):
    cookie = SimpleCookie()
    cookie.load(handler.headers.get("Cookie", ""))
    morsel = cookie.get(SESSION_COOKIE)
    if morsel:
        with SESSION_LOCK:
            SESSIONS.pop(morsel.value, None)
    handler.send_header("Set-Cookie", f"{SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0")


def _json(handler, status, payload, cookie_callback=None):
    body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    if cookie_callback:
        cookie_callback()
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _body(handler):
    length = int(handler.headers.get("Content-Length", 0))
    raw = handler.rfile.read(length) if length else b"{}"
    try:
        value = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        raise ValueError("Nội dung gửi lên không phải JSON hợp lệ")
    if not isinstance(value, dict):
        raise ValueError("Dữ liệu gửi lên cần là JSON object")
    return value


def handle_request(handler, method):
    """Return True if this is a marketplace route and has been handled."""
    parsed = urlsplit(handler.path)
    path = parsed.path
    if path == "/marketplace":
        path = "/marketplace/"
    if path.startswith("/marketplace/") and not path.startswith("/marketplace/api/"):
        if method != "GET":
            _json(handler, 405, {"error": "Phương thức không được hỗ trợ"})
            return True
        rel = path.removeprefix("/marketplace/") or "index.html"
        base = MARKETPLACE_DIR.resolve()
        requested = (base / rel).resolve()
        if not requested.is_relative_to(base) or not requested.is_file():
            _json(handler, 404, {"error": "Không tìm thấy tài nguyên marketplace"})
            return True
        suffix = requested.suffix.lower()
        content_types = {
            ".html": "text/html; charset=utf-8",
            ".css": "text/css; charset=utf-8",
            ".js": "application/javascript; charset=utf-8",
            ".png": "image/png",
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".webp": "image/webp",
            ".svg": "image/svg+xml",
            ".ico": "image/x-icon",
        }
        content = requested.read_bytes()
        handler.send_response(200)
        handler.send_header("Content-Type", content_types.get(suffix, "application/octet-stream"))
        handler.send_header("Content-Length", str(len(content)))
        handler.end_headers()
        handler.wfile.write(content)
        return True
    if not path.startswith("/api/marketplace/"):
        return False

    cursor_connection = None
    try:
        cursor_connection = db.connect()
        user = _read_session(handler)
        if method == "GET":
            payload = _get_api(handler, cursor_connection, path, parse_qs(parsed.query), user)
            if payload is None:
                _json(handler, 404, {"error": "Không có API marketplace này"})
            else:
                _json(handler, 200, payload)
        elif method == "POST":
            data = _body(handler)
            payload, status, cookie_cb = _post_api(handler, cursor_connection, path, data, user)
            _json(handler, status, payload, cookie_cb)
        else:
            _json(handler, 405, {"error": "Phương thức không được hỗ trợ"})
    except PermissionError as error:
        if cursor_connection:
            cursor_connection.rollback()
        _json(handler, 403, {"error": str(error)})
    except ValueError as error:
        if cursor_connection:
            cursor_connection.rollback()
        _json(handler, 400, {"error": str(error)})
    except Exception as error:
        try:
            cursor_connection.rollback()
        except Exception:
            pass
        _say("API ERROR", f"{method} {path}: {type(error).__name__}: {error}")
        _json(handler, 500, {"error": f"Lỗi xử lý marketplace ({type(error).__name__})"})
    finally:
        if cursor_connection:
            cursor_connection.close()
    return True


def _get_api(handler, connection, path, query, user):
    cur = connection.cursor()
    try:
        if path == "/api/marketplace/session":
            cur.execute("SELECT count(*) FROM marketplace_favorites WHERE user_id=%s", (user["id"],)) if user else None
            favorite_count = int(cur.fetchone()[0]) if user else 0
            return {"user": user, "favorite_count": favorite_count}
        if path == "/api/marketplace/products":
            clauses = ["p.status='active'"]
            params = []
            search = (query.get("q", [""])[0] or "").strip()
            category = (query.get("category", [""])[0] or "").strip()
            min_price = query.get("min_price", [""])[0]
            max_price = query.get("max_price", [""])[0]
            min_rating = query.get("min_rating", [""])[0]
            if search:
                clauses.append("(p.name ILIKE %s OR p.category ILIKE %s OR p.description ILIKE %s)")
                params.extend([f"%{search}%"] * 3)
            if category:
                clauses.append("p.category=%s")
                params.append(category)
            if min_price:
                clauses.append("p.price >= %s")
                params.append(float(min_price))
            if max_price:
                clauses.append("p.price <= %s")
                params.append(float(max_price))
            if min_rating:
                clauses.append("coalesce(r.avg_rating,0) >= %s")
                params.append(float(min_rating))
            sort = query.get("sort", ["featured"])[0]
            order = {"price_asc": "p.price ASC,p.id DESC", "price_desc": "p.price DESC,p.id DESC", "rating": "coalesce(r.avg_rating,0) DESC,p.id DESC", "newest": "p.created_at DESC,p.id DESC"}.get(sort, "p.is_simulated ASC,p.id DESC")
            sql = f"""SELECT p.id,p.name,p.category,p.description,p.price,p.image_url,p.created_at,
                      coalesce(r.review_count,0),coalesce(r.avg_rating,0),
                      CASE WHEN %s::bigint IS NULL THEN FALSE ELSE EXISTS(SELECT 1 FROM marketplace_favorites f WHERE f.user_id=%s::bigint AND f.product_id=p.id) END
                    FROM marketplace_products p LEFT JOIN
                    (SELECT product_id,count(*) review_count,avg(rating) avg_rating FROM marketplace_reviews WHERE removed_at IS NULL GROUP BY product_id) r ON r.product_id=p.id
                    WHERE {' AND '.join(clauses)} ORDER BY {order} LIMIT 120"""
            user_id = int(user["id"]) if user else None
            cur.execute(sql, [user_id, user_id] + params)
            products = [dict(id=int(r[0]), name=r[1], category=r[2], description=r[3], price=float(r[4]), image=r[5], created_at=r[6], review_count=int(r[7]), rating=round(float(r[8]), 1), favorite=bool(r[9])) for r in cur.fetchall()]
            cur.execute("SELECT DISTINCT category FROM marketplace_products WHERE status='active' ORDER BY category")
            categories = [r[0] for r in cur.fetchall()]
            cur.execute("SELECT count(*) FROM marketplace_reviews WHERE removed_at IS NULL")
            review_total = int(cur.fetchone()[0])
            return {"products": products, "categories": categories, "review_total": review_total}
        if path == "/api/marketplace/product":
            product_id = int(query.get("id", ["0"])[0])
            cur.execute("SELECT id,name,category,description,price,image_url,status FROM marketplace_products WHERE id=%s", (product_id,))
            p = cur.fetchone()
            if not p:
                return {"product": None, "reviews": []}
            cur.execute("""SELECT r.id,r.content,r.rating,r.source,r.source_label,r.verification_status,r.ml_status,r.ml_probability,r.normalized_hash,r.registered_at,u.display_name
                         FROM marketplace_reviews r LEFT JOIN marketplace_users u ON u.id=r.user_id
                         WHERE r.product_id=%s AND r.removed_at IS NULL ORDER BY r.registered_at DESC LIMIT 30""", (product_id,))
            reviews = [dict(id=int(r[0]), content=r[1], rating=int(r[2]), source=r[3], source_label=r[4], verification_status=r[5], ml_status=r[6], fake_probability=float(r[7]) if r[7] is not None else None, hash=r[8], registered_at=r[9], author=r[10] or ("Nguồn dữ liệu CSV" if r[3]=="csv" else "Khách hàng")) for r in cur.fetchall()]
            return {"product": dict(id=int(p[0]),name=p[1],category=p[2],description=p[3],price=float(p[4]),image=p[5],status=p[6]), "reviews": reviews}
        if path == "/api/marketplace/orders":
            if not user:
                raise PermissionError("Đăng nhập để xem đơn hàng")
            cur.execute("""SELECT o.id,o.status,o.total_amount,o.placed_at,o.delivered_at,
                         i.id,i.product_id,i.product_name_snapshot,i.quantity,i.unit_price,
                         EXISTS(SELECT 1 FROM marketplace_reviews r WHERE r.order_item_id=i.id)
                         FROM marketplace_orders o JOIN marketplace_order_items i ON i.order_id=o.id
                         WHERE o.buyer_id=%s ORDER BY o.placed_at DESC LIMIT 100""", (user["id"],))
            return {"orders": [dict(id=int(r[0]),status=r[1],total=float(r[2]),placed_at=r[3],delivered_at=r[4],item_id=int(r[5]),product_id=r[6],product_name=r[7],quantity=int(r[8]),unit_price=float(r[9]),reviewed=bool(r[10])) for r in cur.fetchall()]}
        if path == "/api/marketplace/favorites":
            if not user:
                raise PermissionError("Đăng nhập để xem mục yêu thích")
            cur.execute("""SELECT p.id,p.name,p.category,p.price,p.image_url FROM marketplace_favorites f JOIN marketplace_products p ON p.id=f.product_id WHERE f.user_id=%s AND p.status='active' ORDER BY f.created_at DESC""", (user["id"],))
            return {"products": [dict(id=int(r[0]),name=r[1],category=r[2],price=float(r[3]),image=r[4]) for r in cur.fetchall()]}
        if path == "/api/marketplace/admin/dashboard":
            _require_admin(user)
            cur.execute("SELECT (SELECT count(*) FROM marketplace_users WHERE account_kind<>'dataset'),(SELECT count(*) FROM marketplace_products WHERE status='active'),(SELECT count(*) FROM marketplace_orders),(SELECT count(*) FROM marketplace_reviews WHERE removed_at IS NULL),(SELECT count(*) FROM marketplace_reviews WHERE ml_status='processed_suspected_fake'),(SELECT count(*) FROM marketplace_notifications WHERE NOT is_read)")
            r = cur.fetchone()
            cur.execute("SELECT enabled,max_simulated_users,max_simulated_products,max_simulated_orders,last_cycle_at,last_scan_at,cycle_count FROM marketplace_simulation_state WHERE singleton_id=1")
            s = cur.fetchone()
            cur.execute("SELECT id,event_type,title,message,entity_type,entity_id,is_read,created_at FROM marketplace_notifications ORDER BY created_at DESC LIMIT 80")
            notices = [dict(id=int(n[0]),type=n[1],title=n[2],message=n[3],entity_type=n[4],entity_id=n[5],read=bool(n[6]),created_at=n[7]) for n in cur.fetchall()]
            cur.execute("SELECT id,name,category,price,status,created_at,deleted_at,is_simulated FROM marketplace_products ORDER BY created_at DESC LIMIT 50")
            products = [dict(id=int(p[0]),name=p[1],category=p[2],price=float(p[3]),status=p[4],created_at=p[5],deleted_at=p[6],simulated=bool(p[7])) for p in cur.fetchall()]
            cur.execute("SELECT id,content,source,ml_status,source_label,registered_at FROM marketplace_reviews WHERE removed_at IS NULL ORDER BY registered_at DESC LIMIT 40")
            reviews = [dict(id=int(v[0]),content=v[1],source=v[2],ml_status=v[3],source_label=v[4],registered_at=v[5]) for v in cur.fetchall()]
            cur.execute("""SELECT o.id,u.display_name,o.status,o.total_amount,o.placed_at,o.delivered_at,
                          i.product_name_snapshot,i.quantity
                          FROM marketplace_orders o
                          JOIN marketplace_users u ON u.id=o.buyer_id
                          JOIN marketplace_order_items i ON i.order_id=o.id
                          ORDER BY o.placed_at DESC LIMIT 60""")
            orders = [dict(id=int(o[0]),buyer=o[1],status=o[2],total=float(o[3]),placed_at=o[4],delivered_at=o[5],product=o[6],quantity=int(o[7])) for o in cur.fetchall()]
            return {"stats": dict(users=int(r[0]),products=int(r[1]),orders=int(r[2]),reviews=int(r[3]),suspected=int(r[4]),unread=int(r[5])),"simulation": dict(enabled=bool(s[0]),limits={"users":s[1],"products":s[2],"orders":s[3]},last_cycle_at=s[4],last_scan_at=s[5],cycle_count=int(s[6])),"notifications":notices,"products":products,"reviews":reviews,"orders":orders}
        if path == "/api/marketplace/admin/audit":
            _require_admin(user)
            cur.execute("SELECT id,review_id,product_id,actor_id,event_type,old_status,new_status,details,occurred_at FROM marketplace_review_events ORDER BY occurred_at DESC LIMIT 200")
            return {"events":[dict(id=int(r[0]),review_id=r[1],product_id=r[2],actor_id=r[3],type=r[4],old=r[5],new=r[6],details=r[7],at=r[8]) for r in cur.fetchall()]}
        if path == "/api/marketplace/admin/complaints":
            _require_admin(user)
            cur.execute("""SELECT c.id,c.review_id,c.reason,c.status,c.created_at,u.display_name,coalesce(r.content,c.content_snapshot)
                         FROM marketplace_complaints c LEFT JOIN marketplace_users u ON u.id=c.submitted_by
                         LEFT JOIN marketplace_reviews r ON r.id=c.review_id ORDER BY c.created_at DESC LIMIT 100""")
            return {"complaints":[dict(id=int(r[0]),review_id=int(r[1]),reason=r[2],status=r[3],created_at=r[4],submitted_by=r[5] or "Khách hàng",content=r[6]) for r in cur.fetchall()]}
        if path == "/api/marketplace/admin/provenance/verify":
            _require_admin(user)
            cur.execute("SELECT id,content_hash,previous_record_hash,record_hash,event_type,payload_text FROM marketplace_provenance ORDER BY id")
            records=cur.fetchall(); previous=None; invalid=[]
            for record_id,digest,stored_previous,record_hash,event_type,payload in records:
                expected=hashlib.sha256(str(payload).encode("utf-8")).hexdigest()
                if expected!=record_hash or (event_type!="csv_import" and stored_previous!=previous) or (event_type=="csv_import" and stored_previous is not None):
                    invalid.append(int(record_id))
                previous=record_hash
            return {"valid":not invalid,"records_checked":len(records),"invalid_record_ids":invalid[:50],"latest_hash":previous}
        return None
    finally:
        cur.close()


def _require_admin(user):
    if not user or user.get("role") != "admin":
        raise PermissionError("Chức năng này chỉ dành cho Admin")


def _post_api(handler, connection, path, data, user):
    cur = connection.cursor()
    try:
        if path == "/api/marketplace/login":
            email = str(data.get("email", "")).strip().lower()
            password = str(data.get("password", ""))
            cur.execute("SELECT id,display_name,email,password_hash,role,account_kind FROM marketplace_users WHERE email=%s AND is_active=TRUE", (email,))
            row = cur.fetchone()
            if not row or not _verify_password(password, row[3]):
                return {"error":"Email hoặc mật khẩu chưa đúng"}, 401, None
            account = dict(id=int(row[0]),name=row[1],email=row[2],role=row[4],account_kind=row[5])
            connection.commit()
            return {"user":account}, 200, lambda: _set_session(handler, account)
        if path == "/api/marketplace/register":
            name = str(data.get("name", "")).strip()[:80]
            email = str(data.get("email", "")).strip().lower()[:180]
            password = str(data.get("password", ""))
            if not name or "@" not in email or len(password) < 8:
                raise ValueError("Nhập tên, email hợp lệ và mật khẩu từ 8 ký tự")
            cur.execute("INSERT INTO marketplace_users(display_name,email,password_hash,role,account_kind) VALUES (%s,%s,%s,'customer','human') RETURNING id", (name,email,_password_hash(password)))
            user_id = int(cur.fetchone()[0])
            _notify(cur,"user_registered","Khách hàng mới đăng ký",f"{name} vừa tạo tài khoản.","user",user_id)
            connection.commit()
            account=dict(id=user_id,name=name,email=email,role="customer",account_kind="human")
            return {"user":account},201,lambda:_set_session(handler,account)
        if path == "/api/marketplace/logout":
            connection.commit()
            return {"ok":True},200,lambda:_clear_session(handler)
        if path == "/api/marketplace/favorites/toggle":
            if not user: raise PermissionError("Đăng nhập để lưu sản phẩm yêu thích")
            product_id=int(data.get("product_id",0))
            cur.execute("SELECT 1 FROM marketplace_favorites WHERE user_id=%s AND product_id=%s",(user["id"],product_id))
            if cur.fetchone():
                cur.execute("DELETE FROM marketplace_favorites WHERE user_id=%s AND product_id=%s",(user["id"],product_id)); saved=False
            else:
                cur.execute("INSERT INTO marketplace_favorites(user_id,product_id) SELECT %s,id FROM marketplace_products WHERE id=%s AND status='active'",(user["id"],product_id)); saved=True
            _notify(cur,"favorite_changed","Mục yêu thích được cập nhật",f"Tài khoản {user['name']} đã {'thêm vào' if saved else 'gỡ khỏi'} danh sách yêu thích.","product",product_id)
            connection.commit(); return {"saved":saved},200,None
        if path == "/api/marketplace/orders/place":
            if not user: raise PermissionError("Đăng nhập để đặt hàng")
            product_id=int(data.get("product_id",0)); quantity=max(1,min(5,int(data.get("quantity",1))))
            cur.execute("SELECT id,name,price FROM marketplace_products WHERE id=%s AND status='active'",(product_id,)); p=cur.fetchone()
            if not p: raise ValueError("Sản phẩm không còn khả dụng")
            total=float(p[2])*quantity
            cur.execute("INSERT INTO marketplace_orders(buyer_id,status,total_amount) VALUES (%s,'placed',%s) RETURNING id",(user["id"],total)); order_id=int(cur.fetchone()[0])
            cur.execute("INSERT INTO marketplace_order_items(order_id,product_id,product_name_snapshot,quantity,unit_price) VALUES (%s,%s,%s,%s,%s) RETURNING id",(order_id,product_id,p[1],quantity,p[2])); item_id=int(cur.fetchone()[0])
            _event(cur,"order_placed",{"order_id":order_id,"product_id":product_id,"quantity":quantity},product_id=product_id,actor_id=user["id"],new_status="placed")
            _notify(cur,"order_placed","Đơn hàng mới",f"{user['name']} vừa đặt {p[1]}.","order",order_id)
            connection.commit(); return {"order_id":order_id,"order_item_id":item_id,"status":"placed"},201,None
        if path == "/api/marketplace/orders/confirm-delivery":
            if not user: raise PermissionError("Đăng nhập để xác nhận đã nhận hàng")
            item_id=int(data.get("order_item_id",0))
            cur.execute("""UPDATE marketplace_orders o SET status='delivered',delivered_at=now()
                         FROM marketplace_order_items i WHERE i.order_id=o.id AND i.id=%s AND o.buyer_id=%s AND o.status IN ('placed','shipped') RETURNING o.id,i.product_id""",(item_id,user["id"]))
            row=cur.fetchone()
            if not row: raise ValueError("Không tìm thấy đơn hợp lệ để xác nhận nhận hàng")
            _event(cur,"order_delivered",{"order_id":int(row[0]),"order_item_id":item_id},product_id=row[1],actor_id=user["id"],old_status="placed",new_status="delivered")
            _notify(cur,"order_delivered","Khách xác nhận đã nhận hàng",f"Đơn #{row[0]} đã giao thành công.","order",int(row[0]))
            connection.commit(); return {"status":"delivered","order_id":int(row[0])},200,None
        if path == "/api/marketplace/reviews/create":
            if not user: raise PermissionError("Đăng nhập để gửi review")
            text=" ".join(str(data.get("content","")).split()); rating=max(1,min(5,int(data.get("rating",5))))
            if not text: raise ValueError("Nội dung review không được để trống")
            if len(text)>5000: raise ValueError("Review không được vượt quá 5.000 ký tự")
            item_id=int(data.get("order_item_id",0))
            cur.execute("""SELECT i.product_id,o.id FROM marketplace_order_items i JOIN marketplace_orders o ON o.id=i.order_id WHERE i.id=%s AND o.buyer_id=%s AND o.status='delivered'""",(item_id,user["id"]))
            order=cur.fetchone()
            if not order: raise ValueError("Chỉ được review sản phẩm đã mua và xác nhận nhận hàng thành công")
            cur.execute("SELECT 1 FROM marketplace_reviews WHERE order_item_id=%s AND removed_at IS NULL",(item_id,))
            if cur.fetchone(): raise ValueError("Đơn hàng này đã có review")
            # Reuse the project's existing model and translation behavior.
            from translate import translate_to_english
            from config import TRANSLATE_ENABLED
            english=text
            if TRANSLATE_ENABLED:
                english=translate_to_english(text)["translated_text"]
            if PREDICTOR is None or MODEL_BUNDLE is None:
                raise RuntimeError("Mô hình dự đoán chưa được nạp")
            prediction=PREDICTOR(MODEL_BUNDLE,english)
            digest=_hash_text(text)
            status="processed_suspected_fake" if prediction["label"]==1 else "processed_real"
            cur.execute("""INSERT INTO marketplace_reviews(product_id,user_id,order_item_id,source,content,normalized_hash,rating,verification_status,ml_status,ml_probability,model_version)
                         VALUES (%s,%s,%s,'user',%s,%s,%s,'verified_purchase',%s,%s,%s) RETURNING id""",(order[0],user["id"],item_id,text,digest,rating,status,prediction["probability_fake_raw"],MODEL_PATH.name))
            review_id=int(cur.fetchone()[0])
            batch_id,batch_key=_daily_prediction_batch(cur,"user")
            cur.execute("INSERT INTO marketplace_predictions(review_id,batch_id,predicted_label,fake_probability,model_version) VALUES (%s,%s,%s,%s,%s)",(review_id,batch_id,prediction["label"],prediction["probability_fake_raw"],MODEL_PATH.name))
            event_id=_event(cur,"review_registered",{"review_id":review_id,"hash":digest,"verification":"verified_purchase"},review_id=review_id,product_id=order[0],actor_id=user["id"],new_status="registered")
            _provenance(cur,event_id,"review_registered",digest,review_id)
            prediction_event=_event(cur,"review_ml_processed",{"batch_id":batch_key,"prediction":status,"probability_fake":prediction["probability_fake"]},review_id=review_id,product_id=order[0],actor_id=user["id"],old_status="not_processed",new_status=status)
            _provenance(cur,prediction_event,"review_ml_processed",digest,review_id)
            _notify(cur,"review_created","Review mới đã được xử lý",f"Review #{review_id} được ML đánh giá {'cần Admin xem xét' if prediction['label'] else 'có vẻ đáng tin'}.","review",review_id)
            connection.commit(); return {"review_id":review_id,"ml_status":status,"fake_probability":prediction["probability_fake"],"verification_status":"verified_purchase"},201,None
        if path == "/api/marketplace/reviews/complain":
            if not user: raise PermissionError("Đăng nhập để gửi khiếu nại")
            review_id=int(data.get("review_id",0)); reason=str(data.get("reason","")).strip()[:500]
            if not reason: raise ValueError("Hãy nhập lý do khiếu nại")
            cur.execute("SELECT product_id,content,normalized_hash FROM marketplace_reviews WHERE id=%s AND removed_at IS NULL",(review_id,)); row=cur.fetchone()
            if not row: raise ValueError("Không tìm thấy review")
            cur.execute("INSERT INTO marketplace_complaints(review_id,submitted_by,reason,content_snapshot,review_hash) VALUES (%s,%s,%s,%s,%s) RETURNING id",(review_id,user["id"],reason,row[1],row[2])); complaint_id=int(cur.fetchone()[0])
            event_id=_event(cur,"review_complaint_created",{"complaint_id":complaint_id,"review_id":review_id,"reason":reason,"hash":row[2]},review_id=review_id,product_id=row[0],actor_id=user["id"],new_status="complaint_open")
            _provenance(cur,event_id,"review_complaint_created",row[2],review_id)
            _notify(cur,"review_complaint","Review có khiếu nại mới",f"Review #{review_id} vừa được khách gửi khiếu nại.","review",review_id)
            connection.commit(); return {"complaint_id":complaint_id},201,None
        if path == "/api/marketplace/admin/reviews/flag":
            _require_admin(user)
            review_id=int(data.get("review_id",0)); reason=str(data.get("reason","Admin đánh dấu cần rà soát")).strip()[:500]
            cur.execute("UPDATE marketplace_reviews SET ml_status='processed_suspected_fake' WHERE id=%s AND removed_at IS NULL RETURNING product_id,normalized_hash,ml_status",(review_id,)); row=cur.fetchone()
            if not row: raise ValueError("Không tìm thấy review đang hoạt động")
            event_id=_event(cur,"review_marked_suspected_fake",{"review_id":review_id,"reason":reason,"hash":row[1]},review_id=review_id,product_id=row[0],actor_id=user["id"],old_status="review",new_status="processed_suspected_fake")
            _provenance(cur,event_id,"review_marked_suspected_fake",row[1],review_id)
            _notify(cur,"review_flagged","Review được Admin đánh dấu giả",f"Review #{review_id}: {reason}","review",review_id)
            connection.commit(); return {"flagged":True},200,None
        if path == "/api/marketplace/admin/simulation":
            _require_admin(user)
            enabled=bool(data.get("enabled",False))
            cur.execute("UPDATE marketplace_simulation_state SET enabled=%s,updated_at=now() WHERE singleton_id=1",(enabled,))
            _notify(cur,"simulation_toggled","Trạng thái mô phỏng được đổi",f"Mô phỏng đã {'bật' if enabled else 'tắt'}.","simulation",1)
            connection.commit(); return {"enabled":enabled},200,None
        if path == "/api/marketplace/admin/products/create":
            _require_admin(user)
            name=str(data.get("name","")).strip()[:160]; category=str(data.get("category","")).strip()[:100] or "Sản phẩm tổng hợp"
            if not name: raise ValueError("Tên sản phẩm là bắt buộc")
            price=max(0,float(data.get("price",0)))
            cur.execute("INSERT INTO marketplace_products(seller_id,category,name,description,price) VALUES (%s,%s,%s,%s,%s) RETURNING id",(user["id"],category,name,str(data.get("description","")).strip()[:600] or "Sản phẩm do Admin bổ sung.",price))
            product_id=int(cur.fetchone()[0]); _event(cur,"product_created",{"name":name,"category":category},product_id=product_id,actor_id=user["id"],new_status="active"); _notify(cur,"product_created","Sản phẩm mới được thêm",f"Admin vừa thêm {name}.","product",product_id)
            connection.commit(); return {"product_id":product_id},201,None
        if path == "/api/marketplace/admin/products/update":
            _require_admin(user); product_id=int(data.get("product_id",0)); name=str(data.get("name","")).strip()[:160]; price=max(0,float(data.get("price",0)))
            cur.execute("UPDATE marketplace_products SET name=%s,price=%s,updated_at=now() WHERE id=%s AND status='active' RETURNING name",(name,price,product_id)); row=cur.fetchone()
            if not row: raise ValueError("Không tìm thấy sản phẩm đang hoạt động")
            _event(cur,"product_updated",{"name":name,"price":price},product_id=product_id,actor_id=user["id"],old_status="active",new_status="updated")
            _notify(cur,"product_updated","Thông tin sản phẩm đã cập nhật",f"Admin cập nhật {name}.","product",product_id)
            connection.commit(); return {"updated":True},200,None
        if path == "/api/marketplace/admin/products/delete":
            _require_admin(user); product_id=int(data.get("product_id",0))
            cur.execute("UPDATE marketplace_products SET status='deleted',deleted_at=now(),updated_at=now() WHERE id=%s AND status='active' RETURNING name",(product_id,)); row=cur.fetchone()
            if not row: raise ValueError("Không tìm thấy sản phẩm đang hoạt động")
            _event(cur,"product_soft_deleted",{"name":row[0],"purge_after_days":30},product_id=product_id,actor_id=user["id"],old_status="active",new_status="deleted")
            _notify(cur,"product_deleted","Sản phẩm đã được ẩn",f"{row[0]} sẽ được xóa vĩnh viễn sau 30 ngày.","product",product_id)
            connection.commit(); return {"deleted":True,"permanent_after_days":30},200,None
        if path == "/api/marketplace/admin/notifications/read":
            _require_admin(user); notice_id=data.get("id")
            if notice_id is None: cur.execute("UPDATE marketplace_notifications SET is_read=TRUE WHERE NOT is_read")
            else: cur.execute("UPDATE marketplace_notifications SET is_read=TRUE WHERE id=%s",(int(notice_id),))
            connection.commit(); return {"ok":True},200,None
        return {"error":"Không có API marketplace này"},404,None
    finally:
        cur.close()
