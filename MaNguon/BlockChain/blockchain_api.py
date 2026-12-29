"""PostgreSQL-backed API for the provenance and blockchain review UI."""

import csv
import hashlib
import hmac
import io
import json
import re
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation
from email.parser import BytesParser
from email.policy import default
from itertools import zip_longest
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlsplit

import db
from config import DATASET_INTEGRITY_DIR, MAX_DATASET_UPLOAD_BYTES, RAW_CSV_PATH
from marketplace_ml import leaf_hash as ml_leaf_hash

TAMPER_BACKUP = {}
GOVERNANCE_ROLES = ("admin", "owner", "auditor", "verifier")
GOVERNANCE_DEFAULT_SECRET_KEYS = {
    "admin": "SK-ADMIN-2026",
    "owner": "SK-OWNER-2026",
    "auditor": "SK-AUDITOR-2026",
    "verifier": "SK-VERIFIER-2026",
}
GOVERNANCE_DEMO_DURATION_SECONDS = 120
GOVERNANCE_POLICY_NOTE = "Thời hạn quy chuẩn: 30 phút (chế độ demo đẩy nhanh: 120 giây)"
DATASET_DIFF_PAGE_SIZE = 25
DATASET_DIFF_MAX_PAGE_SIZE = 50
DATASET_DIFF_VALUE_LIMIT = 400
_NUMERIC_TEXT_RE = re.compile(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$")


class DatasetUploadTooLarge(ValueError):
    """Dataset upload exceeded the configured request size."""


def _decode_csv_bytes(file_bytes):
    if file_bytes.startswith((b"\x00\x00\xfe\xff", b"\xff\xfe\x00\x00")):
        return file_bytes.decode("utf-32")
    if file_bytes.startswith((b"\xff\xfe", b"\xfe\xff")):
        return file_bytes.decode("utf-16")
    try:
        return file_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        try:
            return file_bytes.decode("cp1252")
        except UnicodeDecodeError as error:
            raise ValueError(
                "CSV không đọc được. Hãy lưu file bằng UTF-8 hoặc Windows-1252."
            ) from error


def _reply(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def _body(handler):
    length = min(int(handler.headers.get("Content-Length", "0") or 0), 1_000_000)
    raw = handler.rfile.read(length) if length else b"{}"
    value = json.loads(raw.decode("utf-8"))
    if not isinstance(value, dict):
        raise ValueError("Dữ liệu gửi lên cần là JSON object")
    return value


def _read_dataset_upload(handler):
    content_type = handler.headers.get("Content-Type", "")
    if handler.headers.get_content_type() != "multipart/form-data":
        raise ValueError("Chỉ chấp nhận tải lên file CSV.")

    length = int(handler.headers.get("Content-Length", "0") or 0)
    if length <= 0:
        raise ValueError("Chưa nhận được file CSV.")
    if length > MAX_DATASET_UPLOAD_BYTES + 1_000_000:
        raise DatasetUploadTooLarge(
            f"File CSV vượt giới hạn {MAX_DATASET_UPLOAD_BYTES // (1024 * 1024)} MB."
        )

    raw = handler.rfile.read(length)
    if len(raw) != length:
        raise ValueError("Dữ liệu tải lên không đầy đủ.")
    try:
        message = BytesParser(policy=default).parsebytes(
            f"MIME-Version: 1.0\r\nContent-Type: {content_type}\r\n\r\n".encode("ascii") + raw
        )
    except (UnicodeEncodeError, ValueError) as error:
        raise ValueError("Không đọc được nội dung form tải CSV.") from error
    if not message.is_multipart():
        raise ValueError("Form tải CSV không đúng định dạng.")

    fields = {}
    file_name = ""
    file_bytes = None
    for part in message.iter_parts():
        if part.get_content_disposition() != "form-data":
            continue
        name = part.get_param("name", header="content-disposition")
        raw_payload = part.get_payload(decode=True)
        payload = bytes(raw_payload) if isinstance(raw_payload, (bytes, bytearray)) else b""
        if name == "file":
            if file_bytes is not None:
                raise ValueError("Chỉ tải lên một file CSV mỗi lần.")
            file_name = str(part.get_filename() or "")
            file_bytes = payload
        elif name:
            try:
                fields[name] = payload.decode(part.get_content_charset() or "utf-8").strip()
            except (LookupError, UnicodeDecodeError) as error:
                raise ValueError(f"Trường “{name}” cần dùng mã hóa UTF-8 hợp lệ.") from error

    if file_bytes is None or not file_name:
        raise ValueError("Hãy chọn một file CSV.")
    if len(file_bytes) > MAX_DATASET_UPLOAD_BYTES:
        raise DatasetUploadTooLarge(
            f"File CSV vượt giới hạn {MAX_DATASET_UPLOAD_BYTES // (1024 * 1024)} MB."
        )
    file_name = Path(file_name.replace("\\", "/")).name
    file_name = "".join(char for char in file_name if ord(char) >= 32 and ord(char) != 127)[:240]
    if Path(file_name).suffix.lower() != ".csv":
        raise ValueError("Chỉ chấp nhận file có đuôi .csv.")

    try:
        reader = csv.reader(io.StringIO(_decode_csv_bytes(file_bytes), newline=""), strict=True)
        header = next(reader, None)
        if not header or not any(column.strip() for column in header):
            raise ValueError("CSV cần có hàng tiêu đề.")
        row_count = sum(1 for _ in reader)
    except (UnicodeDecodeError, csv.Error) as error:
        raise ValueError(f"CSV không đọc được: {error}") from error

    return {
        "file_name": file_name,
        "file_bytes": file_bytes,
        "row_count": row_count,
        "version": fields.get("version", ""),
        "note": fields.get("note", "") or None,
    }


def _ensure_dataset_integrity(cursor):
    cursor.execute("""
        ALTER TABLE blockchain_datasets
        ADD COLUMN IF NOT EXISTS parent_dataset_id BIGINT REFERENCES blockchain_datasets(id) ON DELETE SET NULL
    """)
    cursor.execute("""
        ALTER TABLE blockchain_datasets
        ADD COLUMN IF NOT EXISTS parent_root TEXT
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS blockchain_dataset_integrity (
            dataset_id BIGINT PRIMARY KEY REFERENCES blockchain_datasets(id) ON DELETE CASCADE,
            original_filename TEXT NOT NULL,
            original_relpath TEXT NOT NULL,
            copy_relpath TEXT NOT NULL,
            expected_sha256 CHAR(64) NOT NULL,
            integrity_status TEXT NOT NULL DEFAULT 'intact',
            last_scanned_at TIMESTAMPTZ,
            last_changed_at TIMESTAMPTZ
        )
    """)


def _dataset_file_path(relative_path):
    base = DATASET_INTEGRITY_DIR.resolve()
    path = (base / relative_path).resolve()
    if not path.is_relative_to(base):
        raise ValueError("Đường dẫn file dataset không hợp lệ.")
    return path


def _write_dataset_file(relative_path, content):
    path = _dataset_file_path(relative_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f".{path.name}.{uuid.uuid4().hex}.tmp")
    try:
        temporary.write_bytes(content)
        for attempt in range(4):
            try:
                temporary.replace(path)
                break
            except OSError as error:
                if getattr(error, "winerror", None) not in (5, 32, 33) or attempt == 3:
                    raise
                time.sleep(0.05 * (2 ** attempt))
    except Exception:
        temporary.unlink(missing_ok=True)
        raise
    return path


def _sha256_file(path):
    digest = hashlib.sha256()
    with path.open("rb") as file:
        for chunk in iter(lambda: file.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _register_dataset_csv(cursor, data):
    """Đăng ký phiên bản dataset CSV mới và khóa mã SHA-256 làm mốc toàn vẹn.

    - Băm nội dung file tải lên, chặn trùng `version` trong `blockchain_datasets`.
    - Lưu đồng thời bản gốc (`originals/{id}.csv`) và bản làm việc (`copies/{id}.csv`).
    - Ghi trạng thái `intact` kèm `expected_sha256`; lỗi giữa chừng thì dọn cả hai file.
    """
    _ensure_dataset_integrity(cursor)
    file_bytes = data["file_bytes"]
    digest = hashlib.sha256(file_bytes).hexdigest()
    file_name = data["file_name"]
    version = str(data.get("version") or "").strip()[:120]
    if not version:
        version = (
            f"{Path(file_name).stem[:80]}-"
            f"{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')}"
        )
    note = str(data.get("note") or "").strip()[:1000] or None
    cursor.execute("SELECT 1 FROM blockchain_datasets WHERE version=%s", (version,))
    if cursor.fetchone():
        raise ValueError(f"Phiên bản “{version}” đã tồn tại.")

    cursor.execute(
        """INSERT INTO blockchain_datasets(version,root,row_count,note)
           VALUES (%s,%s,%s,%s) RETURNING id""",
        (version, digest, data["row_count"], note),
    )
    dataset_id = int(cursor.fetchone()[0])
    original_relpath = f"originals/{dataset_id}.csv"
    copy_relpath = f"copies/{dataset_id}.csv"
    try:
        _write_dataset_file(original_relpath, file_bytes)
        _write_dataset_file(copy_relpath, file_bytes)
        cursor.execute(
            """INSERT INTO blockchain_dataset_integrity
               (dataset_id,original_filename,original_relpath,copy_relpath,expected_sha256,integrity_status,last_scanned_at)
               VALUES (%s,%s,%s,%s,%s,'intact',now())""",
            (dataset_id, file_name, original_relpath, copy_relpath, digest),
        )
    except Exception:
        _dataset_file_path(original_relpath).unlink(missing_ok=True)
        _dataset_file_path(copy_relpath).unlink(missing_ok=True)
        raise
    return dict(
        id=dataset_id,
        version=version,
        root=digest,
        row_count=data["row_count"],
        original_filename=file_name,
        integrity_status="intact",
        registered=True,
    ), 201


def _replace_dataset_copy(cursor, dataset_id, data):
    """Thay file bản copy để đối chiếu hoặc mô phỏng thay đổi, không chạm bản gốc.

    - Ghi đè `copies/{id}.csv` của dataset đã đăng ký.
    - Đếm thêm chuỗi `???` so với bản gốc để cảnh báo nếu Excel làm hỏng mã UTF-8.
    """
    _ensure_dataset_integrity(cursor)
    cursor.execute(
        """SELECT copy_relpath, original_relpath FROM blockchain_dataset_integrity
           WHERE dataset_id=%s FOR UPDATE""",
        (dataset_id,),
    )
    row = cursor.fetchone()
    if not row:
        raise ValueError("Dataset này chưa có bản copy để thay thế.")
    copy_relpath, original_relpath = row
    _write_dataset_file(copy_relpath, data["file_bytes"])

    encoding_warning = ""
    try:
        uploaded_text = _decode_csv_bytes(data["file_bytes"])
        copy_q = len(re.findall(r"\?{3,}", uploaded_text))
        orig_q = 0
        orig_path = _dataset_file_path(original_relpath)
        if orig_path.is_file():
            orig_q = len(re.findall(r"\?{3,}", _decode_csv_bytes(orig_path.read_bytes())))
        if copy_q > orig_q:
            encoding_warning = (
                "Cảnh báo: File vừa nạp xuất hiện chuỗi '???' mới — có thể Excel đã lưu sai bảng mã. "
                "Khi lưu từ Excel, hãy chọn 'CSV UTF-8 (Comma delimited) (*.csv)' để giữ nguyên tiếng Việt và ngoại ngữ."
            )
    except Exception:
        encoding_warning = ""

    return dict(
        updated=True,
        dataset_id=dataset_id,
        file_name=data["file_name"],
        encoding_warning=encoding_warning,
    )


def _serve_dataset_download(handler, cursor, path):
    match = re.fullmatch(r"/dataset/(\d+)/(original|copy)", path)
    if not match:
        return False
    dataset_id, kind = int(match.group(1)), match.group(2)
    _ensure_dataset_integrity(cursor)
    cursor.execute(
        """SELECT original_filename,original_relpath,copy_relpath
           FROM blockchain_dataset_integrity WHERE dataset_id=%s FOR UPDATE""",
        (dataset_id,),
    )
    row = cursor.fetchone()
    if not row:
        _reply(handler, 404, {"error": "Không tìm thấy file dataset."})
        return True

    original_name, original_relpath, copy_relpath = row
    relative_path = original_relpath if kind == "original" else copy_relpath
    file_path = _dataset_file_path(relative_path)
    if not file_path.is_file():
        _reply(handler, 404, {"error": "File dataset không còn trên hệ thống."})
        return True
    download_name = (
        original_name if kind == "original"
        else f"{Path(original_name).stem}.copy.csv"
    )
    content = file_path.read_bytes()
    handler.send_response(200)
    handler.send_header("Content-Type", "text/csv; charset=utf-8")
    handler.send_header(
        "Content-Disposition",
        f"attachment; filename*=UTF-8''{quote(download_name)}",
    )
    handler.send_header("Content-Length", str(len(content)))
    handler.end_headers()
    handler.wfile.write(content)
    return True


def _scan_dataset_integrity(cursor, dataset_id=None):
    """Đối chiếu SHA-256 của file CSV gốc và bản copy với mã đã đăng ký trong DB.

    - Kiểm tồn tại và băm lại từng cặp file (`originals` / `copies`).
    - Phân loại 7 trạng thái: `intact`, thiếu file (`missing_*`) hoặc bị sửa (`*_modified`).
    - Đẩy thông báo khẩn khi trạng thái đổi sang bất thường rồi cập nhật mốc quét.
    """
    _ensure_dataset_integrity(cursor)
    where = "WHERE i.dataset_id=%s" if dataset_id is not None else ""
    params = (dataset_id,) if dataset_id is not None else ()
    cursor.execute(
        f"""SELECT i.dataset_id,d.version,i.original_filename,i.original_relpath,
                   i.copy_relpath,i.expected_sha256,i.integrity_status
            FROM blockchain_dataset_integrity i
            JOIN blockchain_datasets d ON d.id=i.dataset_id
            {where} ORDER BY i.dataset_id FOR UPDATE OF i""",
        params,
    )
    rows = cursor.fetchall()
    results = []
    notifications = 0
    for row in rows:
        current_id, version, file_name, original_relpath, copy_relpath, expected, old_status = row
        expected = str(expected or "").strip()
        original_path = _dataset_file_path(original_relpath)
        copy_path = _dataset_file_path(copy_relpath)
        original_exists = original_path.is_file()
        copy_exists = copy_path.is_file()
        original_hash = _sha256_file(original_path) if original_exists else None
        copy_hash = _sha256_file(copy_path) if copy_exists else None

        if not original_exists and not copy_exists:
            status = "missing_both"
        elif not original_exists:
            status = "missing_original"
        elif not copy_exists:
            status = "missing_copy"
        elif original_hash != expected and copy_hash != expected:
            status = "both_modified"
        elif original_hash != expected:
            status = "original_modified"
        elif copy_hash != expected:
            status = "copy_modified"
        else:
            status = "intact"

        if status != old_status and status != "intact":
            _add_notification(
                cursor,
                "urgent",
                "Phát hiện thay đổi dataset",
                f"Dataset “{version}” ({file_name}) không còn khớp SHA-256 đã đăng ký. "
                f"Trạng thái kiểm tra: {status}.",
                source="dataset-integrity",
                ref_kind="dataset",
                ref_id=str(current_id),
            )
            notifications += 1

        if status != old_status and status != "intact":
            cursor.execute(
                """UPDATE blockchain_dataset_integrity
                   SET integrity_status=%s,last_scanned_at=now(),last_changed_at=now()
                   WHERE dataset_id=%s""",
                (status, current_id),
            )
        else:
            cursor.execute(
                """UPDATE blockchain_dataset_integrity
                   SET integrity_status=%s,last_scanned_at=now()
                   WHERE dataset_id=%s""",
                (status, current_id),
            )
        results.append(
            dict(
                dataset_id=int(current_id),
                version=version,
                integrity_status=status,
                expected_sha256=str(expected).strip(),
                original_sha256=original_hash,
                copy_sha256=copy_hash,
            )
        )
    return dict(checked=len(results), changed=sum(item["integrity_status"] != "intact" for item in results),
                notifications=notifications, datasets=results)


def _read_dataset_csv(path):
    if path.stat().st_size > MAX_DATASET_UPLOAD_BYTES:
        raise ValueError("File dataset vượt giới hạn cho phép để tạo bản đối chiếu.")
    content = _decode_csv_bytes(path.read_bytes())
    stream = io.StringIO(content, newline="")
    reader = csv.reader(stream, strict=True)
    header = next(reader, None)
    if not header:
        raise ValueError("Không thể đối chiếu CSV không có hàng tiêu đề.")
    return header, reader


def _diff_value(value):
    if value is None:
        return dict(value=None, truncated=False)
    if len(value) <= DATASET_DIFF_VALUE_LIMIT:
        return dict(value=value, truncated=False)
    return dict(value=value[:DATASET_DIFF_VALUE_LIMIT], truncated=True)


def _parse_equivalent_decimal(value):
    if value is None:
        return None
    text = str(value).strip()
    if not text or not _NUMERIC_TEXT_RE.fullmatch(text):
        return None
    unsigned = text.lstrip("+-")
    int_part = unsigned.split(".", 1)[0]
    if len(int_part) > 1 and int_part.startswith("0"):
        return None
    try:
        return Decimal(text)
    except InvalidOperation:
        return None


def _is_equivalent_number(original_value, copy_value):
    if original_value is None or copy_value is None or original_value == copy_value:
        return False
    orig_dec = _parse_equivalent_decimal(original_value)
    copy_dec = _parse_equivalent_decimal(copy_value)
    return orig_dec is not None and copy_dec is not None and orig_dec == copy_dec


def _suggest_next_version(cursor, current_version):
    base = re.sub(r"-rev\d+$", "", str(current_version or "dataset").strip())[:108] or "dataset"
    rev = 2
    while True:
        candidate = f"{base}-rev{rev}"[:120]
        cursor.execute("SELECT 1 FROM blockchain_datasets WHERE version=%s", (candidate,))
        if not cursor.fetchone():
            return candidate
        rev += 1


def _resolve_dataset_notifications(cursor, dataset_id, notification_id, action, note):
    _ensure_notifications(cursor)
    if notification_id is not None and str(notification_id).strip().isdigit():
        cursor.execute(
            """UPDATE blockchain_notifications
               SET is_read=TRUE, resolved_at=now(), resolution_action=%s, resolution_note=%s
               WHERE id=%s""",
            (action, note, int(notification_id)),
        )
    cursor.execute(
        """UPDATE blockchain_notifications
           SET is_read=TRUE, resolved_at=now(), resolution_action=%s, resolution_note=%s
           WHERE source='dataset-integrity' AND ref_kind='dataset' AND ref_id=%s AND resolved_at IS NULL""",
        (action, note, str(dataset_id)),
    )


def _restore_dataset_copy(cursor, dataset_id, data):
    """Khôi phục bản copy bị sửa về đúng nguyên trạng bản gốc đã đăng ký.

    - Xác thực file gốc còn tồn tại và vẫn khớp `expected_sha256` trước khi chép đè.
    - Ghi lại bản copy, đặt trạng thái `intact` và tự đóng thông báo cảnh báo liên quan.
    """
    _ensure_dataset_integrity(cursor)
    cursor.execute(
        """SELECT d.version,i.original_relpath,i.copy_relpath,i.expected_sha256
           FROM blockchain_dataset_integrity i
           JOIN blockchain_datasets d ON d.id=i.dataset_id
           WHERE i.dataset_id=%s FOR UPDATE OF i""",
        (dataset_id,),
    )
    row = cursor.fetchone()
    if not row:
        return dict(error="Không tìm thấy dataset có bản gốc đã đăng ký."), 404

    version, original_relpath, copy_relpath, expected = row
    expected = str(expected or "").strip()
    original_path = _dataset_file_path(original_relpath)
    if not original_path.is_file():
        raise ValueError("Không tìm thấy file bản gốc trên hệ thống để khôi phục.")
    if _sha256_file(original_path) != expected:
        raise ValueError("File bản gốc không khớp SHA-256 đã đăng ký, không thể tự khôi phục bản copy.")

    _write_dataset_file(copy_relpath, original_path.read_bytes())
    cursor.execute(
        """UPDATE blockchain_dataset_integrity
           SET integrity_status='intact',last_scanned_at=now()
           WHERE dataset_id=%s""",
        (dataset_id,),
    )
    note = f"Đã khôi phục bản copy của phiên bản “{version}” về đúng bản gốc."
    _resolve_dataset_notifications(
        cursor,
        dataset_id,
        data.get("notification_id"),
        "restored_original",
        note,
    )
    return dict(
        ok=True,
        action="restore",
        dataset_id=dataset_id,
        version=version,
        integrity_status="intact",
        notification_resolved=True,
        message=note,
    )


def _promote_dataset_version(cursor, dataset_id, data):
    """Tạo phiên bản gốc CSV mới từ các thay đổi đã chọn mà vẫn giữ bản gốc cũ.

    - Ghép từng dòng giữa bản gốc và bản copy theo chế độ `all` hoặc `selected`.
    - Băm nội dung mới và chặn tạo nếu giống hệt bản gốc cũ hoặc trùng tên phiên bản.
    - Lưu bản ghi mới nối `parent_dataset_id` + `parent_root` cùng cặp file riêng.
    - Trả bản copy của phiên bản cũ về nguyên trạng gốc để ngưng lặp cảnh báo nền.
    """
    _ensure_dataset_integrity(cursor)
    cursor.execute(
        """SELECT d.version,d.note,i.original_filename,i.original_relpath,i.copy_relpath,i.expected_sha256
           FROM blockchain_dataset_integrity i
           JOIN blockchain_datasets d ON d.id=i.dataset_id
           WHERE i.dataset_id=%s FOR UPDATE OF i""",
        (dataset_id,),
    )
    row = cursor.fetchone()
    if not row:
        return dict(error="Không tìm thấy dataset có bản gốc đã đăng ký."), 404

    old_version, _old_note, file_name, original_relpath, copy_relpath, expected = row
    expected = str(expected or "").strip()
    original_path = _dataset_file_path(original_relpath)
    copy_path = _dataset_file_path(copy_relpath)
    if not original_path.is_file() or not copy_path.is_file():
        raise ValueError("Không đủ cả bản gốc và bản copy để tạo phiên bản gốc mới.")

    original_headers, original_reader = _read_dataset_csv(original_path)
    copy_headers, copy_reader = _read_dataset_csv(copy_path)
    original_rows = list(original_reader)
    copy_rows = list(copy_reader)

    mode = str(data.get("mode") or "selected").strip().lower()
    if mode not in ("all", "selected"):
        raise ValueError("Chế độ chọn thay đổi không hợp lệ.")
    include_format_only = bool(data.get("include_format_only", False))
    include_header = bool(data.get("include_header", True))

    selected_rows = set()
    for item in (data.get("selected_rows") or []):
        val = int(item)
        if val >= 1:
            selected_rows.add(val)

    exclude_rows = set()
    for item in (data.get("exclude_rows") or []):
        val = int(item)
        if val >= 1:
            exclude_rows.add(val)

    merged_rows = []
    promoted_rows_count = 0
    skipped_any_diff = False
    total_pairs = max(len(copy_rows), len(original_rows))
    for row_number in range(1, total_pairs + 1):
        copy_row = copy_rows[row_number - 1] if row_number - 1 < len(copy_rows) else None
        orig_row = original_rows[row_number - 1] if row_number - 1 < len(original_rows) else None

        copy_values = copy_row or []
        orig_values = orig_row or []
        has_diff = False
        has_semantic_diff = False
        if copy_row is None or orig_row is None:
            has_diff = True
            has_semantic_diff = True
        else:
            for col_idx in range(max(len(copy_values), len(orig_values))):
                c_val = copy_values[col_idx] if col_idx < len(copy_values) else None
                o_val = orig_values[col_idx] if col_idx < len(orig_values) else None
                if c_val != o_val:
                    has_diff = True
                    if not _is_equivalent_number(o_val, c_val):
                        has_semantic_diff = True

        if mode == "all":
            eligible = has_diff if include_format_only else has_semantic_diff
            choose_copy = eligible and (row_number not in exclude_rows)
        else:
            choose_copy = row_number in selected_rows

        if has_diff and not choose_copy:
            skipped_any_diff = True

        if choose_copy:
            promoted_rows_count += 1
            if copy_row is not None:
                merged_rows.append(copy_row)
        else:
            if orig_row is not None:
                merged_rows.append(orig_row)

    header_changed = copy_headers != original_headers
    use_copy_header = bool(header_changed and include_header)
    merged_headers = copy_headers if use_copy_header else original_headers

    if promoted_rows_count == 0 and not use_copy_header:
        raise ValueError("Hãy chọn ít nhất một dòng thay đổi để giữ làm bản gốc mới.")

    full_copy_promoted = (
        mode == "all"
        and not skipped_any_diff
        and (not header_changed or use_copy_header)
    )
    if full_copy_promoted:
        new_bytes = copy_path.read_bytes()
    else:
        buf = io.StringIO(newline="")
        writer = csv.writer(buf, lineterminator="\n")
        writer.writerow(merged_headers)
        writer.writerows(merged_rows)
        new_bytes = buf.getvalue().encode("utf-8")

    new_digest = hashlib.sha256(new_bytes).hexdigest()
    if new_digest == expected:
        raise ValueError("Nội dung sau khi chọn giống hệt bản gốc hiện tại, không tạo bản gốc mới.")

    requested_version = str(data.get("version") or "").strip()[:120]
    if requested_version:
        cursor.execute("SELECT 1 FROM blockchain_datasets WHERE version=%s", (requested_version,))
        if cursor.fetchone():
            raise ValueError(f"Phiên bản “{requested_version}” đã tồn tại.")
        new_version = requested_version
    else:
        new_version = _suggest_next_version(cursor, old_version)

    user_note = str(data.get("note") or "").strip()[:800]
    lineage_note = f"Kế thừa từ {old_version} (chấp nhận {promoted_rows_count} dòng thay đổi)."
    final_note = f"{user_note} · {lineage_note}" if user_note else lineage_note

    cursor.execute(
        """INSERT INTO blockchain_datasets(version,root,row_count,note,parent_dataset_id,parent_root)
           VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
        (new_version, new_digest, len(merged_rows), final_note[:1000], dataset_id, expected),
    )
    new_id = int(cursor.fetchone()[0])
    new_original_relpath = f"originals/{new_id}.csv"
    new_copy_relpath = f"copies/{new_id}.csv"
    try:
        _write_dataset_file(new_original_relpath, new_bytes)
        _write_dataset_file(new_copy_relpath, new_bytes)
        cursor.execute(
            """INSERT INTO blockchain_dataset_integrity
               (dataset_id,original_filename,original_relpath,copy_relpath,expected_sha256,integrity_status,last_scanned_at)
               VALUES (%s,%s,%s,%s,%s,'intact',now())""",
            (new_id, file_name, new_original_relpath, new_copy_relpath, new_digest),
        )
    except Exception:
        _dataset_file_path(new_original_relpath).unlink(missing_ok=True)
        _dataset_file_path(new_copy_relpath).unlink(missing_ok=True)
        raise

    # Preserve old original immutable file & expected_sha256; reset its working copy back to original
    # so the old version stops re-triggering background alerts.
    if original_path.is_file() and _sha256_file(original_path) == expected:
        _write_dataset_file(copy_relpath, original_path.read_bytes())
        cursor.execute(
            """UPDATE blockchain_dataset_integrity
               SET integrity_status='intact',last_scanned_at=now()
               WHERE dataset_id=%s""",
            (dataset_id,),
        )

    resolve_note = (
        f"Đã giữ {promoted_rows_count} dòng thay đổi để tạo bản gốc mới “{new_version}” "
        f"(giữ nguyên bản gốc cũ “{old_version}”)."
    )
    _resolve_dataset_notifications(
        cursor,
        dataset_id,
        data.get("notification_id"),
        "promoted_new_version",
        resolve_note,
    )
    return dict(
        ok=True,
        action="promote",
        old_dataset_id=dataset_id,
        old_version=old_version,
        new_dataset_id=new_id,
        new_version=new_version,
        new_root=new_digest,
        row_count=len(merged_rows),
        promoted_rows=promoted_rows_count,
        notification_resolved=True,
        message=resolve_note,
    ), 201


def _dataset_diff(cursor, dataset_id, query):
    """So sánh chi tiết từng dòng, từng ô giữa bản gốc và bản copy của dataset CSV.

    - Băm lại hai file để xác định trạng thái lệch; thiếu file thì trả sớm thông tin nền.
    - So sánh tiêu đề cột và duyệt từng cặp dòng bằng `zip_longest` theo phân trang.
    - Tách riêng khác biệt định dạng số (`1` và `1.0`) khỏi thay đổi nội dung thực.
    """
    _ensure_dataset_integrity(cursor)
    cursor.execute(
        """SELECT d.version,i.original_filename,i.original_relpath,i.copy_relpath,
                  i.expected_sha256,i.integrity_status
           FROM blockchain_dataset_integrity i
           JOIN blockchain_datasets d ON d.id=i.dataset_id
           WHERE i.dataset_id=%s FOR UPDATE OF i""",
        (dataset_id,),
    )
    row = cursor.fetchone()
    if not row:
        return dict(error="Không tìm thấy dataset có bản gốc đã đăng ký."), 404

    version, file_name, original_relpath, copy_relpath, expected, _stored_status = row
    expected = str(expected or "").strip()
    original_path = _dataset_file_path(original_relpath)
    copy_path = _dataset_file_path(copy_relpath)
    original_exists = original_path.is_file()
    copy_exists = copy_path.is_file()
    original_hash = _sha256_file(original_path) if original_exists else None
    copy_hash = _sha256_file(copy_path) if copy_exists else None

    if not original_exists and not copy_exists:
        status = "missing_both"
    elif not original_exists:
        status = "missing_original"
    elif not copy_exists:
        status = "missing_copy"
    elif original_hash != expected and copy_hash != expected:
        status = "both_modified"
    elif original_hash != expected:
        status = "original_modified"
    elif copy_hash != expected:
        status = "copy_modified"
    else:
        status = "intact"

    include_format_only = str(query.get("include_format_only", ["0"])[0]).strip().lower() in (
        "1", "true", "yes"
    )

    result = dict(
        dataset_id=dataset_id,
        version=version,
        suggested_version=_suggest_next_version(cursor, version),
        file_name=file_name,
        integrity_status=status,
        expected_sha256=str(expected).strip(),
        original_sha256=original_hash,
        copy_sha256=copy_hash,
        original_exists=original_exists,
        copy_exists=copy_exists,
        original_rows=None,
        copy_rows=None,
        original_headers=[],
        copy_headers=[],
        header_changes=[],
        changed_rows=[],
        changed_rows_total=0,
        changed_cells_total=0,
        total_diff_rows=0,
        semantic_changed_rows_total=0,
        format_only_rows_total=0,
        format_only_cells_total=0,
        include_format_only=include_format_only,
        offset=0,
        limit=DATASET_DIFF_PAGE_SIZE,
        has_more=False,
    )
    if not original_exists or not copy_exists:
        return result

    try:
        original_headers, original_reader = _read_dataset_csv(original_path)
        copy_headers, copy_reader = _read_dataset_csv(copy_path)
        offset = max(0, int(query.get("offset", [0])[0]))
        limit = max(
            1,
            min(
                DATASET_DIFF_MAX_PAGE_SIZE,
                int(query.get("limit", [DATASET_DIFF_PAGE_SIZE])[0]),
            ),
        )
    except (csv.Error, UnicodeDecodeError) as error:
        raise ValueError(f"Không thể đọc CSV để đối chiếu: {error}") from error

    header_changes = []
    for column_index in range(max(len(copy_headers), len(original_headers))):
        copy_name = copy_headers[column_index] if column_index < len(copy_headers) else None
        original_name = original_headers[column_index] if column_index < len(original_headers) else None
        if copy_name != original_name:
            header_changes.append(
                dict(
                    column=column_index + 1,
                    copy_value=_diff_value(copy_name),
                    original_value=_diff_value(original_name),
                )
            )

    changed_rows = []
    changed_rows_total = 0
    changed_cells_total = len(header_changes)
    total_diff_rows = 0
    semantic_changed_rows_total = 0
    format_only_rows_total = 0
    format_only_cells_total = 0
    copy_rows = 0
    original_rows = 0
    for row_number, (copy_row, original_row) in enumerate(
        zip_longest(copy_reader, original_reader), start=1
    ):
        if copy_row is not None:
            copy_rows += 1
        if original_row is not None:
            original_rows += 1
        copy_values = copy_row or []
        original_values = original_row or []
        all_fields = []
        for column_index in range(max(len(copy_values), len(original_values))):
            copy_value = copy_values[column_index] if column_index < len(copy_values) else None
            original_value = (
                original_values[column_index] if column_index < len(original_values) else None
            )
            if copy_value != original_value:
                copy_name = copy_headers[column_index] if column_index < len(copy_headers) else None
                original_name = (
                    original_headers[column_index]
                    if column_index < len(original_headers)
                    else None
                )
                is_format_only = (
                    copy_row is not None
                    and original_row is not None
                    and _is_equivalent_number(original_value, copy_value)
                )
                all_fields.append(
                    dict(
                        column=column_index + 1,
                        name=copy_name or original_name or f"Cột {column_index + 1}",
                        copy_value=_diff_value(copy_value),
                        original_value=_diff_value(original_value),
                        format_only=is_format_only,
                    )
                )
        if not all_fields:
            continue

        total_diff_rows += 1
        semantic_fields = [field for field in all_fields if not field["format_only"]]
        row_format_only = len(semantic_fields) == 0
        if row_format_only:
            format_only_rows_total += 1
            format_only_cells_total += len(all_fields)
        else:
            semantic_changed_rows_total += 1
            format_only_cells_total += len(all_fields) - len(semantic_fields)

        visible_fields = all_fields if include_format_only else semantic_fields
        if not visible_fields:
            continue

        changed_index = changed_rows_total
        changed_rows_total += 1
        changed_cells_total += len(visible_fields)
        if offset <= changed_index < offset + limit:
            changed_rows.append(
                dict(
                    row=row_number,
                    kind="added" if copy_row is not None and original_row is None
                    else "removed" if copy_row is None and original_row is not None
                    else "changed",
                    format_only=row_format_only,
                    fields=visible_fields,
                )
            )

    result.update(
        original_rows=original_rows,
        copy_rows=copy_rows,
        original_headers=original_headers,
        copy_headers=copy_headers,
        header_changes=header_changes,
        changed_rows=changed_rows,
        changed_rows_total=changed_rows_total,
        changed_cells_total=changed_cells_total,
        total_diff_rows=total_diff_rows,
        semantic_changed_rows_total=semantic_changed_rows_total,
        format_only_rows_total=format_only_rows_total,
        format_only_cells_total=format_only_cells_total,
        include_format_only=include_format_only,
        offset=offset,
        limit=limit,
        has_more=offset + len(changed_rows) < changed_rows_total,
    )
    return result


def scan_dataset_integrity():
    """Điểm vào tự quản lý kết nối DB để luồng quét nền hoặc API gọi kiểm toàn vẹn CSV."""
    connection = db.connect()
    try:
        result = _scan_dataset_integrity(connection.cursor())
        connection.commit()
        return result
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def seed_source_dataset_copy(connection):
    """Tạo cặp file gốc/copy cho CSV nguồn lúc khởi động nếu DB đã đăng ký mà chưa có file.

    - Tìm phiên bản `source-csv-{hash[:12]}` trong `blockchain_datasets`.
    - Bỏ qua nếu đã tồn tại trong `blockchain_dataset_integrity`; lỗi thì xóa file tạm.
    """
    if not RAW_CSV_PATH.is_file():
        return False
    content = RAW_CSV_PATH.read_bytes()
    digest = hashlib.sha256(content).hexdigest()
    version = f"source-csv-{digest[:12]}"
    cursor = connection.cursor()
    try:
        _ensure_dataset_integrity(cursor)
        cursor.execute("SELECT id FROM blockchain_datasets WHERE version=%s", (version,))
        dataset = cursor.fetchone()
        if not dataset:
            return False
        dataset_id = int(dataset[0])
        cursor.execute(
            "SELECT original_relpath, copy_relpath, expected_sha256 FROM blockchain_dataset_integrity WHERE dataset_id=%s",
            (dataset_id,),
        )
        existing_row = cursor.fetchone()
        if existing_row:
            orig_rel, copy_rel, exp_sha = existing_row
            orig_p = _dataset_file_path(orig_rel)
            copy_p = _dataset_file_path(copy_rel)
            if str(exp_sha or "").strip() == digest and (not orig_p.is_file() or not copy_p.is_file()):
                _write_dataset_file(orig_rel, content)
                _write_dataset_file(copy_rel, content)
                cursor.execute(
                    "UPDATE blockchain_dataset_integrity SET integrity_status='intact', last_scanned_at=now() WHERE dataset_id=%s",
                    (dataset_id,),
                )
                connection.commit()
                return True
            return False
        original_relpath = f"originals/{dataset_id}.csv"
        copy_relpath = f"copies/{dataset_id}.csv"
        try:
            _write_dataset_file(original_relpath, content)
            _write_dataset_file(copy_relpath, content)
            cursor.execute(
                """INSERT INTO blockchain_dataset_integrity
                   (dataset_id,original_filename,original_relpath,copy_relpath,expected_sha256,integrity_status,last_scanned_at)
                   VALUES (%s,%s,%s,%s,%s,'intact',now())""",
                (dataset_id, RAW_CSV_PATH.name, original_relpath, copy_relpath, digest),
            )
        except Exception:
            _dataset_file_path(original_relpath).unlink(missing_ok=True)
            _dataset_file_path(copy_relpath).unlink(missing_ok=True)
            raise
        connection.commit()
        return True
    except Exception:
        connection.rollback()
        raise
    finally:
        cursor.close()


def _merkle_root(leaves):
    """Tính Merkle root kiểu Bitcoin từ danh sách mã lá hex (nhân đôi nút lẻ)."""
    hashes = [bytes.fromhex(value) for value in leaves if value]
    if not hashes:
        return None
    while len(hashes) > 1:
        if len(hashes) % 2:
            hashes.append(hashes[-1])
        hashes = [hashlib.sha256(hashes[i] + hashes[i + 1]).digest()
                  for i in range(0, len(hashes), 2)]
    return hashes[0].hex()


def _merkle_proof(leaves, index):
    """Sinh bằng chứng Merkle để xác minh 1 lá thuộc đúng lô mà không cần tải cả lô.

    - Đi từ tầng lá tại `index` lên gốc, gom nút anh/em kề cạnh (`left`/`right`) mỗi tầng.
    - Lưu cả cặp trái/phải và `parent_hash` để giao diện trình bày rõ từng bước ghép băm.
    - Trả bộ `(root, proof, leaf_hash)`.
    """
    hashes = [bytes.fromhex(value) for value in leaves if value]
    if not hashes or index < 0 or index >= len(hashes):
        return None, [], None
    leaf_hash = hashes[index].hex()
    proof = []
    level = hashes[:]
    idx = index
    while len(level) > 1:
        if len(level) % 2:
            level.append(level[-1])
        sibling_idx = idx + 1 if idx % 2 == 0 else idx - 1
        position = "right" if idx % 2 == 0 else "left"
        left_bytes = level[sibling_idx] if position == "left" else level[idx]
        right_bytes = level[idx] if position == "left" else level[sibling_idx]
        next_level = []
        for i in range(0, len(level), 2):
            next_level.append(hashlib.sha256(level[i] + level[i + 1]).digest())
        parent_hex = next_level[idx // 2].hex()
        proof.append({
            "hash": level[sibling_idx].hex(),
            "position": position,
            "current_hash": level[idx].hex(),
            "left_hash": left_bytes.hex(),
            "right_hash": right_bytes.hex(),
            "parent_hash": parent_hex,
        })
        level = next_level
        idx //= 2
    return level[0].hex(), proof, leaf_hash


def _events(cursor, review_id=None, limit=500):
    """Lấy lịch sử Provenance mới nhất, kèm tên người thực hiện và mã lô dự đoán.

    - Lọc theo `review_id` nếu cần, nối thêm `marketplace_review_events` và `marketplace_users`.
    - Cờ `on_chain` luôn là `False` vì sổ lưu cục bộ trên PostgreSQL, chưa neo chuỗi ngoài.
    """
    params = []
    where = ""
    if review_id is not None:
        where = "WHERE p.review_id=%s"
        params.append(review_id)
    params.append(limit)
    cursor.execute(
        f"""SELECT p.id,p.review_id,p.content_hash,p.previous_record_hash,p.record_hash,
                   p.event_type,p.payload_text,p.recorded_at,e.actor_id,u.display_name,
                   (SELECT b.batch_key FROM marketplace_predictions mp
                    JOIN marketplace_prediction_batches b ON b.id=mp.batch_id
                    WHERE mp.review_id=p.review_id
                    ORDER BY mp.predicted_at DESC,mp.id DESC LIMIT 1) AS batch_id
            FROM marketplace_provenance p
            LEFT JOIN marketplace_review_events e ON e.id=p.event_id
            LEFT JOIN marketplace_users u ON u.id=e.actor_id
            {where} ORDER BY p.id DESC LIMIT %s""",
        params,
    )
    return [dict(id=int(r[0]), review_id=r[1], batch_id=r[10], hash=r[2].strip(),
                 prev_hash=r[3].strip() if r[3] else None,
                 event_hash=r[4].strip(), action=r[5], payload=r[6],
                 created_at=r[7], actor=r[9] or "Hệ thống", on_chain=False)
            for r in cursor.fetchall()]


_REGISTRY_CACHE = {"sig": None, "expires": 0.0, "result": None}
_REGISTRY_CACHE_TTL_SECONDS = 20.0
_V1_BATCH_ROOT_CACHE = {}


def invalidate_registry_cache():
    _REGISTRY_CACHE["sig"] = None
    _REGISTRY_CACHE["expires"] = 0.0
    _REGISTRY_CACHE["result"] = None


def _inspect_registry_break(cursor, force=False):
    """Kiểm tra chuỗi Provenance có bị sửa trộm hoặc đứt liên kết hay không.

    - Dùng chữ ký cuối bảng + cờ tamper; còn cache 20s thì trả ngay, tránh quét thừa.
    - Duyệt từng mắt xích: kiểm hash payload, gốc `csv_import` và mã nối trước đó.
    - Gặp lỗi đầu tiên thì tra mã lô, cắt đoạn nghi vấn quanh `[TAMPERED_DEMO]` rồi dừng.
    - Trả vị trí gãy đầu tiên (`break_info`) hoặc `valid=True` nếu toàn chuỗi khớp.
    """
    # Tạo chữ ký trạng thái nhanh và tái sử dụng cache TTL 20s khi dữ liệu không đổi.
    cursor.execute(
        """SELECT count(*),
                  coalesce(max(id), 0),
                  coalesce((SELECT md5(payload_text) || ':' || trim(record_hash)
                            FROM marketplace_provenance ORDER BY id DESC LIMIT 1), '')
           FROM marketplace_provenance"""
    )
    cnt, max_id, tail_fp = cursor.fetchone()
    sig = (int(cnt), int(max_id), str(tail_fp), bool(TAMPER_BACKUP.get("active")))
    now = time.monotonic()
    if (
        not force
        and _REGISTRY_CACHE["result"] is not None
        and _REGISTRY_CACHE["sig"] == sig
        and now < _REGISTRY_CACHE["expires"]
    ):
        return _REGISTRY_CACHE["result"]

    cursor.execute(
        """SELECT id, review_id, content_hash, previous_record_hash, record_hash, event_type, payload_text
           FROM marketplace_provenance ORDER BY id"""
    )
    rows = cursor.fetchall()
    total = len(rows)
    previous = None
    prev_id = None
    checked = 0
    # Duyệt tuần tự theo id; kiểm 3 điều kiện toàn vẹn và dừng ở mắt xích lỗi đầu tiên.
    for idx, (rec_id, rev_id, digest, stored_previous, record_hash, event_type, payload) in enumerate(rows):
        digest = (digest or "").strip()
        record_hash = (record_hash or "").strip()
        stored_prev_clean = stored_previous.strip() if stored_previous else None
        expected = hashlib.sha256(str(payload).encode("utf-8")).hexdigest()
        break_kind = None
        if expected != record_hash:
            break_kind = "payload_hash_mismatch"
        elif event_type == "csv_import" and stored_prev_clean is not None:
            break_kind = "unexpected_genesis_previous"
        elif event_type != "csv_import" and stored_prev_clean != previous:
            break_kind = "previous_hash_mismatch"

        if break_kind:
            batch_key = None
            if rev_id is not None:
                cursor.execute(
                    """SELECT b.batch_key
                       FROM marketplace_predictions p
                       JOIN marketplace_prediction_batches b ON b.id = p.batch_id
                       WHERE p.review_id = %s
                       ORDER BY p.id DESC
                       LIMIT 1""",
                    (int(rev_id),),
                )
                brow = cursor.fetchone()
                if brow:
                    batch_key = brow[0]
            next_id = int(rows[idx + 1][0]) if idx + 1 < total else None
            payload_str = str(payload or "")
            tamper_marker_idx = payload_str.find("[TAMPERED_DEMO]")
            if tamper_marker_idx >= 0:
                snippet_start = max(0, tamper_marker_idx - 48)
                payload_preview = ("..." if snippet_start > 0 else "") + payload_str[snippet_start:tamper_marker_idx + 24]
            else:
                payload_preview = payload_str[-96:] if len(payload_str) > 96 else payload_str
            res = {
                "valid": False,
                "checked": checked + 1,
                "total_records": total,
                "break_info": {
                    "record_id": int(rec_id),
                    "prev_record_id": int(prev_id) if prev_id is not None else None,
                    "next_record_id": next_id,
                    "broken_index": idx + 1,
                    "total_records": total,
                    "break_kind": break_kind,
                    "review_id": int(rev_id) if rev_id is not None else None,
                    "batch_key": batch_key,
                    "event_type": event_type,
                    "content_hash": digest,
                    "expected_hash": expected,
                    "stored_hash": record_hash,
                    "expected_previous": previous,
                    "stored_previous": stored_prev_clean,
                    "payload_preview": payload_preview,
                },
            }
            _REGISTRY_CACHE["sig"] = sig
            _REGISTRY_CACHE["expires"] = time.monotonic() + _REGISTRY_CACHE_TTL_SECONDS
            _REGISTRY_CACHE["result"] = res
            return res
        previous = record_hash
        prev_id = rec_id
        checked += 1
    ok_res = {"valid": True, "checked": checked, "total_records": total, "break_info": None}
    _REGISTRY_CACHE["sig"] = sig
    _REGISTRY_CACHE["expires"] = time.monotonic() + _REGISTRY_CACHE_TTL_SECONDS
    _REGISTRY_CACHE["result"] = ok_res
    return ok_res


def _verify_registry(cursor):
    """Trả gọn `(hợp_lệ, số_mắt_xích_đã_kiểm)` bằng cách gọi `_inspect_registry_break`."""
    result = _inspect_registry_break(cursor)
    return result["valid"], result["checked"]


def _marketplace_batch_leaves(cursor, batch_id, leaf_version):
    """Lấy danh sách lá của một lô: v1 chỉ băm nội dung, v2 khóa cả kết quả ML/nhóm."""
    if int(leaf_version) < 2:
        cursor.execute(
            """SELECT r.normalized_hash
               FROM marketplace_predictions p
               JOIN marketplace_reviews r ON r.id=p.review_id
               WHERE p.batch_id=%s ORDER BY p.id""",
            (batch_id,),
        )
        return [str(row[0]).strip() for row in cursor.fetchall() if row[0]]
    cursor.execute(
        """SELECT r.normalized_hash,r.ml_category,p.predicted_label,
                  p.fake_probability,p.model_version
           FROM marketplace_predictions p
           JOIN marketplace_reviews r ON r.id=p.review_id
           WHERE p.batch_id=%s ORDER BY p.id""",
        (batch_id,),
    )
    return [ml_leaf_hash(row[0], row[1], row[2], row[3], row[4])
            for row in cursor.fetchall()]


def _results(cursor, batch_key=None, limit=None):
    """Tổng hợp các lô dự đoán ML kèm Merkle root và mẫu review để hiển thị trên UI.

    - Gom các lô từ `marketplace_prediction_batches`, lấy tối đa 25 review/lô (1000 khi lọc).
    - Lô v2 ưu tiên `merkle_root` đã niêm phong; lô v1 tính lại và lưu cache trong RAM.
    - Trả `on_chain=False` phản ánh đúng dữ liệu lưu cục bộ trên PostgreSQL.
    """
    where = "WHERE b.batch_key=%s" if batch_key is not None else ""
    params = [batch_key] if batch_key is not None else []
    limit_sql = ""
    if limit is not None:
        limit_sql = " LIMIT %s"
        params.append(max(1, int(limit)))
    cursor.execute(
        f"""SELECT b.id,b.batch_key,b.source_file,b.model_version,b.source,
                   count(p.id),b.created_at,b.leaf_version,b.merkle_root
            FROM marketplace_prediction_batches b
            LEFT JOIN marketplace_predictions p ON p.batch_id=b.id
            {where}
            GROUP BY b.id ORDER BY b.created_at DESC{limit_sql}""",
        tuple(params),
    )
    batch_rows = cursor.fetchall()
    if not batch_rows:
        return []
    row_limit = 1000 if batch_key is not None else 25
    batch_ids = [int(r[0]) for r in batch_rows]
    placeholders = ",".join(["%s"] * len(batch_ids))
    cursor.execute(
        f"""SELECT batch_id, id, content, predicted_label, fake_probability,
                   normalized_hash, ml_category, moderation_status
            FROM (
                SELECT p.batch_id, r.id, r.content, p.predicted_label, p.fake_probability,
                       r.normalized_hash, r.ml_category, r.moderation_status,
                       ROW_NUMBER() OVER (PARTITION BY p.batch_id ORDER BY p.id) AS rn
                FROM marketplace_predictions p
                JOIN marketplace_reviews r ON r.id=p.review_id
                WHERE p.batch_id IN ({placeholders})
            ) sub
            WHERE rn <= %s
            ORDER BY batch_id, rn""",
        tuple(batch_ids) + (row_limit,),
    )
    reviews_by_batch = {}
    for b_id, r_id, content, pred_lbl, fake_prob, norm_h, ml_cat, mod_st in cursor.fetchall():
        reviews_by_batch.setdefault(int(b_id), []).append(
            dict(
                id=int(r_id),
                text=content,
                label=pred_lbl,
                score=float(fake_prob) if fake_prob is not None else None,
                hash=str(norm_h).strip(),
                ml_category=ml_cat,
                moderation_status=mod_st,
            )
        )

    batches = []
    for batch_id, key, source_file, version, source, count, created_at, leaf_version, merkle_root in batch_rows:
        b_id_int = int(batch_id)
        cnt_int = int(count)
        lv_int = int(leaf_version)
        if lv_int >= 2 and merkle_root:
            root = merkle_root
        else:
            cache_k = (b_id_int, cnt_int, lv_int)
            if lv_int < 2 and cache_k in _V1_BATCH_ROOT_CACHE:
                root = _V1_BATCH_ROOT_CACHE[cache_k]
            else:
                leaves = _marketplace_batch_leaves(cursor, b_id_int, leaf_version)
                root = merkle_root if lv_int >= 2 and merkle_root else _merkle_root(leaves)
                if lv_int < 2 and root:
                    _V1_BATCH_ROOT_CACHE[cache_k] = root
        batches.append(dict(id=key, batch_id=key, source_file=source_file, source=source,
                            model_version=version, review_count=cnt_int,
                            merkle_root=root, merkle_root_stored=merkle_root,
                            leaf_version=lv_int,
                            on_chain=False, created_at=created_at,
                            reviews=reviews_by_batch.get(b_id_int, [])))
    return batches


def seed_source_dataset(connection):
    """Đăng ký file CSV nguồn gốc vào `blockchain_datasets` đúng một lần theo SHA-256."""
    if not RAW_CSV_PATH.is_file():
        return
    digest = hashlib.sha256(RAW_CSV_PATH.read_bytes()).hexdigest()
    cursor = connection.cursor()
    try:
        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE source='csv' AND source_row < 1000000")
        row_count = int(cursor.fetchone()[0])
        version = f"source-csv-{digest[:12]}"
        cursor.execute(
            """INSERT INTO blockchain_datasets(version,root,row_count,note)
               VALUES (%s,%s,%s,%s) ON CONFLICT(version) DO NOTHING""",
            (version,digest,row_count,"CSV nguồn đã nhập vào marketplace_reviews; hash SHA-256 của file gốc."),
        )
        connection.commit()
    finally:
        cursor.close()


DEFAULT_HASH_COLLECTIONS = [
    {
        "name": "Bộ sưu tập Dataset",
        "purpose": "dataset",
        "description": "Lưu hash liên quan đến tập dữ liệu, phiên bản dataset, file CSV đã đăng ký.",
    },
    {
        "name": "Bộ sưu tập Kết quả ML / Batch",
        "purpose": "batch",
        "description": "Lưu hash cho lô phân loại, kết quả chạy mô hình, Merkle root của batch.",
    },
    {
        "name": "Bộ sưu tập Review & Provenance",
        "purpose": "review",
        "description": "Lưu hash bằng chứng review, bản ghi provenance, nội dung review đã chuẩn hóa.",
    },
    {
        "name": "Bộ sưu tập Kiểm toán & Xác minh",
        "purpose": "proof",
        "description": "Lưu hash proof, kết quả xác minh, snapshot kiểm toán và đối chiếu.",
    },
    {
        "name": "Bộ sưu tập Khác",
        "purpose": "other",
        "description": "Lưu hash chưa thuộc nhóm chính hoặc cần phân loại thủ công.",
    },
]


def _ensure_default_hash_collections(cursor):
    for item in DEFAULT_HASH_COLLECTIONS:
        cursor.execute("SELECT id FROM blockchain_collections WHERE name=%s LIMIT 1", (item["name"],))
        if cursor.fetchone():
            continue
        cursor.execute(
            """INSERT INTO blockchain_collections(name,purpose,description)
               VALUES (%s,%s,%s)""",
            (item["name"], item["purpose"], item["description"]),
        )


def _resolve_collection_by_kind(cursor, kind):
    kind = str(kind or "other").strip().lower() or "other"
    _ensure_default_hash_collections(cursor)
    cursor.execute(
        "SELECT id FROM blockchain_collections WHERE lower(coalesce(purpose,''))=%s ORDER BY id ASC LIMIT 1",
        (kind,),
    )
    row = cursor.fetchone()
    if row:
        return int(row[0]), kind
    fallback = "other" if kind != "other" else "proof"
    cursor.execute(
        "SELECT id FROM blockchain_collections WHERE lower(coalesce(purpose,''))=%s ORDER BY id ASC LIMIT 1",
        (fallback,),
    )
    row = cursor.fetchone()
    if row:
        return int(row[0]), kind
    cursor.execute("SELECT id FROM blockchain_collections ORDER BY id ASC LIMIT 1")
    row = cursor.fetchone()
    if not row:
        raise ValueError("Không tìm thấy bộ sưu tập hash")
    return int(row[0]), kind


_NOTIFICATIONS_READY = False


def _ensure_notifications(cursor):
    global _NOTIFICATIONS_READY
    if _NOTIFICATIONS_READY:
        return
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS blockchain_notifications (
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
        )
    """)
    cursor.execute("ALTER TABLE blockchain_notifications ADD COLUMN IF NOT EXISTS resolved_at TIMESTAMPTZ")
    cursor.execute("ALTER TABLE blockchain_notifications ADD COLUMN IF NOT EXISTS resolution_action TEXT")
    cursor.execute("ALTER TABLE blockchain_notifications ADD COLUMN IF NOT EXISTS resolution_note TEXT")
    _NOTIFICATIONS_READY = True


def _add_notification(cursor, level, title, message, source=None, ref_kind=None, ref_id=None):
    _ensure_notifications(cursor)
    cursor.execute(
        """INSERT INTO blockchain_notifications(level,title,message,source,ref_kind,ref_id)
           VALUES (%s,%s,%s,%s,%s,%s) RETURNING id""",
        (str(level or 'info')[:20], str(title or '')[:200], str(message or ''), source, ref_kind, ref_id),
    )
    row = cursor.fetchone()
    return int(row[0]) if row else None


def _dispatch(cursor, method, path, query, data):
    if method == "GET" and path == "/ping":
        cursor.execute("SELECT 1")
        return dict(ok=True, database=True)

    if method == "GET" and path == "/notifications":
        _ensure_notifications(cursor)
        limit = max(1, min(200, int(query.get("limit", [100])[0])))
        include_resolved = str(query.get("include_resolved", ["0"])[0]).strip().lower() in ("1", "true", "yes")
        where = "" if include_resolved else "WHERE resolved_at IS NULL"
        cursor.execute(
            f"""SELECT id,level,title,message,source,ref_kind,ref_id,is_read,created_at,
                       resolved_at,resolution_action,resolution_note
                FROM blockchain_notifications {where}
                ORDER BY created_at DESC, id DESC LIMIT %s""",
            (limit,),
        )
        rows = [dict(id=int(r[0]), level=r[1], title=r[2], message=r[3], source=r[4],
                     ref_kind=r[5], ref_id=r[6], is_read=bool(r[7]), created_at=r[8],
                     resolved_at=r[9], resolution_action=r[10], resolution_note=r[11])
                for r in cursor.fetchall()]
        cursor.execute("SELECT count(*) FROM blockchain_notifications WHERE is_read=FALSE AND resolved_at IS NULL")
        unread = int(cursor.fetchone()[0])
        return dict(items=rows, unread=unread)

    if method == "POST" and path == "/notifications/read":
        _ensure_notifications(cursor)
        nid = data.get("id")
        if nid:
            cursor.execute("UPDATE blockchain_notifications SET is_read=TRUE WHERE id=%s", (int(nid),))
        else:
            cursor.execute("UPDATE blockchain_notifications SET is_read=TRUE WHERE is_read=FALSE")
        return dict(ok=True)

    if method == "GET" and path == "/overview":
        cursor.execute("""SELECT (SELECT count(*) FROM marketplace_prediction_batches),
                                 (SELECT count(*) FROM marketplace_predictions)""")
        batches, predicted_reviews = cursor.fetchone()
        cursor.execute("SELECT count(*) FROM blockchain_collections")
        collections = cursor.fetchone()[0]
        cursor.execute("SELECT count(*) FROM marketplace_provenance")
        provenance = cursor.fetchone()[0]
        cursor.execute("""SELECT coalesce(p.category,'Khác'),count(*)
                          FROM marketplace_reviews r LEFT JOIN marketplace_products p ON p.id=r.product_id
                          WHERE r.ml_status='processed_suspected_fake' AND r.removed_at IS NULL
                          GROUP BY p.category ORDER BY count(*) DESC, coalesce(p.category,'Khác') ASC""")
        flags = [dict(category=r[0], n=int(r[1])) for r in cursor.fetchall()]
        cursor.execute("""SELECT r.id,r.content,r.rating,coalesce(p.category,'Khác') AS category,
                                 coalesce(p.name,'Sản phẩm không xác định') AS product_name,
                                 r.ml_probability,r.registered_at,r.source
                          FROM marketplace_reviews r
                          LEFT JOIN marketplace_products p ON p.id=r.product_id
                          WHERE r.ml_status='processed_suspected_fake' AND r.removed_at IS NULL
                          ORDER BY r.ml_probability DESC NULLS LAST,r.registered_at DESC LIMIT 10""")
        flagged_reviews = [dict(id=int(r[0]),content=r[1],rating=int(r[2]),category=r[3],
                                product_name=r[4],fake_probability=float(r[5]) if r[5] is not None else None,
                                registered_at=r[6],source=r[7]) for r in cursor.fetchall()]
        events = _events(cursor, limit=8)
        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE removed_at IS NULL")
        reviews = cursor.fetchone()[0]
        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE removed_at IS NULL AND source='user'")
        customer_reviews = cursor.fetchone()[0]
        cursor.execute("SELECT count(*) FROM marketplace_reviews r JOIN marketplace_products p ON p.id=r.product_id WHERE r.removed_at IS NULL AND p.status='active'")
        active_product_reviews = cursor.fetchone()[0]
        return dict(batches=int(batches), reviews=int(reviews), predicted_reviews=int(predicted_reviews),
                    collections=int(collections), provenance=int(provenance), customer_reviews=int(customer_reviews),
                    active_product_reviews=int(active_product_reviews), co=flags,
                    flagged_reviews=flagged_reviews,
                    chuoi=dict(connected=False, chain_id=None, blockNumber=None,
                               contractAddress=None, note="Đang xác minh bằng PostgreSQL; chưa cấu hình Ethereum node."),
                    flagged_total=int(sum(item[1] for item in [(f['category'], f['n']) for f in flags])),
                    gan_day=_results(cursor, limit=5), recent=events)

    if method == "GET" and path == "/overview/details":
        detail_type = (query.get("type") or [""])[0]
        offset = max(0, int((query.get("offset") or [0])[0]))
        limit = min(100, max(1, int((query.get("limit") or [10])[0])))
        category = (query.get("category") or [None])[0]
        batch_key = (query.get("batch_id") or [None])[0]
        if detail_type == "batches":
            cursor.execute("SELECT count(*) FROM marketplace_prediction_batches")
            total = int(cursor.fetchone()[0])
            cursor.execute("SELECT batch_key,source_file,model_version,source,review_count,created_at,leaf_version FROM marketplace_prediction_batches ORDER BY created_at DESC LIMIT %s OFFSET %s", (limit,offset))
            rows = [dict(id=r[0],product_name=r[1] or r[3],category="Batch",rating=0,author=r[2],content=f"{r[4]} review đã phân loại · Merkle leaf v{r[6]}",ml_status=r[3],registered_at=r[5]) for r in cursor.fetchall()]
            return dict(rows=rows,total=total,offset=offset,limit=limit)
        if detail_type == "collections":
            cursor.execute("SELECT count(*) FROM blockchain_collections")
            total = int(cursor.fetchone()[0])
            cursor.execute("SELECT c.id,c.name,c.purpose,c.created_at,count(e.id) FROM blockchain_collections c LEFT JOIN blockchain_collection_entries e ON e.collection_id=c.id GROUP BY c.id ORDER BY c.created_at DESC LIMIT %s OFFSET %s",(limit,offset))
            rows = [dict(id=r[0],product_name=r[1],category="Hash Collection",rating=0,author=r[2] or "Provenance",content=f"{r[4]} bản ghi · tạo {r[3]}",ml_status="Đang lưu trong PostgreSQL",registered_at=r[3]) for r in cursor.fetchall()]
            return dict(rows=rows,total=total,offset=offset,limit=limit)
        if detail_type == "provenance":
            cursor.execute("SELECT count(*) FROM marketplace_provenance")
            total = int(cursor.fetchone()[0])
            cursor.execute("SELECT id,review_id,event_type,content_hash,recorded_at FROM marketplace_provenance ORDER BY recorded_at DESC LIMIT %s OFFSET %s",(limit,offset))
            rows = [dict(id=r[0],product_name=f"Review #{r[1] or 'đã ẩn'}",category="Nguồn gốc",rating=0,author=r[2],content=f"SHA-256 {str(r[3]).strip()}",ml_status="Đã ghi nhận",registered_at=r[4]) for r in cursor.fetchall()]
            return dict(rows=rows,total=total,offset=offset,limit=limit)
        where = ["r.removed_at IS NULL"]
        params = []
        if detail_type == "flagged":
            where.append("r.ml_status='processed_suspected_fake'")
            if category:
                where.append("coalesce(p.category,'Khác')=%s"); params.append(category)
            if batch_key:
                where.append("EXISTS (SELECT 1 FROM marketplace_predictions mp JOIN marketplace_prediction_batches b ON b.id=mp.batch_id WHERE mp.review_id=r.id AND b.batch_key=%s)"); params.append(batch_key)
        elif detail_type == "predictions":
            where.append("EXISTS (SELECT 1 FROM marketplace_predictions mp WHERE mp.review_id=r.id)")
        elif detail_type == "customer_reviews":
            where.append("r.source='user'")
        elif detail_type == "active_product_reviews":
            where.append("p.status='active'")
        elif detail_type not in ("flagged", "predictions", "customer_reviews", "active_product_reviews"):
            return None
        clause = " AND ".join(where)
        cursor.execute(f"SELECT count(*) FROM marketplace_reviews r LEFT JOIN marketplace_products p ON p.id=r.product_id WHERE {clause}", params)
        total = int(cursor.fetchone()[0])
        cursor.execute(f"""SELECT r.id,r.content,r.rating,coalesce(p.category,'Khác'),coalesce(p.name,'Sản phẩm chưa gán'),
                                  r.ml_probability,r.ml_status,r.source,r.verification_status,r.registered_at,
                                  coalesce(u.display_name,'Tài khoản ẩn danh'),
                                  (SELECT b.batch_key FROM marketplace_predictions mp JOIN marketplace_prediction_batches b ON b.id=mp.batch_id WHERE mp.review_id=r.id ORDER BY mp.predicted_at DESC,mp.id DESC LIMIT 1)
                           FROM marketplace_reviews r LEFT JOIN marketplace_products p ON p.id=r.product_id
                           LEFT JOIN marketplace_users u ON u.id=r.user_id
                           WHERE {clause} ORDER BY r.registered_at DESC,r.id DESC LIMIT %s OFFSET %s""", params + [limit, offset])
        rows = [dict(id=int(r[0]), content=r[1], rating=int(r[2]), category=r[3], product_name=r[4],
                     fake_probability=float(r[5]) if r[5] is not None else None, ml_status=r[6], source=r[7],
                     verification_status=r[8], registered_at=r[9], author=r[10], batch_id=r[11])
                for r in cursor.fetchall()]
        return dict(rows=rows,total=total,offset=offset,limit=limit)

    if method == "GET" and path == "/chain":
        events = _events(cursor, limit=500)
        valid, checked = _verify_registry(cursor)
        if not valid:
            _ensure_notifications(cursor)
            cursor.execute("""SELECT id FROM blockchain_notifications
                              WHERE level='urgent' AND source='chain-verify' AND is_read=FALSE
                                AND created_at > now() - interval '1 hour' LIMIT 1""")
            if not cursor.fetchone():
                _add_notification(cursor, 'urgent', 'Cảnh báo toàn vẹn chuỗi hash',
                    f'Phát hiện sai lệch khi kiểm tra chuỗi hash/provenance. Đã kiểm tra {checked} bản ghi.',
                    source='chain-verify', ref_kind='chain', ref_id='registry')
        return dict(connected=False, registry_valid=valid, chain_id="PostgreSQL",
                    blockNumber=checked, contractAddress=None, verified_records=checked,
                    note="Chưa cấu hình Ethereum/Hardhat; dữ liệu hiện được kiểm chứng bằng hash-chain trong PostgreSQL.",
                    events=list(reversed(events)))

    if method == "GET" and path == "/collections":
        _ensure_default_hash_collections(cursor)
        cursor.execute("""SELECT c.id,c.name,c.purpose,c.description,c.created_at,
                          count(e.id),coalesce(max(e.created_at),c.created_at)
                          FROM blockchain_collections c LEFT JOIN blockchain_collection_entries e
                          ON e.collection_id=c.id GROUP BY c.id ORDER BY c.created_at DESC""")
        return [dict(id=int(r[0]),name=r[1],purpose=r[2],description=r[3],created_at=r[4],
                     entry_count=int(r[5]),updated_at=r[6]) for r in cursor.fetchall()]

    if method == "POST" and path == "/collections":
        name = str(data.get("name", "")).strip()[:160]
        if not name:
            raise ValueError("Tên collection là bắt buộc")
        cursor.execute("""INSERT INTO blockchain_collections(name,purpose,description)
                          VALUES (%s,%s,%s) RETURNING id""",
                       (name,data.get("purpose"),data.get("description")))
        return dict(id=int(cursor.fetchone()[0]),created=True),201

    parts = [unquote(part) for part in path.strip("/").split("/") if part]
    if len(parts) == 2 and parts[0] == "collections" and method == "PATCH":
        cid = int(parts[1]); name = str(data.get("name", "")).strip()[:160]
        if not name:
            raise ValueError("Tên collection là bắt buộc")
        cursor.execute("""UPDATE blockchain_collections SET name=%s,purpose=%s,description=%s,updated_at=now()
                          WHERE id=%s RETURNING id""",(name,data.get("purpose"),data.get("description"),cid))
        if not cursor.fetchone():
            return dict(error="Không tìm thấy collection"),404
        return dict(updated=True)
    if len(parts) == 2 and parts[0] == "collections" and method == "DELETE":
        cursor.execute("DELETE FROM blockchain_collections WHERE id=%s RETURNING id",(int(parts[1]),))
        if not cursor.fetchone():
            return dict(error="Không tìm thấy collection"),404
        return dict(deleted=True)
    if len(parts) == 2 and parts == ["collections", "bulk-delete"] and method == "POST":
        raw_ids = data.get("ids")
        if not isinstance(raw_ids, list) or not raw_ids:
            raise ValueError("Danh sách ids cần xóa là bắt buộc")
        ids = sorted({int(x) for x in raw_ids[:500] if str(x).strip().isdigit() and int(x) > 0})
        if not ids:
            raise ValueError("Không có mã collection hợp lệ để xóa")
        placeholders = ",".join(["%s"] * len(ids))
        cursor.execute(
            f"DELETE FROM blockchain_collections WHERE id IN ({placeholders}) RETURNING id",
            tuple(ids),
        )
        deleted_ids = [int(r[0]) for r in cursor.fetchall()]
        return dict(deleted=len(deleted_ids), ids=deleted_ids)
    if len(parts) == 3 and parts[0] == "collections" and parts[2] == "entries" and method == "GET":
        cursor.execute("""SELECT id,kind,ref_id,title,hash_value,note,created_at FROM blockchain_collection_entries
                          WHERE collection_id=%s ORDER BY created_at DESC""",(int(parts[1]),))
        return [dict(id=int(r[0]),kind=r[1],ref_id=r[2],title=r[3],hash_value=r[4],note=r[5],created_at=r[6])
                for r in cursor.fetchall()]
    if len(parts) == 3 and parts[0] == "collections" and parts[2] == "entries" and method == "POST":
        ref_id = str(data.get("ref_id", "")).strip()
        digest = str(data.get("hash_value", "")).strip()
        if not ref_id:
            raise ValueError("Mã tham chiếu là bắt buộc")
        kind = str(data.get("kind") or "review").strip() or "review"
        title = data.get("title")
        note = data.get("note")
        if not digest:
            seed = json.dumps(
                {
                    "kind": kind,
                    "ref_id": ref_id,
                    "title": str(title or "").strip(),
                    "note": str(note or "").strip(),
                    "created_at": datetime.now(timezone.utc).isoformat(),
                },
                ensure_ascii=False,
                sort_keys=True,
            )
            digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
        if str(parts[1]).lower() in ("auto", "by-kind"):
            collection_id, kind = _resolve_collection_by_kind(cursor, kind)
        else:
            collection_id = int(parts[1])
        cursor.execute(
            """INSERT INTO blockchain_collection_entries(collection_id,kind,ref_id,title,hash_value,note)
               SELECT id,%s,%s,%s,%s,%s FROM blockchain_collections WHERE id=%s
               ON CONFLICT (collection_id, kind, ref_id) DO NOTHING
               RETURNING id""",
            (kind, ref_id, title, digest, note, collection_id),
        )
        row = cursor.fetchone()
        if not row:
            cursor.execute("SELECT 1 FROM blockchain_collections WHERE id=%s", (collection_id,))
            if not cursor.fetchone():
                return dict(error="Không tìm thấy collection"), 404
            return dict(error="Thẻ hash này đã tồn tại trong collection."), 409
        return dict(id=int(row[0]),created=True,hash_value=digest,collection_id=collection_id,kind=kind),201
    if len(parts) == 4 and parts[0] == "collections" and parts[2] == "entries" and parts[3] == "bulk" and method == "POST":
        target_part = str(parts[1]).strip().lower()
        use_auto_routing = target_part in ("auto", "by-kind")
        fixed_collection_id = None
        if not use_auto_routing:
            if not target_part.isdigit():
                return dict(error="Mã collection không hợp lệ"), 400
            fixed_collection_id = int(target_part)
            cursor.execute("SELECT 1 FROM blockchain_collections WHERE id=%s", (fixed_collection_id,))
            if not cursor.fetchone():
                return dict(error="Không tìm thấy collection"), 404

        items = data.get("items")
        if not isinstance(items, list) or not items:
            raise ValueError("Danh sách items là bắt buộc")
        created, skipped, errors = 0, 0, []
        for raw in items[:500]:
            if not isinstance(raw, dict):
                skipped += 1
                continue
            ref_id = str(raw.get("ref_id", "")).strip()
            if not ref_id:
                skipped += 1
                continue
            kind = str(raw.get("kind") or "other").strip() or "other"
            title = raw.get("title")
            note = raw.get("note")
            digest = str(raw.get("hash_value", "")).strip()
            if not digest:
                seed = json.dumps(
                    {
                        "kind": kind,
                        "ref_id": ref_id,
                        "title": str(title or "").strip(),
                        "note": str(note or "").strip(),
                        "created_at": datetime.now(timezone.utc).isoformat(),
                    },
                    ensure_ascii=False,
                    sort_keys=True,
                )
                digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
            if use_auto_routing:
                collection_id, kind = _resolve_collection_by_kind(cursor, kind)
            else:
                collection_id = fixed_collection_id
            try:
                cursor.execute(
                    """INSERT INTO blockchain_collection_entries(collection_id,kind,ref_id,title,hash_value,note)
                       SELECT id,%s,%s,%s,%s,%s FROM blockchain_collections WHERE id=%s
                       ON CONFLICT (collection_id, kind, ref_id) DO NOTHING
                       RETURNING id""",
                    (kind, ref_id, title, digest, note, collection_id),
                )
                row = cursor.fetchone()
                if row:
                    created += 1
                else:
                    skipped += 1
            except Exception as exc:
                errors.append(str(exc))
        return dict(created=created, skipped=skipped, errors=errors[:20], total=len(items)), 201

    if len(parts) == 3 and parts[:2] == ["collections", "entries"] and method == "PATCH":
        entry_id = int(parts[2])
        ref_id = str(data.get("ref_id", "")).strip()
        digest = str(data.get("hash_value", "")).strip()
        if not ref_id:
            raise ValueError("Mã tham chiếu là bắt buộc")
        kind = str(data.get("kind") or "review").strip() or "review"
        title = data.get("title")
        note = data.get("note")
        if not digest:
            seed = json.dumps(
                {
                    "kind": kind,
                    "ref_id": ref_id,
                    "title": str(title or "").strip(),
                    "note": str(note or "").strip(),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                },
                ensure_ascii=False,
                sort_keys=True,
            )
            digest = hashlib.sha256(seed.encode("utf-8")).hexdigest()
        cursor.execute(
            """UPDATE blockchain_collection_entries
               SET kind=%s, ref_id=%s, title=%s, hash_value=%s, note=%s
               WHERE id=%s RETURNING id, collection_id""",
            (kind, ref_id, title, digest, note, entry_id),
        )
        row = cursor.fetchone()
        if not row:
            return dict(error="Không tìm thấy hash entry"), 404
        _add_notification(
            cursor, "urgent",
            "Thẻ hash đã bị chỉnh sửa",
            f"Thẻ hash #{entry_id} (kind={kind}, ref_id={ref_id}) đã được chỉnh sửa. Cần kiểm tra nguồn gốc và tính toàn vẹn.",
            source="hash-collection", ref_kind=kind, ref_id=ref_id,
        )
        return dict(updated=True, hash_value=digest)

    if len(parts) == 3 and parts[:2] == ["collections", "entries"] and method == "DELETE":
        cursor.execute("DELETE FROM blockchain_collection_entries WHERE id=%s RETURNING id",(int(parts[2]),))
        if not cursor.fetchone():
            return dict(error="Không tìm thấy hash entry"),404
        return dict(deleted=True)
    if len(parts) == 3 and parts == ["collections", "entries", "bulk-delete"] and method == "POST":
        raw_ids = data.get("ids")
        if not isinstance(raw_ids, list) or not raw_ids:
            raise ValueError("Danh sách ids thẻ hash cần xóa là bắt buộc")
        ids = sorted({int(x) for x in raw_ids[:500] if str(x).strip().isdigit() and int(x) > 0})
        if not ids:
            raise ValueError("Không có mã thẻ hash hợp lệ để xóa")
        placeholders = ",".join(["%s"] * len(ids))
        cursor.execute(
            f"DELETE FROM blockchain_collection_entries WHERE id IN ({placeholders}) RETURNING id",
            tuple(ids),
        )
        deleted_ids = [int(r[0]) for r in cursor.fetchall()]
        return dict(deleted=len(deleted_ids), ids=deleted_ids)

    if method == "GET" and path == "/dataset/list":
        _ensure_dataset_integrity(cursor)
        cursor.execute("""SELECT d.id,d.version,d.root,d.row_count,d.on_chain,d.note,d.registered_at,
                                 i.original_filename,i.integrity_status,i.last_scanned_at,
                                 d.parent_dataset_id,p.version
                          FROM blockchain_datasets d
                          LEFT JOIN blockchain_dataset_integrity i ON i.dataset_id=d.id
                          LEFT JOIN blockchain_datasets p ON p.id=d.parent_dataset_id
                          ORDER BY d.registered_at DESC""")
        return [dict(id=int(r[0]),version=r[1],root=r[2],row_count=int(r[3]),on_chain=bool(r[4]),
                     note=r[5],registered_at=r[6],original_filename=r[7],
                     integrity_status=r[8] or "unmanaged",last_scanned_at=r[9],
                     parent_dataset_id=int(r[10]) if r[10] is not None else None,
                     parent_version=r[11])
                for r in cursor.fetchall()]
    diff_match = re.fullmatch(r"/dataset/(\d+)/diff", path)
    if method == "GET" and diff_match:
        dataset_id = int(diff_match.group(1))
        if dataset_id < 1:
            raise ValueError("Mã dataset không hợp lệ.")
        return _dataset_diff(cursor, dataset_id, query)
    restore_match = re.fullmatch(r"/dataset/(\d+)/restore", path)
    if method == "POST" and restore_match:
        dataset_id = int(restore_match.group(1))
        if dataset_id < 1:
            raise ValueError("Mã dataset không hợp lệ.")
        return _restore_dataset_copy(cursor, dataset_id, data)
    promote_match = re.fullmatch(r"/dataset/(\d+)/promote", path)
    if method == "POST" and promote_match:
        dataset_id = int(promote_match.group(1))
        if dataset_id < 1:
            raise ValueError("Mã dataset không hợp lệ.")
        return _promote_dataset_version(cursor, dataset_id, data)
    if method == "POST" and path == "/dataset/register":
        return _register_dataset_csv(cursor, data)
    if method == "POST" and len(parts) == 3 and parts[:1] == ["dataset"] and parts[2] == "copy":
        dataset_id = int(parts[1])
        if dataset_id < 1:
            raise ValueError("Mã dataset không hợp lệ.")
        return _replace_dataset_copy(cursor, dataset_id, data)
    if method == "POST" and path == "/dataset/scan":
        dataset_id = data.get("dataset_id")
        if dataset_id is not None:
            dataset_id = int(dataset_id)
            if dataset_id < 1:
                raise ValueError("Mã dataset không hợp lệ.")
        return _scan_dataset_integrity(cursor, dataset_id)

    if method == "GET" and path == "/results/list":
        return _results(cursor)
    if method == "GET" and len(parts) == 2 and parts[0] == "results":
        versions = _results(cursor, parts[1])
        return versions[0] if versions else None

    if method == "GET" and path == "/provenance/list":
        return _events(cursor, limit=500)
    if method == "GET" and len(parts) == 2 and parts[0] == "provenance":
        return _events(cursor, review_id=int(parts[1]), limit=500)

    # Tra cứu chéo một mã SHA-256 qua 5 nguồn: bộ sưu tập, dataset, review, Merkle root và provenance.
    if method == "GET" and path == "/verify/hash":
        raw = str(query.get("value", [""])[0] or query.get("hash", [""])[0] or "").strip().lower()
        if not raw:
            return dict(error="Thiếu hash value"), 400
        matches = []

        cursor.execute("""SELECT e.id,e.collection_id,e.kind,e.ref_id,e.title,e.hash_value,e.created_at,c.name
                          FROM blockchain_collection_entries e
                          JOIN blockchain_collections c ON c.id=e.collection_id
                          WHERE lower(e.hash_value)=%s ORDER BY e.id DESC LIMIT 50""", (raw,))
        for r in cursor.fetchall():
            matches.append(dict(source="collection_entry", entry_id=int(r[0]), collection_id=int(r[1]),
                                collection_name=r[7], kind=r[2], ref_id=r[3], title=r[4],
                                hash_value=r[5], created_at=r[6]))

        cursor.execute("""SELECT id,version,root,row_count,note,registered_at
                          FROM blockchain_datasets WHERE lower(root)=%s ORDER BY id DESC LIMIT 20""", (raw,))
        for r in cursor.fetchall():
            matches.append(dict(source="dataset", dataset_id=int(r[0]), version=r[1], root=r[2],
                                row_count=r[3], note=r[4], created_at=r[5]))

        cursor.execute("""SELECT r.id,r.normalized_hash,r.content
                          FROM marketplace_reviews r
                          WHERE lower(r.normalized_hash)=%s AND r.removed_at IS NULL LIMIT 20""", (raw,))
        review_rows = cursor.fetchall()
        for r in review_rows:
            rid = int(r[0])
            cursor.execute("""SELECT b.batch_key,b.model_version,b.source_file
                              FROM marketplace_predictions p
                              JOIN marketplace_prediction_batches b ON b.id=p.batch_id
                              WHERE p.review_id=%s ORDER BY p.id DESC""", (rid,))
            batches = [dict(batch_id=br[0], model_version=br[1], source_file=br[2]) for br in cursor.fetchall()]
            matches.append(dict(source="review", review_id=rid, hash_value=str(r[1]).strip(),
                                content=(r[2] or "")[:200], batches=batches))

        # batch merkle roots (computed)
        cursor.execute("""SELECT b.id,b.batch_key,b.model_version,b.source_file,b.created_at,b.leaf_version,b.merkle_root
                          FROM marketplace_prediction_batches b ORDER BY b.created_at DESC""")
        for b in cursor.fetchall():
            batch_row_id, batch_key, batch_model, batch_file, batch_created, leaf_version, stored_root = b
            if int(leaf_version) >= 2:
                leaves = _marketplace_batch_leaves(cursor, int(batch_row_id), leaf_version)
                root = stored_root or _merkle_root(leaves)
            else:
                cursor.execute("""SELECT r.normalized_hash FROM marketplace_predictions p
                                  JOIN marketplace_reviews r ON r.id=p.review_id
                                  WHERE p.batch_id=%s AND r.removed_at IS NULL ORDER BY p.id""", (int(batch_row_id),))
                leaves = [str(x[0]).strip() for x in cursor.fetchall() if x[0]]
                root = _merkle_root(leaves)
            if root is not None and root.lower() == raw:
                matches.append(dict(source="batch_merkle_root", batch_id=batch_key, model_version=batch_model,
                                    source_file=batch_file, merkle_root=root, review_count=len(leaves),
                                    leaf_version=int(leaf_version), created_at=batch_created))

        cursor.execute("""SELECT id,review_id,content_hash,previous_record_hash,record_hash,event_type,payload_text,recorded_at
                          FROM marketplace_provenance
                          WHERE lower(content_hash)=%s OR lower(record_hash)=%s OR lower(COALESCE(previous_record_hash,''))=%s
                          ORDER BY id DESC LIMIT 20""", (raw, raw, raw))
        for r in cursor.fetchall():
            matches.append(dict(source="provenance", event_id=int(r[0]), review_id=r[1], hash=r[2],
                                prev_hash=r[3], event_hash=r[4], action=r[5], created_at=r[7]))

        return dict(hash=raw, count=len(matches), matches=matches)

    # Xác minh trọn vẹn 1 review trong 1 lô: tồn tại + thuộc lô + Merkle proof khớp + chuỗi Provenance khớp.
    if method == "GET" and len(parts) == 3 and parts[0] == "verify":
        batch_id = parts[1].strip()
        raw_review_id = str(parts[2] or "").strip()
        if not raw_review_id.isdigit() or int(raw_review_id) <= 0:
            return dict(error="Mã review không hợp lệ. Vui lòng nhập số nguyên dương (ví dụ: 1111)."), 400
        review_id = int(raw_review_id)
        cursor.execute(
            "SELECT id, normalized_hash FROM marketplace_reviews WHERE id=%s AND removed_at IS NULL",
            (review_id,),
        )
        review_row = cursor.fetchone()
        exists = review_row is not None
        registry_check = _inspect_registry_break(cursor)
        hash_chain_valid = registry_check["valid"]
        checked = registry_check["checked"]
        chain_break = registry_check["break_info"]
        events = _events(cursor, review_id=review_id, limit=500)

        cursor.execute(
            "SELECT leaf_version, merkle_root FROM marketplace_prediction_batches WHERE batch_key=%s",
            (batch_id,),
        )
        batch_meta = cursor.fetchone()
        batch_exists = batch_meta is not None
        leaf_version = int(batch_meta[0]) if batch_meta else 1
        stored_batch_root = batch_meta[1] if batch_meta else None

        cursor.execute(
            """SELECT r.id, r.normalized_hash, r.ml_category,
                      p.predicted_label, p.fake_probability, p.model_version
               FROM marketplace_predictions p
               JOIN marketplace_reviews r ON r.id = p.review_id
               JOIN marketplace_prediction_batches b ON b.id=p.batch_id
               WHERE b.batch_key = %s AND r.removed_at IS NULL
               ORDER BY p.id""",
            (batch_id,),
        )
        batch_rows = cursor.fetchall()
        review_ids = [int(row[0]) for row in batch_rows]
        if leaf_version >= 2:
            leaves = [ml_leaf_hash(row[1], row[2], row[3], row[4], row[5])
                      for row in batch_rows]
            stored_root = stored_batch_root
        else:
            leaves = [str(row[1]).strip() for row in batch_rows]
            stored_root = _merkle_root(leaves)

        proof = []
        leaf_hash = None
        leaf_index = None
        computed_root = None
        in_batch = exists and batch_exists and review_id in review_ids
        actual_batches = []
        if in_batch:
            leaf_index = review_ids.index(review_id)
            computed_root, proof, leaf_hash = _merkle_proof(leaves, leaf_index)
        elif exists:
            cursor.execute(
                """SELECT DISTINCT b.batch_key, b.model_version
                   FROM marketplace_predictions p
                   JOIN marketplace_prediction_batches b ON b.id = p.batch_id
                   WHERE p.review_id = %s
                   ORDER BY b.batch_key DESC
                   LIMIT 10""",
                (review_id,),
            )
            actual_batches = [dict(batch_id=r[0], model_version=r[1]) for r in cursor.fetchall()]

        if in_batch and leaf_version >= 2 and stored_root and computed_root == stored_root:
            _ensure_batch_sealed_snapshot(cursor, batch_id)

        can_restore_merkle = False
        if batch_exists and leaf_version >= 2 and stored_root:
            cursor.execute(
                "SELECT sealed_snapshot IS NOT NULL FROM marketplace_prediction_batches WHERE batch_key=%s",
                (batch_id,),
            )
            srow = cursor.fetchone()
            can_restore_merkle = bool(srow and srow[0])

        merkle_valid = bool(in_batch and stored_root and computed_root == stored_root)
        verified = bool(exists and batch_exists and in_batch and merkle_valid and hash_chain_valid)
        if not batch_exists and not exists:
            reason = f"Cả mã lô “{batch_id}” và mã review #{review_id} đều không tồn tại trong hệ thống."
        elif not batch_exists:
            reason = f"Không tìm thấy lô kết quả “{batch_id}” trong hệ thống."
        elif not exists:
            reason = f"Không tìm thấy mã review #{review_id} hoặc review đã bị xóa."
        elif not in_batch:
            if actual_batches:
                other_keys = ", ".join(b["batch_id"] for b in actual_batches)
                reason = f"Review #{review_id} không thuộc lô “{batch_id}” (review này đang nằm ở lô: {other_keys})."
            else:
                reason = f"Review #{review_id} tồn tại nhưng chưa được đưa vào lô kết quả nào."
        elif leaf_version >= 2 and not stored_root:
            reason = "Batch v2 chưa có Merkle root đã lưu; không thể xác minh."
        elif not merkle_valid:
            reason = "Merkle proof không khớp root đã lưu; dữ liệu có thể đã bị thay đổi."
        elif not hash_chain_valid:
            reason = "Hash-chain provenance không hợp lệ; đã phát hiện sai lệch dữ liệu."
        else:
            reason = "Merkle proof khớp root đã lưu và hash-chain provenance hợp lệ."

        return dict(
            valid=verified,
            verified=verified,
            review_exists=exists,
            batch_exists=batch_exists,
            in_batch=in_batch,
            actual_batches=actual_batches,
            review_id=review_id,
            batch_id=batch_id,
            leaf_version=leaf_version,
            records_checked=checked,
            total_provenance=registry_check["total_records"],
            hash_chain_valid=hash_chain_valid,
            chain_break=chain_break,
            merkle_valid=merkle_valid,
            can_restore_merkle=can_restore_merkle,
            on_chain=False,
            merkle_root=stored_root,
            computed_root=computed_root,
            stored_root=stored_root,
            leaf={"hash": leaf_hash, "index": leaf_index},
            proof=proof,
            events=list(reversed(events)),
            reason=reason,
            message=reason,
            verified_at=datetime.now(timezone.utc).isoformat(),
        )

    if method == "GET" and path == "/demo/tamper/status":
        active = TAMPER_BACKUP.get("active")
        registry_check = _inspect_registry_break(cursor)
        break_info = registry_check.get("break_info")
        tampered = bool(active or not registry_check["valid"])
        if tampered and break_info:
            loc_parts = [
                f"Provenance #{break_info['record_id']} (mắt xích {break_info['broken_index']}/{break_info['total_records']})"
            ]
            if break_info.get("review_id"):
                loc_parts.append(f"Review #{break_info['review_id']}")
            if break_info.get("batch_key"):
                loc_parts.append(f"Lô {break_info['batch_key']}")
            msg = "Phát hiện đứt gãy chuỗi băm tại " + " · ".join(loc_parts) + "."
        elif tampered and active:
            msg = f"Đang có sai lệch demo tại Provenance #{active['id']}."
        else:
            msg = f"Sổ hash toàn vẹn ({registry_check['total_records']} bản ghi provenance khớp chuỗi SHA-256)."
        merkle_state = get_cached_merkle_integrity()
        merkle_broken = merkle_state.get("broken_batches") or []
        first_merkle_break = merkle_broken[0] if merkle_broken else None
        tamper_kind = "provenance" if tampered else ("merkle" if first_merkle_break else None)
        if not tampered and first_merkle_break:
            tampered = True
            mb_parts = [f"Lô {first_merkle_break['batch_key']}"]
            if first_merkle_break.get("review_id"):
                mb_parts.append(f"Review #{first_merkle_break['review_id']}")
            if len(merkle_broken) > 1:
                mb_parts.append(f"+{len(merkle_broken) - 1} lô khác")
            msg = "Phát hiện sai lệch Merkle Tree tại " + " · ".join(mb_parts) + " (dữ liệu không khớp Merkle Root đã niêm phong)."
        return {
            "tampered": tampered,
            "tamper_kind": tamper_kind,
            "record_id": (break_info or active or {}).get("record_id") if break_info else (active.get("id") if active else None),
            "break_info": break_info,
            "merkle_break": first_merkle_break,
            "merkle_broken_count": len(merkle_broken),
            "total_records": registry_check["total_records"],
            "message": msg,
        }

    # Giả lập sửa trộm: cất bản gốc vào RAM (TAMPER_BACKUP) rồi chèn dấu `[TAMPERED_DEMO]` vào DB.
    if method == "POST" and path == "/demo/tamper":
        if TAMPER_BACKUP.get("active"):
            active = TAMPER_BACKUP["active"]
            registry_check = _inspect_registry_break(cursor)
            return {
                "tampered": True,
                "record_id": active["id"],
                "break_info": registry_check.get("break_info"),
                "message": f"Đã có sai lệch demo ở Provenance #{active['id']}. Hãy kiểm tra trên sơ đồ hoặc khôi phục trước khi tạo mới.",
            }
        cursor.execute(
            """SELECT mpv.id, mpv.payload_text, mpv.record_hash, mpv.review_id
               FROM marketplace_provenance mpv
               JOIN marketplace_predictions mp ON mp.review_id = mpv.review_id
               ORDER BY mpv.id DESC
               LIMIT 1"""
        )
        row = cursor.fetchone()
        if not row:
            cursor.execute(
                """SELECT id, payload_text, record_hash, review_id
                   FROM marketplace_provenance
                   ORDER BY id DESC
                   LIMIT 1"""
            )
            row = cursor.fetchone()
        if not row:
            raise ValueError("Chưa có bản ghi provenance để tạo demo sai lệch.")
        record_id, payload_text, record_hash, rev_id = int(row[0]), str(row[1]), str(row[2]).strip(), row[3]
        tampered_payload = payload_text + " [TAMPERED_DEMO]"
        cursor.execute(
            "UPDATE marketplace_provenance SET payload_text=%s WHERE id=%s",
            (tampered_payload, record_id),
        )
        TAMPER_BACKUP["active"] = {
            "id": record_id,
            "payload_text": payload_text,
            "record_hash": record_hash,
            "review_id": int(rev_id) if rev_id is not None else None,
        }
        invalidate_registry_cache()
        registry_check = _inspect_registry_break(cursor, force=True)
        break_info = registry_check.get("break_info")
        loc_parts = [f"Provenance #{record_id}"]
        if break_info:
            loc_parts = [
                f"Provenance #{break_info['record_id']} (mắt xích {break_info['broken_index']}/{break_info['total_records']})"
            ]
            if break_info.get("review_id"):
                loc_parts.append(f"Review #{break_info['review_id']}")
            if break_info.get("batch_key"):
                loc_parts.append(f"Lô {break_info['batch_key']}")
        alert_msg = "Phát hiện đứt gãy chuỗi băm tại " + " · ".join(loc_parts) + "."
        _add_notification(
            cursor,
            "urgent",
            f"Cảnh báo đứt gãy Provenance #{record_id}",
            alert_msg,
            source="provenance-tamper",
            ref_kind="provenance",
            ref_id=str(record_id),
        )
        return {
            "tampered": True,
            "record_id": record_id,
            "break_info": break_info,
            "notification_created": True,
            "message": "Đã tạo sai lệch demo tại " + " · ".join(loc_parts) + ". Chọn phương án xử lý hoặc định vị trên sơ đồ.",
        }

    if method == "POST" and path == "/demo/restore":
        return _repair_provenance_break(cursor, "restore")

    if method == "POST" and path == "/provenance/repair":
        mode = str(data.get("mode", "restore")).strip().lower()
        if mode not in ("restore", "reseal_chain"):
            return {"error": "Chế độ xử lý không hợp lệ (chỉ hỗ trợ restore hoặc reseal_chain)."}, 400
        return _repair_provenance_break(cursor, mode)

    if method == "POST" and path == "/merkle/repair":
        batch_key = str(data.get("batch_id") or data.get("batch_key") or "").strip()
        mode = str(data.get("mode", "restore")).strip().lower()
        if not batch_key:
            return {"error": "Thiếu mã lô (batch_id)."}, 400
        if mode not in ("restore", "reseal"):
            return {"error": "Chế độ xử lý Merkle không hợp lệ (chỉ hỗ trợ restore hoặc reseal)."}, 400
        return _repair_merkle_break(cursor, batch_key, mode)

    if method == "GET" and path == "/governance/active":
        return _get_active_governance_proposal(cursor)

    if method == "POST" and path == "/governance/proposals":
        return _create_governance_proposal(cursor, data)

    if method == "POST" and len(parts) == 4 and parts[0] == "governance" and parts[1] == "proposals" and parts[3] == "vote":
        if not parts[2].isdigit():
            return {"error": "Mã cuộc bỏ phiếu không hợp lệ."}, 400
        return _cast_governance_vote(cursor, int(parts[2]), data)

    if method == "POST" and len(parts) == 4 and parts[0] == "governance" and parts[1] == "proposals" and parts[3] == "reopen":
        if not parts[2].isdigit():
            return {"error": "Mã cuộc bỏ phiếu không hợp lệ."}, 400
        return _reopen_governance_proposal(cursor, int(parts[2]))

    if method == "POST" and len(parts) == 4 and parts[0] == "governance" and parts[1] == "proposals" and parts[3] == "close":
        if not parts[2].isdigit():
            return {"error": "Mã cuộc bỏ phiếu không hợp lệ."}, 400
        return _close_governance_proposal(cursor, int(parts[2]))

    if method == "POST" and path == "/security/rbac-alert":
        return _record_rbac_alert(cursor, data)
    return None


def _record_rbac_alert(cursor, data):
    """Ghi nhận bằng chứng cố tình lấn quyền giữa các vai trò vào bảng Thông báo."""
    actor_role = str(data.get("actor_role") or "guest").strip().lower()[:32]
    actor_email = str(data.get("actor_email") or "chưa đăng nhập").strip()[:120]
    action_label = str(data.get("action_label") or "Thao tác quản trị").strip()[:160]
    required_roles = data.get("required_roles") or ["admin", "owner"]
    if isinstance(required_roles, list):
        req_text = ", ".join(str(r).upper() for r in required_roles if str(r).strip()) or "ADMIN"
    else:
        req_text = str(required_roles).strip().upper() or "ADMIN"
    page_path = str(data.get("page_path") or "").strip()[:160]
    title = f"Chặn lấn quyền · {actor_role.upper()} → {req_text}"
    msg = (
        f"Tài khoản {actor_email} (vai trò {actor_role.upper()}) vừa cố thực hiện "
        f"“{action_label}” thuộc phạm vi của {req_text}"
        + (f" tại {page_path}." if page_path else ".")
    )
    _add_notification(
        cursor,
        "warning",
        title,
        msg,
        source="rbac-guard",
        ref_kind="rbac",
        ref_id=actor_role,
    )
    return {"recorded": True, "title": title, "message": msg}, 201


def _resolve_provenance_notifications(cursor, action, note):
    _ensure_notifications(cursor)
    cursor.execute(
        """UPDATE blockchain_notifications
           SET is_read=TRUE, resolved_at=now(), resolution_action=%s, resolution_note=%s
           WHERE source='provenance-tamper' AND resolved_at IS NULL""",
        (action, note),
    )


def _repair_provenance_break(cursor, mode):
    """Xử lý đứt gãy chuỗi Provenance theo 2 chế độ: khôi phục hoặc niêm phong lại.

    - `restore`: trả `payload_text` gốc từ `TAMPER_BACKUP` trong RAM hoặc gỡ `[TAMPERED_DEMO]`.
      Không có bản gốc trong phiên (lỗi ngoài demo) thì trả lỗi 409, tránh xóa nhầm dữ liệu.
    - `reseal_chain`: tính lại `record_hash` và `previous_record_hash` từ điểm gãy tới cuối
      (chỉ dùng khi Admin chấp nhận nội dung mới; không tự khôi phục nội dung cũ đã mất).
    - Kiểm tra lại chuỗi sau xử lý, đóng cảnh báo cũ nếu sạch và ghi thông báo kết quả mới.
    """
    active = TAMPER_BACKUP.get("active")
    registry_before = _inspect_registry_break(cursor, force=True)
    break_before = registry_before.get("break_info")

    if mode == "restore":
        restored_id = None
        if active:
            restored_id = int(active["id"])
            cursor.execute(
                "UPDATE marketplace_provenance SET payload_text=%s WHERE id=%s",
                (active["payload_text"], restored_id),
            )
            TAMPER_BACKUP.pop("active", None)
        elif break_before:
            _ensure_governance_and_seal_columns(cursor)
            cursor.execute(
                "SELECT payload_text, sealed_payload_text, record_hash FROM marketplace_provenance WHERE id=%s",
                (break_before["record_id"],),
            )
            prow = cursor.fetchone()
            if prow and " [TAMPERED_DEMO]" in str(prow[0]):
                restored_id = int(break_before["record_id"])
                cleaned = str(prow[0]).replace(" [TAMPERED_DEMO]", "")
                cursor.execute(
                    "UPDATE marketplace_provenance SET payload_text=%s WHERE id=%s",
                    (cleaned, restored_id),
                )
            elif prow and prow[1] and hashlib.sha256(str(prow[1]).encode("utf-8")).hexdigest() == str(prow[2] or "").strip():
                restored_id = int(break_before["record_id"])
                cursor.execute(
                    "UPDATE marketplace_provenance SET payload_text=%s WHERE id=%s",
                    (str(prow[1]), restored_id),
                )
            else:
                return {
                    "error": (
                        f"Không có bản sao lưu gốc cho Provenance #{break_before['record_id']} "
                        "để tự khôi phục. Hãy mở cuộc bỏ phiếu nội bộ để niêm phong lại chuỗi nếu đây là chỉnh sửa chủ ý."
                    )
                }, 409
        else:
            return {
                "tampered": False,
                "repair_mode": "restore",
                "break_info": None,
                "notification_created": False,
                "message": "Chuỗi Provenance đang toàn vẹn, không có sai lệch cần khôi phục.",
            }

        invalidate_registry_cache()
        registry_after = _inspect_registry_break(cursor, force=True)
        still_tampered = not registry_after["valid"]
        note = (
            f"Đã khôi phục bản ghi Provenance #{restored_id} về nguyên trạng ban đầu. "
            f"Chuỗi băm ({registry_after['total_records']} mắt xích) đã toàn vẹn trở lại."
            if not still_tampered
            else f"Đã khôi phục Provenance #{restored_id}, nhưng vẫn còn điểm lệch khác trong chuỗi."
        )
        if not still_tampered:
            _resolve_provenance_notifications(cursor, "restored_original", note)
        _add_notification(
            cursor,
            "info" if not still_tampered else "warning",
            f"Đã khôi phục Provenance #{restored_id}",
            note,
            source="provenance-repair",
            ref_kind="provenance",
            ref_id=str(restored_id),
        )
        return {
            "tampered": still_tampered,
            "repair_mode": "restore",
            "record_id": restored_id,
            "total_records": registry_after["total_records"],
            "break_info": registry_after.get("break_info"),
            "notification_created": True,
            "message": note,
        }

    # mode == "reseal_chain"
    if not break_before and not active:
        return {
            "tampered": False,
            "repair_mode": "reseal_chain",
            "resealed_count": 0,
            "break_info": None,
            "notification_created": False,
            "message": "Chuỗi Provenance đang toàn vẹn, không cần niêm phong lại.",
        }

    if break_before:
        start_id = int(break_before["record_id"])
    else:
        assert active is not None
        start_id = int(active["id"])
    cursor.execute(
        """SELECT record_hash
           FROM marketplace_provenance
           WHERE id < %s
           ORDER BY id DESC
           LIMIT 1""",
        (start_id,),
    )
    prev_row = cursor.fetchone()
    prev_hash = str(prev_row[0]).strip() if prev_row and prev_row[0] else None

    cursor.execute(
        """SELECT id, event_type, payload_text
           FROM marketplace_provenance
           WHERE id >= %s
           ORDER BY id ASC""",
        (start_id,),
    )
    tail_rows = cursor.fetchall()
    resealed_count = 0
    for rec_id, event_type, payload_text in tail_rows:
        new_hash = hashlib.sha256(str(payload_text).encode("utf-8")).hexdigest()
        linked_prev = None if event_type == "csv_import" else prev_hash
        cursor.execute(
            """UPDATE marketplace_provenance
               SET previous_record_hash=%s, record_hash=%s, sealed_payload_text=%s
               WHERE id=%s""",
            (linked_prev, new_hash, str(payload_text), int(rec_id)),
        )
        prev_hash = new_hash
        resealed_count += 1

    TAMPER_BACKUP.pop("active", None)
    _REGISTRY_CACHE["result"] = None
    _REGISTRY_CACHE["expires"] = 0.0
    registry_after = _inspect_registry_break(cursor, force=True)
    still_tampered = not registry_after["valid"]
    note = (
        f"Admin đã chấp nhận dữ liệu mới và niêm phong lại {resealed_count} mắt xích "
        f"từ Provenance #{start_id} đến cuối chuỗi."
    )
    if not still_tampered:
        _resolve_provenance_notifications(cursor, "resealed_chain", note)
    _add_notification(
        cursor,
        "info" if not still_tampered else "warning",
        f"Đã niêm phong lại chuỗi từ Provenance #{start_id}",
        note,
        source="provenance-repair",
        ref_kind="provenance",
        ref_id=str(start_id),
    )
    return {
        "tampered": still_tampered,
        "repair_mode": "reseal_chain",
        "record_id": start_id,
        "resealed_count": resealed_count,
        "total_records": registry_after["total_records"],
        "break_info": registry_after.get("break_info"),
        "notification_created": True,
        "message": note,
    }


_GOVERNANCE_SCHEMA_READY = False


def _ensure_governance_and_seal_columns(cursor):
    """Đảm bảo cột lưu mốc gốc và 2 bảng bỏ phiếu nội bộ tồn tại (chỉ chạy DDL nếu thật sự thiếu để tránh AccessExclusiveLock deadlock)."""
    global _GOVERNANCE_SCHEMA_READY
    if _GOVERNANCE_SCHEMA_READY:
        return
    cursor.execute(
        """SELECT
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='marketplace_prediction_batches' AND column_name='sealed_snapshot'),
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='marketplace_provenance' AND column_name='sealed_payload_text'),
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='marketplace_users' AND column_name='secret_key_hash'),
             to_regclass('public.blockchain_governance_proposals') IS NOT NULL,
             to_regclass('public.blockchain_governance_votes') IS NOT NULL,
             EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='blockchain_governance_votes' AND column_name='vote_signature')"""
    )
    flags = cursor.fetchone()
    if flags and all(bool(x) for x in flags):
        _GOVERNANCE_SCHEMA_READY = True
        return
    cursor.execute("ALTER TABLE marketplace_prediction_batches ADD COLUMN IF NOT EXISTS sealed_snapshot JSONB")
    cursor.execute("ALTER TABLE marketplace_provenance ADD COLUMN IF NOT EXISTS sealed_payload_text TEXT")
    cursor.execute("ALTER TABLE marketplace_users ADD COLUMN IF NOT EXISTS secret_key_hash TEXT")
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS blockchain_governance_proposals (
            id BIGSERIAL PRIMARY KEY,
            action_type TEXT NOT NULL CHECK (action_type IN ('merkle_reseal', 'provenance_reseal', 'dataset_promote')),
            target_ref TEXT NOT NULL,
            title TEXT NOT NULL,
            summary TEXT NOT NULL DEFAULT '',
            payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
            status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved_executed', 'rejected', 'expired', 'closed')),
            created_by_role TEXT NOT NULL DEFAULT 'admin',
            created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            expires_at TIMESTAMPTZ NOT NULL,
            resolved_at TIMESTAMPTZ,
            result_summary TEXT
        )"""
    )
    cursor.execute(
        """ALTER TABLE blockchain_governance_proposals
           DROP CONSTRAINT IF EXISTS blockchain_governance_proposals_status_check"""
    )
    cursor.execute(
        """ALTER TABLE blockchain_governance_proposals
           ADD CONSTRAINT blockchain_governance_proposals_status_check
           CHECK (status IN ('open', 'approved_executed', 'rejected', 'expired', 'closed'))"""
    )
    cursor.execute(
        """CREATE TABLE IF NOT EXISTS blockchain_governance_votes (
            id BIGSERIAL PRIMARY KEY,
            proposal_id BIGINT NOT NULL REFERENCES blockchain_governance_proposals(id) ON DELETE CASCADE,
            voter_user_id BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
            voter_role TEXT NOT NULL CHECK (voter_role IN ('admin', 'owner', 'auditor', 'verifier')),
            vote TEXT NOT NULL CHECK (vote IN ('approve', 'reject')),
            vote_signature CHAR(64),
            note TEXT,
            voted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
            UNIQUE(proposal_id, voter_role)
        )"""
    )
    cursor.execute("ALTER TABLE blockchain_governance_votes ADD COLUMN IF NOT EXISTS vote_signature CHAR(64)")
    # Tự backfill secret_key_hash cho 4 tài khoản nội bộ trên DB đang chạy.
    for role_name, raw_key in GOVERNANCE_DEFAULT_SECRET_KEYS.items():
        cursor.execute(
            "SELECT id FROM marketplace_users WHERE role=%s AND secret_key_hash IS NULL",
            (role_name,),
        )
        missing_rows = cursor.fetchall()
        if missing_rows:
            salt = uuid.uuid4().hex
            digest = hashlib.pbkdf2_hmac("sha256", raw_key.encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
            hashed_sk = f"{salt}${digest}"
            for (uid,) in missing_rows:
                cursor.execute("UPDATE marketplace_users SET secret_key_hash=%s WHERE id=%s", (hashed_sk, int(uid)))
    _GOVERNANCE_SCHEMA_READY = True


def _read_batch_snapshot_rows(cursor, batch_id):
    cursor.execute(
        """SELECT p.id, r.id, r.normalized_hash, r.ml_category,
                  p.predicted_label, p.fake_probability, p.model_version
           FROM marketplace_predictions p
           JOIN marketplace_reviews r ON r.id = p.review_id
           WHERE p.batch_id = %s AND r.removed_at IS NULL
           ORDER BY p.id""",
        (int(batch_id),),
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


def _ensure_batch_sealed_snapshot(cursor, batch_key):
    """Tự động bổ sung `sealed_snapshot` cho lô v2 cũ nếu lô đó hiện đang toàn vẹn."""
    _ensure_governance_and_seal_columns(cursor)
    cursor.execute(
        """SELECT id, leaf_version, merkle_root, sealed_snapshot
           FROM marketplace_prediction_batches WHERE batch_key=%s""",
        (batch_key,),
    )
    row = cursor.fetchone()
    if not row or int(row[1]) < 2 or not row[2] or row[3] is not None:
        return
    batch_id = int(row[0])
    stored_root = str(row[2]).strip()
    snapshot = _read_batch_snapshot_rows(cursor, batch_id)
    leaves = [
        ml_leaf_hash(
            item["normalized_hash"], item["ml_category"], item["predicted_label"],
            item["fake_probability"], item["model_version"],
        )
        for item in snapshot
    ]
    if _merkle_root(leaves) == stored_root:
        cursor.execute(
            "UPDATE marketplace_prediction_batches SET sealed_snapshot=%s::jsonb WHERE id=%s",
            (json.dumps(snapshot, ensure_ascii=False), batch_id),
        )


def _repair_merkle_break(cursor, batch_key, mode):
    """Khôi phục lô Merkle về bản gốc (`restore`) hoặc niêm phong lại dữ liệu mới (`reseal`)."""
    _ensure_governance_and_seal_columns(cursor)
    cursor.execute(
        """SELECT id, leaf_version, merkle_root, sealed_snapshot
           FROM marketplace_prediction_batches WHERE batch_key=%s FOR UPDATE""",
        (batch_key,),
    )
    row = cursor.fetchone()
    if not row:
        return {"error": f"Không tìm thấy lô “{batch_key}”."}, 404
    batch_id, leaf_version, stored_root, sealed_snapshot = int(row[0]), int(row[1]), (row[2] or "").strip(), row[3]
    if leaf_version < 2:
        return {"error": "Lô v1 cũ không hỗ trợ khôi phục/niêm phong Merkle v2."}, 400

    if mode == "restore":
        if isinstance(sealed_snapshot, str):
            sealed_snapshot = json.loads(sealed_snapshot)
        if not isinstance(sealed_snapshot, list) or not sealed_snapshot:
            return {
                "error": (
                    f"Lô “{batch_key}” chưa có bản chụp mốc gốc (sealed_snapshot) để khôi phục. "
                    "Hãy mở cuộc bỏ phiếu nội bộ nếu muốn chấp nhận dữ liệu hiện tại."
                )
            }, 409
        snap_leaves = [
            ml_leaf_hash(
                item["normalized_hash"], item["ml_category"], item["predicted_label"],
                item["fake_probability"], item["model_version"],
            )
            for item in sealed_snapshot
        ]
        if _merkle_root(snap_leaves) != stored_root:
            return {"error": "Bản chụp mốc gốc không khớp merkle_root đã lưu, từ chối khôi phục."}, 409

        restored_count = 0
        for item in sealed_snapshot:
            cursor.execute(
                """UPDATE marketplace_predictions
                   SET predicted_label=%s, fake_probability=%s, model_version=%s
                   WHERE id=%s""",
                (item["predicted_label"], item["fake_probability"], item["model_version"], int(item["pred_id"])),
            )
            cursor.execute(
                """UPDATE marketplace_reviews
                   SET normalized_hash=%s, ml_category=%s
                   WHERE id=%s""",
                (item["normalized_hash"], item["ml_category"], int(item["review_id"])),
            )
            restored_count += 1

        check_leaves = _marketplace_batch_leaves(cursor, batch_id, 2)
        computed = _merkle_root(check_leaves)
        ok = bool(computed and computed == stored_root)
        msg = (
            f"Đã khôi phục lô “{batch_key}” ({restored_count} bản ghi) về đúng bản gốc đã niêm phong."
            if ok
            else f"Đã chạy khôi phục lô “{batch_key}” nhưng Merkle root vẫn còn lệch (có thể bị thêm/xóa dòng)."
        )
        _add_notification(
            cursor, "info" if ok else "warning",
            f"Khôi phục Merkle lô {batch_key}", msg,
            source="merkle-repair", ref_kind="batch", ref_id=batch_key,
        )
        if ok:
            _mark_merkle_batch_clean(cursor, batch_key, "restored", msg)
        return {
            "ok": ok,
            "mode": "restore",
            "batch_id": batch_key,
            "restored_count": restored_count,
            "merkle_valid": ok,
            "merkle_root": stored_root,
            "computed_root": computed,
            "message": msg,
        }

    # mode == "reseal"
    snapshot = _read_batch_snapshot_rows(cursor, batch_id)
    leaves = [
        ml_leaf_hash(
            item["normalized_hash"], item["ml_category"], item["predicted_label"],
            item["fake_probability"], item["model_version"],
        )
        for item in snapshot
    ]
    new_root = _merkle_root(leaves)
    cursor.execute(
        """UPDATE marketplace_prediction_batches
           SET review_count=%s, leaf_version=2, merkle_root=%s, sealed_snapshot=%s::jsonb
           WHERE id=%s""",
        (len(leaves), new_root, json.dumps(snapshot, ensure_ascii=False), batch_id),
    )
    msg = f"Đã niêm phong lại Merkle root mới cho lô “{batch_key}” ({len(leaves)} review)."
    _add_notification(
        cursor, "info", f"Niêm phong lại Merkle lô {batch_key}", msg,
        source="merkle-repair", ref_kind="batch", ref_id=batch_key,
    )
    _mark_merkle_batch_clean(cursor, batch_key, "resealed", msg)
    return {
        "ok": True,
        "mode": "reseal",
        "batch_id": batch_key,
        "review_count": len(leaves),
        "merkle_valid": True,
        "merkle_root": new_root,
        "message": msg,
    }


_MERKLE_SCAN_LOCK = threading.Lock()
_MERKLE_SCAN_CACHE = {
    "broken_batches": [],
    "checked_batches": 0,
    "scanned_at": None,
}


def get_cached_merkle_integrity():
    """Đọc nhanh trạng thái quét Merkle nền từ RAM (0 ms, không khóa DB)."""
    with _MERKLE_SCAN_LOCK:
        return {
            "broken_batches": list(_MERKLE_SCAN_CACHE["broken_batches"]),
            "checked_batches": _MERKLE_SCAN_CACHE["checked_batches"],
            "scanned_at": _MERKLE_SCAN_CACHE["scanned_at"],
        }


def _mark_merkle_batch_clean(cursor, batch_key, action, note):
    """Xóa lô vừa khôi phục/niêm phong khỏi danh sách lỗi trong RAM và đóng thông báo đỏ."""
    with _MERKLE_SCAN_LOCK:
        _MERKLE_SCAN_CACHE["broken_batches"] = [
            b for b in _MERKLE_SCAN_CACHE["broken_batches"]
            if b.get("batch_key") != batch_key
        ]
    _ensure_notifications(cursor)
    cursor.execute(
        """UPDATE blockchain_notifications
           SET is_read=TRUE, resolved_at=now(), resolution_action=%s, resolution_note=%s
           WHERE source='merkle-tamper' AND ref_id=%s AND resolved_at IS NULL""",
        (action, note, batch_key),
    )


def _find_first_changed_review_id(current_rows, sealed_snapshot):
    """Tìm review_id đầu tiên có 1 trong 5 trường bị lệch so với sealed_snapshot."""
    if not current_rows:
        return None
    if isinstance(sealed_snapshot, str):
        try:
            sealed_snapshot = json.loads(sealed_snapshot)
        except Exception:
            sealed_snapshot = None
    if isinstance(sealed_snapshot, list) and sealed_snapshot:
        snap_by_rev = {}
        for item in sealed_snapshot:
            if isinstance(item, dict) and item.get("review_id") is not None:
                snap_by_rev[int(item["review_id"])] = item
        for row in current_rows:
            rev_id = int(row[0])
            snap = snap_by_rev.get(rev_id)
            if not snap:
                return rev_id
            cur_leaf = ml_leaf_hash(row[1], row[2], row[3], row[4], row[5])
            snap_leaf = ml_leaf_hash(
                snap.get("normalized_hash"), snap.get("ml_category"),
                snap.get("predicted_label"), snap.get("fake_probability"),
                snap.get("model_version"),
            )
            if cur_leaf != snap_leaf:
                return rev_id
    return int(current_rows[0][0])


def scan_merkle_integrity():
    """Quét nền toàn bộ lô Merkle v2, cập nhật cache RAM và ghi thông báo khi phát hiện sửa lén."""
    conn = None
    try:
        conn = db.connect()
        cur = conn.cursor()
        # Chỉ chạy DDL lần đầu tiên; các lượt sau chỉ đọc thuần để không bao giờ gây AccessExclusiveLock deadlock.
        if not _GOVERNANCE_SCHEMA_READY:
            _ensure_notifications(cur)
            _ensure_governance_and_seal_columns(cur)
            conn.commit()
        cur.execute(
            """SELECT b.id, b.batch_key, b.merkle_root, b.sealed_snapshot,
                      r.id AS review_id, r.normalized_hash, r.ml_category,
                      p.predicted_label, p.fake_probability, p.model_version
               FROM marketplace_prediction_batches b
               JOIN marketplace_predictions p ON p.batch_id = b.id
               JOIN marketplace_reviews r ON r.id = p.review_id
               WHERE b.leaf_version = 2
                 AND b.merkle_root IS NOT NULL
                 AND r.removed_at IS NULL
               ORDER BY b.id, p.id"""
        )
        rows = cur.fetchall()
        grouped = {}
        for r in rows:
            bid = int(r[0])
            entry = grouped.get(bid)
            if entry is None:
                entry = {
                    "batch_id": bid,
                    "batch_key": str(r[1]),
                    "stored_root": str(r[2]).strip(),
                    "sealed_snapshot": r[3],
                    "leaves": [],
                    "rows": [],
                }
                grouped[bid] = entry
            entry["leaves"].append(ml_leaf_hash(r[5], r[6], r[7], r[8], r[9]))
            entry["rows"].append((r[4], r[5], r[6], r[7], r[8], r[9]))

        broken = []
        broken_keys = set()
        for entry in grouped.values():
            computed = _merkle_root(entry["leaves"])
            if computed != entry["stored_root"]:
                rev_id = _find_first_changed_review_id(entry["rows"], entry["sealed_snapshot"])
                broken_keys.add(entry["batch_key"])
                broken.append({
                    "batch_key": entry["batch_key"],
                    "review_id": rev_id,
                    "stored_root": entry["stored_root"],
                    "computed_root": computed,
                    "review_count": len(entry["leaves"]),
                })
                cur.execute(
                    """SELECT 1 FROM blockchain_notifications
                       WHERE source='merkle-tamper' AND ref_id=%s AND resolved_at IS NULL
                       LIMIT 1""",
                    (entry["batch_key"],),
                )
                if not cur.fetchone():
                    _add_notification(
                        cur,
                        "urgent",
                        f"Cảnh báo đứt gãy Merkle lô {entry['batch_key']}",
                        f"Phát hiện sửa đổi ngoài luồng tại lô {entry['batch_key']}"
                        + (f" (Review #{rev_id})" if rev_id else "")
                        + ": Merkle Root tính lại không khớp bản đã niêm phong.",
                        source="merkle-tamper",
                        ref_kind="batch",
                        ref_id=entry["batch_key"],
                    )

        # Tự đóng thông báo lỗi Merkle cũ nếu lô đã sạch trở lại.
        cur.execute(
            """SELECT DISTINCT ref_id FROM blockchain_notifications
               WHERE source='merkle-tamper' AND resolved_at IS NULL"""
        )
        for (open_key,) in cur.fetchall():
            if open_key and open_key not in broken_keys:
                cur.execute(
                    """UPDATE blockchain_notifications
                       SET is_read=TRUE, resolved_at=now(),
                           resolution_action='auto_verified',
                           resolution_note='Lô Merkle đã khớp lại Merkle Root sau kiểm tra định kỳ.'
                       WHERE source='merkle-tamper' AND ref_id=%s AND resolved_at IS NULL""",
                    (open_key,),
                )

        conn.commit()
        with _MERKLE_SCAN_LOCK:
            _MERKLE_SCAN_CACHE["broken_batches"] = broken
            _MERKLE_SCAN_CACHE["checked_batches"] = len(grouped)
            _MERKLE_SCAN_CACHE["scanned_at"] = datetime.now(timezone.utc).isoformat()
        return {"checked": len(grouped), "broken": len(broken)}
    finally:
        if conn is not None:
            try:
                conn.close()
            except Exception:
                pass


def _verify_internal_voter_password(password, stored_hash):
    if "$" not in str(stored_hash or ""):
        return False
    salt, expected = str(stored_hash).split("$", 1)
    digest = hashlib.pbkdf2_hmac("sha256", str(password).encode("utf-8"), salt.encode("utf-8"), 120_000).hex()
    return hmac.compare_digest(f"{salt}${digest}", f"{salt}${expected}")


def _expire_stale_proposals(cursor):
    _ensure_governance_and_seal_columns(cursor)
    cursor.execute(
        """UPDATE blockchain_governance_proposals
           SET status='expired',
               resolved_at=now(),
               result_summary='Hết 120 giây (demo) mà chưa đủ 4/4 thành viên bỏ phiếu. Cần mở lại cuộc bỏ phiếu.'
           WHERE status='open' AND now() >= expires_at"""
    )


def _serialize_proposal(cursor, row):
    pid, action_type, target_ref, title, summary, payload_json, status, created_by_role, created_at, expires_at, resolved_at, result_summary = row
    cursor.execute(
        """SELECT v.voter_role, v.vote, v.vote_signature, v.note, v.voted_at, COALESCE(u.display_name, v.voter_role)
           FROM blockchain_governance_votes v
           LEFT JOIN marketplace_users u ON u.id = v.voter_user_id
           WHERE v.proposal_id=%s ORDER BY v.voted_at ASC""",
        (int(pid),),
    )
    votes_by_role = {}
    approve_count = 0
    reject_count = 0
    for vrole, vote, vote_sig, note, voted_at, display_name in cursor.fetchall():
        votes_by_role[vrole] = {
            "role": vrole,
            "vote": vote,
            "vote_signature": str(vote_sig or "").strip() or None,
            "note": note,
            "voted_at": voted_at,
            "display_name": display_name,
        }
        if vote == "approve":
            approve_count += 1
        elif vote == "reject":
            reject_count += 1

    now_utc = datetime.now(timezone.utc)
    exp_utc = expires_at.astimezone(timezone.utc) if expires_at.tzinfo else expires_at.replace(tzinfo=timezone.utc)
    remaining_seconds = max(0, int((exp_utc - now_utc).total_seconds())) if status == "open" else 0
    roles_status = [
        {
            "role": role,
            "voted": role in votes_by_role,
            "vote": votes_by_role[role]["vote"] if role in votes_by_role else None,
            "vote_signature": votes_by_role[role]["vote_signature"] if role in votes_by_role else None,
            "display_name": votes_by_role[role]["display_name"] if role in votes_by_role else role.upper(),
        }
        for role in GOVERNANCE_ROLES
    ]
    return {
        "id": int(pid),
        "action_type": action_type,
        "target_ref": target_ref,
        "title": title,
        "summary": summary,
        "payload": payload_json if isinstance(payload_json, dict) else {},
        "status": status,
        "created_by_role": created_by_role,
        "created_at": created_at,
        "expires_at": expires_at,
        "resolved_at": resolved_at,
        "result_summary": result_summary,
        "remaining_seconds": remaining_seconds,
        "policy_note": GOVERNANCE_POLICY_NOTE,
        "total_voters": len(GOVERNANCE_ROLES),
        "voted_count": len(votes_by_role),
        "approve_count": approve_count,
        "reject_count": reject_count,
        "roles": roles_status,
    }


def _get_active_governance_proposal(cursor):
    _expire_stale_proposals(cursor)
    cursor.execute(
        """SELECT id, action_type, target_ref, title, summary, payload_json, status,
                  created_by_role, created_at, expires_at, resolved_at, result_summary
           FROM blockchain_governance_proposals
           WHERE status IN ('open', 'expired')
           ORDER BY CASE WHEN status='open' THEN 0 ELSE 1 END, id DESC
           LIMIT 1"""
    )
    row = cursor.fetchone()
    if not row:
        return {"active": None}
    return {"active": _serialize_proposal(cursor, row)}


def _create_governance_proposal(cursor, data):
    _expire_stale_proposals(cursor)
    action_type = str(data.get("action_type") or "").strip().lower()
    if action_type not in ("merkle_reseal", "provenance_reseal", "dataset_promote"):
        return {"error": "Loại đề xuất bỏ phiếu không hợp lệ."}, 400
    target_ref = str(data.get("target_ref") or "").strip()[:160]
    if not target_ref:
        return {"error": "Thiếu đối tượng áp dụng (target_ref)."}, 400

    cursor.execute(
        "SELECT id FROM blockchain_governance_proposals WHERE status='open' ORDER BY id DESC LIMIT 1"
    )
    existing = cursor.fetchone()
    if existing:
        return {"error": f"Đang có cuộc bỏ phiếu #{existing[0]} chưa hoàn tất. Hãy hoàn thành trước khi mở mới."}, 409

    # Tự đóng các đề xuất hết hạn cũ của cùng đối tượng để tránh trùng lặp.
    cursor.execute(
        """UPDATE blockchain_governance_proposals
           SET status='closed', resolved_at=COALESCE(resolved_at, now())
           WHERE status='expired' AND action_type=%s AND target_ref=%s""",
        (action_type, target_ref),
    )

    default_titles = {
        "merkle_reseal": f"Biểu quyết niêm phong lại Cây Merkle lô {target_ref}",
        "provenance_reseal": f"Biểu quyết niêm phong lại chuỗi Provenance ({target_ref})",
        "dataset_promote": f"Biểu quyết chốt phiên bản mới Dataset #{target_ref}",
    }
    title = str(data.get("title") or default_titles[action_type]).strip()[:240]
    summary = str(data.get("summary") or "").strip()[:1000]
    payload = data.get("payload") if isinstance(data.get("payload"), dict) else {}
    created_by = str(data.get("created_by_role") or "admin").strip().lower()
    if created_by not in GOVERNANCE_ROLES:
        created_by = "admin"
    expires_at = datetime.now(timezone.utc) + timedelta(seconds=GOVERNANCE_DEMO_DURATION_SECONDS)

    cursor.execute(
        """INSERT INTO blockchain_governance_proposals
           (action_type, target_ref, title, summary, payload_json, status, created_by_role, expires_at)
           VALUES (%s, %s, %s, %s, %s::jsonb, 'open', %s, %s)
           RETURNING id, action_type, target_ref, title, summary, payload_json, status,
                     created_by_role, created_at, expires_at, resolved_at, result_summary""",
        (action_type, target_ref, title, summary, json.dumps(payload, ensure_ascii=False), created_by, expires_at),
    )
    row = cursor.fetchone()
    proposal = _serialize_proposal(cursor, row)
    _add_notification(
        cursor, "urgent", f"Mở biểu quyết nội bộ #{proposal['id']}",
        f"{title}. Cần đủ 4/4 thành viên (Admin, Owner, Auditor, Verifier) bỏ phiếu.",
        source="governance", ref_kind="proposal", ref_id=str(proposal["id"]),
    )
    return {"created": True, "proposal": proposal}, 201


def _reopen_governance_proposal(cursor, proposal_id):
    _expire_stale_proposals(cursor)
    cursor.execute(
        """SELECT action_type, target_ref, title, summary, payload_json, created_by_role
           FROM blockchain_governance_proposals WHERE id=%s""",
        (int(proposal_id),),
    )
    row = cursor.fetchone()
    if not row:
        return {"error": "Không tìm thấy cuộc bỏ phiếu để mở lại."}, 404
    return _create_governance_proposal(
        cursor,
        {
            "action_type": row[0],
            "target_ref": row[1],
            "title": row[2],
            "summary": row[3],
            "payload": row[4] if isinstance(row[4], dict) else {},
            "created_by_role": row[5],
        },
    )


def _close_governance_proposal(cursor, proposal_id):
    _expire_stale_proposals(cursor)
    cursor.execute(
        "SELECT status FROM blockchain_governance_proposals WHERE id=%s FOR UPDATE",
        (int(proposal_id),),
    )
    row = cursor.fetchone()
    if not row:
        return {"error": "Không tìm thấy cuộc bỏ phiếu."}, 404
    if row[0] != "expired":
        return {"error": "Chỉ được đóng cuộc bỏ phiếu sau khi đã hết hạn."}, 409
    cursor.execute(
        """UPDATE blockchain_governance_proposals
           SET status='closed',
               resolved_at=COALESCE(resolved_at, now()),
               result_summary='Cuộc bỏ phiếu đã hết hạn và được đóng.'
           WHERE id=%s""",
        (int(proposal_id),),
    )
    return {"closed": True, "id": int(proposal_id)}


def _execute_approved_proposal(cursor, action_type, target_ref, payload):
    if action_type == "merkle_reseal":
        return _repair_merkle_break(cursor, target_ref, "reseal")
    if action_type == "provenance_reseal":
        return _repair_provenance_break(cursor, "reseal_chain")
    if action_type == "dataset_promote":
        return _promote_dataset_version(cursor, int(target_ref), payload or {})
    raise ValueError(f"Không hỗ trợ hành động: {action_type}")


def _cast_governance_vote(cursor, proposal_id, data):
    _expire_stale_proposals(cursor)
    cursor.execute(
        """SELECT id, action_type, target_ref, title, summary, payload_json, status,
                  created_by_role, created_at, expires_at, resolved_at, result_summary
           FROM blockchain_governance_proposals WHERE id=%s FOR UPDATE""",
        (int(proposal_id),),
    )
    row = cursor.fetchone()
    if not row:
        return {"error": "Không tìm thấy cuộc bỏ phiếu."}, 404
    if row[6] != "open":
        return {"error": f"Cuộc bỏ phiếu #{proposal_id} đã kết thúc (trạng thái: {row[6]})."}, 409

    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    secret_key = str(data.get("secret_key") or "").strip()
    vote = str(data.get("vote") or "").strip().lower()
    note = str(data.get("note") or "").strip()[:300] or None
    if vote not in ("approve", "reject"):
        return {"error": "Lựa chọn phiếu chỉ được là 'approve' (Đồng ý) hoặc 'reject' (Không đồng ý)."}, 400
    if not email or not password or not secret_key:
        return {"error": "Cần nhập đủ 3 yếu tố: Email, Mật khẩu và Secret Key của vai trò."}, 400

    cursor.execute(
        """SELECT id, display_name, password_hash, secret_key_hash, role, is_active
           FROM marketplace_users WHERE lower(email)=%s""",
        (email,),
    )
    urow = cursor.fetchone()
    if not urow or not urow[5] or not _verify_internal_voter_password(password, urow[2]):
        return {"error": "Sai email hoặc mật khẩu tài khoản nội bộ."}, 401
    voter_id, display_name, secret_key_hash, voter_role = (
        int(urow[0]), str(urow[1]), urow[3], str(urow[4]).strip().lower(),
    )
    if voter_role not in GOVERNANCE_ROLES:
        _add_notification(
            cursor,
            "warning",
            f"Chặn lấn quyền bỏ phiếu · {voter_role.upper()}",
            f"Tài khoản {email} (vai trò {voter_role.upper()}) cố bỏ phiếu biểu quyết #{proposal_id} nhưng không thuộc 4 thành viên nội bộ.",
            source="rbac-guard",
            ref_kind="governance",
            ref_id=str(proposal_id),
        )
        return {"error": f"Tài khoản vai trò '{voter_role}' không thuộc 4 thành viên nội bộ được bỏ phiếu."}, 403
    if not secret_key_hash or not _verify_internal_voter_password(secret_key, secret_key_hash):
        _add_notification(
            cursor,
            "warning",
            f"Sai Secret Key khi ký phiếu · {voter_role.upper()}",
            f"Tài khoản {email} ({voter_role.upper()}) nhập sai Secret Key ở biểu quyết #{proposal_id}. Hệ thống đã từ chối chữ ký HMAC.",
            source="rbac-guard",
            ref_kind="governance",
            ref_id=str(proposal_id),
        )
        return {"error": f"Sai Secret Key của vai trò {voter_role.upper()}."}, 401

    voted_at_iso = datetime.now(timezone.utc).isoformat()
    sign_msg = f"{int(proposal_id)}|{voter_role}|{vote}|{voted_at_iso}".encode("utf-8")
    vote_signature = hmac.new(secret_key.encode("utf-8"), sign_msg, hashlib.sha256).hexdigest()

    cursor.execute(
        """INSERT INTO blockchain_governance_votes(proposal_id, voter_user_id, voter_role, vote, vote_signature, note)
           VALUES (%s, %s, %s, %s, %s, %s)
           ON CONFLICT (proposal_id, voter_role) DO NOTHING
           RETURNING id""",
        (int(proposal_id), voter_id, voter_role, vote, vote_signature, note),
    )
    if not cursor.fetchone():
        return {"error": f"Vai trò {voter_role.upper()} đã bỏ phiếu trong phiên này rồi."}, 409

    # Kiểm tra xem đã đủ 4/4 phiếu chưa; đủ là chốt sớm ngay lập tức, không cần đợi hết 120s.
    cursor.execute(
        """SELECT count(*),
                  sum(CASE WHEN vote='approve' THEN 1 ELSE 0 END),
                  sum(CASE WHEN vote='reject' THEN 1 ELSE 0 END)
           FROM blockchain_governance_votes WHERE proposal_id=%s""",
        (int(proposal_id),),
    )
    voted_total, approve_cnt, reject_cnt = cursor.fetchone()
    voted_total = int(voted_total or 0)
    approve_cnt = int(approve_cnt or 0)
    reject_cnt = int(reject_cnt or 0)

    execution_result = None
    if voted_total >= len(GOVERNANCE_ROLES):
        if approve_cnt > reject_cnt:
            exec_out = _execute_approved_proposal(cursor, row[1], row[2], row[5])
            if isinstance(exec_out, tuple):
                execution_result = exec_out[0]
            else:
                execution_result = exec_out
            summary_text = (
                f"Đã chốt sớm với đủ 4/4 phiếu ({approve_cnt} Đồng ý / {reject_cnt} Không đồng ý) "
                "và thực thi thành công."
            )
            cursor.execute(
                """UPDATE blockchain_governance_proposals
                   SET status='approved_executed', resolved_at=now(), result_summary=%s
                   WHERE id=%s""",
                (summary_text, int(proposal_id)),
            )
        else:
            reason = "hòa 2–2 (ưu tiên an toàn)" if approve_cnt == reject_cnt else "phe Không đồng ý nhiều phiếu hơn"
            summary_text = (
                f"Đã chốt đủ 4/4 phiếu ({approve_cnt} Đồng ý / {reject_cnt} Không đồng ý — {reason}). "
                "Từ chối niêm phong lại, giữ nguyên cảnh báo."
            )
            cursor.execute(
                """UPDATE blockchain_governance_proposals
                   SET status='rejected', resolved_at=now(), result_summary=%s
                   WHERE id=%s""",
                (summary_text, int(proposal_id)),
            )

    cursor.execute(
        """SELECT id, action_type, target_ref, title, summary, payload_json, status,
                  created_by_role, created_at, expires_at, resolved_at, result_summary
           FROM blockchain_governance_proposals WHERE id=%s""",
        (int(proposal_id),),
    )
    updated_proposal = _serialize_proposal(cursor, cursor.fetchone())
    return {
        "voted": True,
        "voter_role": voter_role,
        "voter_name": display_name,
        "proposal": updated_proposal,
        "execution": execution_result,
    }


def handle_request(handler, method):
    parsed=urlsplit(handler.path)
    prefix="/api/blockchain"
    if not parsed.path.startswith(prefix + "/"):
        return False
    path=parsed.path[len(prefix):]
    connection=None
    try:
        upload_route = (
            method == "POST"
            and (
                path == "/dataset/register"
                or re.fullmatch(r"/dataset/\d+/copy", path) is not None
            )
        )
        data = _read_dataset_upload(handler) if upload_route else (
            _body(handler) if method in ("POST", "PATCH", "PUT") else {}
        )
        connection=db.connect(); cursor=connection.cursor()
        if method == "GET" and _serve_dataset_download(handler, cursor, path):
            connection.commit()
            return True
        result=_dispatch(cursor,method,path,parse_qs(parsed.query),data)
        status=200
        if isinstance(result,tuple): result,status=result
        if status < 400: connection.commit()
        else: connection.rollback()
        if result is None:
            _reply(handler,404,{"error":"Không tìm thấy API blockchain"})
        else:
            _reply(handler,status,result)
    except DatasetUploadTooLarge as error:
        if connection: connection.rollback()
        _reply(handler,413,{"error":str(error)})
    except (ValueError,TypeError,json.JSONDecodeError) as error:
        if connection: connection.rollback()
        _reply(handler,400,{"error":str(error)})
    except Exception as error:
        if connection: connection.rollback()
        print(f"[BLOCKCHAIN API ERROR] {method} {path}: {type(error).__name__}: {error}",flush=True)
        _reply(handler,500,{"error":f"Lỗi xử lý API blockchain ({type(error).__name__})"})
    finally:
        if connection: connection.close()
    return True
