r"""
Quản lý đa phiên bản mô hình Học máy (Model Registry: V1, V2, V3, ...).

Nhiệm vụ:
  - Mở rộng schema `model_runs` (tương thích ngược) và tự đồng bộ `V1` từ `baseline_lr_tfidf.pkl`.
  - Huấn luyện phiên bản mới (tự tăng `V2, V3, V4...`) với 3 thuật toán dùng chung TF-IDF + Platt Scaling:
      * `sgd_logistic`   : SGDClassifier(loss="log_loss")
      * `lbfgs_logistic` : LogisticRegression(solver="lbfgs")
      * `complement_nb`  : ComplementNB
  - Lưu file `.pkl` riêng vào `MoHinh/versions/<version_tag>_<algorithm>.pkl` (không ghi đè đời cũ)
    kèm dấu vết toàn vẹn `artifact_sha256`.
  - Kiểm tra toàn vẹn 2 lớp (`verify_model_version`):
      1. Đối chiếu SHA-256 của file `.pkl` trên đĩa với `model_runs.artifact_sha256`.
      2. Nạp `.pkl`, chạy đánh giá lại trên `test.csv` để đối chiếu `F1 / ROC-AUC / PR-AUC / Brier`
         với `model_runs.metrics` trong PostgreSQL.
"""

import hashlib
import json
import pickle
import re
import time
from pathlib import Path

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression, SGDClassifier
from sklearn.metrics import brier_score_loss
from sklearn.naive_bayes import ComplementNB

from config import (
    LABEL_BINARY_COLUMN,
    METRICS_JSON_PATH,
    MODEL_ALGORITHMS,
    MODEL_PATH,
    MODEL_VERIFY_METRIC_TOLERANCE,
    MODEL_VERSIONS_DIR,
    PROJECT_ROOT,
    RANDOM_SEED,
    RELIABILITY_BIN_COUNT,
    TEST_CSV_PATH,
    TEXT_COLUMN,
    TFIDF_PARAMS,
    TRAIN_CSV_PATH,
    VAL_CSV_PATH,
)
from train_baseline import (
    apply_platt,
    build_reliability_bins,
    compute_metrics,
    expected_calibration_error,
    find_best_threshold,
    fit_platt,
    load_split,
)

_REGISTRY_SCHEMA_READY = False
_VERSION_RE = re.compile(r"^V(\d+)$", re.IGNORECASE)


def sha256_file(path: Path) -> str:
    """Tính mã băm SHA-256 (64 ký tự hex) cho một file trên đĩa."""
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def _to_rel_path(path: Path) -> str:
    """Lưu đường dẫn tương đối theo PROJECT_ROOT (dùng dấu `/` để chạy mọi OS)."""
    try:
        return path.resolve().relative_to(PROJECT_ROOT.resolve()).as_posix()
    except ValueError:
        return path.as_posix()


def _resolve_artifact_path(artifact_path: str) -> Path:
    """Đổi đường dẫn lưu trong DB thành Path tuyệt đối an toàn."""
    raw = str(artifact_path or "").strip()
    if not raw:
        return MODEL_PATH
    candidate = Path(raw)
    if candidate.is_absolute():
        return candidate
    return PROJECT_ROOT / candidate


def ensure_model_registry_schema(connection) -> None:
    """Đảm bảo bảng `model_runs` có đủ cột quản lý đa phiên bản và đồng bộ bản `V1` gốc."""
    global _REGISTRY_SCHEMA_READY
    cursor = connection.cursor()
    try:
        if not _REGISTRY_SCHEMA_READY:
            cursor.execute(
                """SELECT
                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='model_runs' AND column_name='version_tag'),
                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='model_runs' AND column_name='algorithm'),
                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='model_runs' AND column_name='artifact_path'),
                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='model_runs' AND column_name='artifact_sha256'),
                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='model_runs' AND column_name='is_active'),
                     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='model_runs' AND column_name='note')"""
            )
            flags = cursor.fetchone()
            if not (flags and all(bool(item) for item in flags)):
                cursor.execute("ALTER TABLE model_runs ADD COLUMN IF NOT EXISTS version_tag TEXT")
                cursor.execute("ALTER TABLE model_runs ADD COLUMN IF NOT EXISTS algorithm TEXT NOT NULL DEFAULT 'sgd_logistic'")
                cursor.execute("ALTER TABLE model_runs ADD COLUMN IF NOT EXISTS artifact_path TEXT NOT NULL DEFAULT ''")
                cursor.execute("ALTER TABLE model_runs ADD COLUMN IF NOT EXISTS artifact_sha256 CHAR(64) NOT NULL DEFAULT ''")
                cursor.execute("ALTER TABLE model_runs ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT FALSE")
                cursor.execute("ALTER TABLE model_runs ADD COLUMN IF NOT EXISTS note TEXT NOT NULL DEFAULT ''")
                cursor.execute(
                    """CREATE UNIQUE INDEX IF NOT EXISTS model_runs_version_tag_uidx
                       ON model_runs (version_tag) WHERE version_tag IS NOT NULL"""
                )
            _REGISTRY_SCHEMA_READY = True

        # Backfill các dòng model_runs cũ chưa có version_tag / artifact_sha256.
        cursor.execute(
            """SELECT id, model_name, version_tag, artifact_path, artifact_sha256, is_active
               FROM model_runs ORDER BY id ASC"""
        )
        rows = cursor.fetchall()
        used_nums = set()
        for row in rows:
            tag = str(row[2] or "").strip().upper()
            match = _VERSION_RE.match(tag)
            if match:
                used_nums.add(int(match.group(1)))

        default_rel = _to_rel_path(MODEL_PATH)
        default_sha = sha256_file(MODEL_PATH) if MODEL_PATH.is_file() else ""
        has_active = any(bool(row[5]) for row in rows)
        changed = False

        if not rows and MODEL_PATH.is_file():
            metrics_data = {}
            if METRICS_JSON_PATH.is_file():
                try:
                    metrics_data = json.loads(METRICS_JSON_PATH.read_text(encoding="utf-8"))
                except Exception:
                    metrics_data = {}
            test_metrics = dict(metrics_data.get("test") or {})
            cal = metrics_data.get("calibration") or {}
            if "ece_after" in cal and "ece" not in test_metrics:
                test_metrics["ece"] = cal["ece_after"]
            threshold = float(
                (metrics_data.get("validation") or {}).get("best_threshold")
                or test_metrics.get("threshold")
                or 0.41
            )
            cursor.execute(
                """INSERT INTO model_runs
                   (model_name, threshold, metrics, config, version_tag, algorithm,
                    artifact_path, artifact_sha256, is_active, note)
                   VALUES (%s, %s, %s::jsonb, %s::jsonb, 'V1', 'sgd_logistic', %s, %s, TRUE, %s)""",
                (
                    "baseline_lr_tfidf",
                    threshold,
                    json.dumps(test_metrics, ensure_ascii=False),
                    json.dumps(metrics_data.get("config") or {}, ensure_ascii=False),
                    default_rel,
                    default_sha,
                    "Baseline gốc (SGD Logistic Regression + TF-IDF + Platt Scaling).",
                ),
            )
            changed = True
        else:
            next_num = 1
            for index, row in enumerate(rows):
                run_id = int(row[0])
                tag = str(row[2] or "").strip().upper()
                art_path = str(row[3] or "").strip()
                art_sha = str(row[4] or "").strip()
                updates = []
                params = []

                if not tag:
                    while next_num in used_nums:
                        next_num += 1
                    tag = f"V{next_num}"
                    used_nums.add(next_num)
                    updates.append("version_tag = %s")
                    params.append(tag)
                if not art_path:
                    art_path = default_rel
                    updates.append("artifact_path = %s")
                    params.append(art_path)
                if not art_sha:
                    resolved = _resolve_artifact_path(art_path)
                    if resolved.is_file():
                        updates.append("artifact_sha256 = %s")
                        params.append(sha256_file(resolved))
                if not has_active and index == 0:
                    updates.append("is_active = TRUE")
                    has_active = True
                if updates:
                    params.append(run_id)
                    cursor.execute(
                        f"UPDATE model_runs SET {', '.join(updates)} WHERE id = %s",
                        tuple(params),
                    )
                    changed = True

        if changed:
            connection.commit()
    finally:
        cursor.close()


def next_version_tag(cursor) -> str:
    """Sinh mã phiên bản tự tăng V1, V2, V3, V4... dựa trên các dòng hiện có."""
    cursor.execute("SELECT version_tag FROM model_runs WHERE version_tag IS NOT NULL")
    max_num = 0
    for (raw_tag,) in cursor.fetchall():
        match = _VERSION_RE.match(str(raw_tag or "").strip())
        if match:
            max_num = max(max_num, int(match.group(1)))
    return f"V{max_num + 1}"


def _normalize_metrics(raw_metrics) -> dict:
    """Chuẩn hóa metrics về dict phẳng (hỗ trợ cả dòng model_runs cũ lưu lồng trong khóa 'test')."""
    if isinstance(raw_metrics, str):
        try:
            raw_metrics = json.loads(raw_metrics)
        except Exception:
            raw_metrics = {}
    if not isinstance(raw_metrics, dict):
        return {}
    if "f1" in raw_metrics or "roc_auc" in raw_metrics:
        return dict(raw_metrics)
    nested = raw_metrics.get("test")
    if isinstance(nested, dict):
        merged = dict(nested)
        cal = raw_metrics.get("calibration")
        if isinstance(cal, dict) and "ece_after" in cal and "ece" not in merged:
            merged["ece"] = cal["ece_after"]
        return merged
    return dict(raw_metrics)


def _serialize_model_row(row) -> dict:
    run_id = int(row[0])
    model_name = str(row[1] or "")
    threshold = float(row[2])
    metrics = _normalize_metrics(row[3])
    config = row[4] if isinstance(row[4], dict) else (json.loads(row[4]) if row[4] else {})
    version_tag = str(row[5] or f"V{run_id}").strip().upper()
    algorithm = str(row[6] or "sgd_logistic").strip()
    artifact_path = str(row[7] or "").strip()
    artifact_sha256 = str(row[8] or "").strip()
    is_active = bool(row[9])
    note = str(row[10] or "").strip()
    created_at = row[11].isoformat() if hasattr(row[11], "isoformat") else str(row[11] or "")

    resolved = _resolve_artifact_path(artifact_path)
    artifact_exists = resolved.is_file()
    algo_meta = MODEL_ALGORITHMS.get(algorithm, {})

    return {
        "id": run_id,
        "version_tag": version_tag,
        "model_name": model_name,
        "algorithm": algorithm,
        "algorithm_label": algo_meta.get("label", algorithm),
        "threshold": round(threshold, 4),
        "metrics": metrics,
        "config": config,
        "artifact_path": artifact_path,
        "artifact_sha256": artifact_sha256,
        "artifact_exists": artifact_exists,
        "is_active": is_active,
        "note": note,
        "created_at": created_at,
    }


def list_model_versions(connection) -> list[dict]:
    """Lấy danh sách toàn bộ phiên bản mô hình sắp xếp theo V1, V2, V3..."""
    ensure_model_registry_schema(connection)
    cursor = connection.cursor()
    try:
        cursor.execute(
            """SELECT id, model_name, threshold, metrics, config, version_tag, algorithm,
                      artifact_path, artifact_sha256, is_active, note, created_at
               FROM model_runs
               ORDER BY id ASC"""
        )
        return [_serialize_model_row(row) for row in cursor.fetchall()]
    finally:
        cursor.close()


def get_model_version(connection, version_tag: str | None = None) -> dict | None:
    """Lấy metadata một phiên bản cụ thể, hoặc phiên bản đang Active nếu không truyền tag."""
    ensure_model_registry_schema(connection)
    cursor = connection.cursor()
    try:
        if version_tag:
            cursor.execute(
                """SELECT id, model_name, threshold, metrics, config, version_tag, algorithm,
                          artifact_path, artifact_sha256, is_active, note, created_at
                   FROM model_runs
                   WHERE upper(version_tag) = upper(%s)
                   LIMIT 1""",
                (str(version_tag).strip(),),
            )
        else:
            cursor.execute(
                """SELECT id, model_name, threshold, metrics, config, version_tag, algorithm,
                          artifact_path, artifact_sha256, is_active, note, created_at
                   FROM model_runs
                   ORDER BY is_active DESC, id DESC
                   LIMIT 1"""
            )
        row = cursor.fetchone()
        return _serialize_model_row(row) if row else None
    finally:
        cursor.close()


def load_verified_model(connection, version_tag: str | None = None) -> tuple[dict, dict]:
    """Nạp file `.pkl` sau khi kiểm tra khớp SHA-256 với DB."""
    info = get_model_version(connection, version_tag)
    if info is None:
        raise FileNotFoundError(
            f"Không tìm thấy phiên bản mô hình '{version_tag or 'active'}' trong model_runs."
        )
    artifact_file = _resolve_artifact_path(info["artifact_path"])
    if not artifact_file.is_file():
        raise FileNotFoundError(
            f"Thiếu file mô hình {info['version_tag']} tại {info['artifact_path']}."
        )

    computed_sha = sha256_file(artifact_file)
    stored_sha = info["artifact_sha256"]
    if stored_sha and computed_sha != stored_sha:
        raise ValueError(
            f"Từ chối nạp {info['version_tag']}: SHA-256 file mô hình bị sai lệch "
            f"(lưu: {stored_sha[:12]}… ≠ đĩa: {computed_sha[:12]}…)."
        )

    with open(artifact_file, "rb") as handle:
        bundle = pickle.load(handle)
    bundle["version_tag"] = info["version_tag"]
    bundle["algorithm"] = info["algorithm"]
    bundle["artifact_sha256"] = computed_sha
    return bundle, info


def activate_model_version(connection, version_tag: str) -> tuple[dict, dict]:
    """Xác minh SHA-256 và chuyển phiên bản chỉ định sang trạng thái Active."""
    bundle, info = load_verified_model(connection, version_tag)
    cursor = connection.cursor()
    try:
        cursor.execute("UPDATE model_runs SET is_active = FALSE WHERE is_active = TRUE")
        cursor.execute(
            "UPDATE model_runs SET is_active = TRUE WHERE id = %s",
            (info["id"],),
        )
        connection.commit()
    finally:
        cursor.close()
    info["is_active"] = True
    return bundle, info


def delete_model_version(connection, version_tag: str) -> dict:
    """Xóa một phiên bản mô hình không ở trạng thái Active (và giữ nguyên V1 gốc)."""
    ensure_model_registry_schema(connection)
    info = get_model_version(connection, version_tag)
    if info is None:
        raise FileNotFoundError(f"Không tìm thấy phiên bản mô hình '{version_tag}'.")
    if info["is_active"]:
        raise ValueError(
            f"Không thể xóa phiên bản {info['version_tag']} đang Active. Hãy chuyển sang phiên bản khác trước."
        )
    if info["version_tag"] == "V1":
        raise ValueError("Không thể xóa phiên bản gốc V1 (baseline_lr_tfidf.pkl).")

    cursor = connection.cursor()
    try:
        cursor.execute("DELETE FROM model_runs WHERE id = %s", (info["id"],))
        connection.commit()
    finally:
        cursor.close()

    removed_file = False
    artifact_file = _resolve_artifact_path(info["artifact_path"])
    try:
        if artifact_file.is_file() and artifact_file.resolve().is_relative_to(MODEL_VERSIONS_DIR.resolve()):
            artifact_file.unlink()
            removed_file = True
    except OSError:
        removed_file = False

    return {
        "ok": True,
        "deleted_version": info["version_tag"],
        "removed_file": removed_file,
        "message": f"Đã xóa phiên bản {info['version_tag']} ({info['algorithm_label']}).",
    }


def _build_classifier(algorithm: str, custom_params: dict | None = None):
    if algorithm not in MODEL_ALGORITHMS:
        supported = ", ".join(MODEL_ALGORITHMS.keys())
        raise ValueError(f"Thuật toán '{algorithm}' chưa được hỗ trợ. Chọn một trong: {supported}")
    params = dict(MODEL_ALGORITHMS[algorithm]["default_params"])
    if isinstance(custom_params, dict):
        params.update({k: v for k, v in custom_params.items() if v is not None})

    if algorithm == "sgd_logistic":
        return SGDClassifier(**params), params
    if algorithm == "lbfgs_logistic":
        return LogisticRegression(**params), params
    if algorithm == "complement_nb":
        return ComplementNB(**params), params
    raise ValueError(f"Thuật toán không hợp lệ: {algorithm}")


def train_and_register_version(
    connection,
    algorithm: str = "sgd_logistic",
    max_features: int | None = None,
    ngram_max: int | None = None,
    note: str = "",
    activate: bool = False,
    custom_classifier_params: dict | None = None,
) -> dict:
    """Huấn luyện phiên bản mô hình mới (tự tăng V2, V3, V4...), lưu .pkl và ghi vào PostgreSQL."""
    ensure_model_registry_schema(connection)
    started = time.perf_counter()

    if not (TRAIN_CSV_PATH.is_file() and VAL_CSV_PATH.is_file() and TEST_CSV_PATH.is_file()):
        raise FileNotFoundError(
            "Thiếu tập train.csv / val.csv / test.csv trong DuLieuDeHoc/DuLieuDaXuLy/. "
            "Hãy chạy MaNguon/HocMayNangCao/data.py trước."
        )

    train_df = load_split(TRAIN_CSV_PATH)
    val_df = load_split(VAL_CSV_PATH)
    test_df = load_split(TEST_CSV_PATH)

    tfidf_params = dict(TFIDF_PARAMS)
    if max_features is not None:
        mf = int(max_features)
        if mf < 5_000 or mf > 150_000:
            raise ValueError("max_features phải nằm trong khoảng 5.000 đến 150.000.")
        tfidf_params["max_features"] = mf
    if ngram_max is not None:
        ng = int(ngram_max)
        if ng not in (1, 2, 3):
            raise ValueError("ngram_max chỉ nhận giá trị 1, 2 hoặc 3.")
        tfidf_params["ngram_range"] = (1, ng)

    vectorizer = TfidfVectorizer(**tfidf_params)
    X_train = vectorizer.fit_transform(train_df[TEXT_COLUMN])
    X_val = vectorizer.transform(val_df[TEXT_COLUMN])
    X_test = vectorizer.transform(test_df[TEXT_COLUMN])

    classifier, clf_params = _build_classifier(algorithm, custom_classifier_params)
    classifier.fit(X_train, train_df[LABEL_BINARY_COLUMN])

    positive_index = list(classifier.classes_).index(1)
    prob_val_raw = classifier.predict_proba(X_val)[:, positive_index]
    prob_test_raw = classifier.predict_proba(X_test)[:, positive_index]

    slope, intercept = fit_platt(prob_val_raw, val_df[LABEL_BINARY_COLUMN])
    prob_val = apply_platt(prob_val_raw, slope, intercept)
    prob_test = apply_platt(prob_test_raw, slope, intercept)

    best_threshold, best_f1_val = find_best_threshold(prob_val, val_df[LABEL_BINARY_COLUMN])
    test_metrics = compute_metrics(test_df[LABEL_BINARY_COLUMN], prob_test, best_threshold)

    reliability_bins = build_reliability_bins(
        prob_test, test_df[LABEL_BINARY_COLUMN].to_numpy(), RELIABILITY_BIN_COUNT
    )
    ece_after = expected_calibration_error(reliability_bins, len(test_df))
    brier_before = float(brier_score_loss(test_df[LABEL_BINARY_COLUMN], prob_test_raw))

    test_metrics["ece"] = round(float(ece_after), 4)
    test_metrics["brier_before"] = round(brier_before, 4)
    test_metrics["val_f1"] = round(float(best_f1_val), 4)
    test_metrics["platt_slope"] = round(float(slope), 6)
    test_metrics["platt_intercept"] = round(float(intercept), 6)
    test_metrics["n_features"] = int(X_train.shape[1])

    cursor = connection.cursor()
    try:
        version_tag = next_version_tag(cursor)
        MODEL_VERSIONS_DIR.mkdir(parents=True, exist_ok=True)
        artifact_file = MODEL_VERSIONS_DIR / f"{version_tag.lower()}_{algorithm}.pkl"

        bundle = {
            "vectorizer": vectorizer,
            "classifier": classifier,
            "threshold": round(float(best_threshold), 2),
            "platt_slope": float(slope),
            "platt_intercept": float(intercept),
            "version_tag": version_tag,
            "algorithm": algorithm,
        }
        raw_bytes = pickle.dumps(bundle)
        artifact_file.write_bytes(raw_bytes)
        artifact_sha = hashlib.sha256(raw_bytes).hexdigest()
        artifact_rel = _to_rel_path(artifact_file)

        config_payload = {
            "random_seed": RANDOM_SEED,
            "algorithm": algorithm,
            "tfidf": {
                **tfidf_params,
                "ngram_range": list(tfidf_params["ngram_range"]),
            },
            "classifier": clf_params,
            "rows_train": int(len(train_df)),
            "rows_val": int(len(val_df)),
            "rows_test": int(len(test_df)),
        }
        clean_note = str(note or "").strip()[:300] or MODEL_ALGORITHMS[algorithm]["description"]
        model_name = f"{algorithm}_tfidf_{version_tag.lower()}"

        if activate:
            cursor.execute("UPDATE model_runs SET is_active = FALSE WHERE is_active = TRUE")

        cursor.execute(
            """INSERT INTO model_runs
               (model_name, threshold, metrics, config, version_tag, algorithm,
                artifact_path, artifact_sha256, is_active, note)
               VALUES (%s, %s, %s::jsonb, %s::jsonb, %s, %s, %s, %s, %s, %s)
               RETURNING id, model_name, threshold, metrics, config, version_tag, algorithm,
                         artifact_path, artifact_sha256, is_active, note, created_at""",
            (
                model_name,
                round(float(best_threshold), 4),
                json.dumps(test_metrics, ensure_ascii=False),
                json.dumps(config_payload, ensure_ascii=False),
                version_tag,
                algorithm,
                artifact_rel,
                artifact_sha,
                bool(activate),
                clean_note,
            ),
        )
        row = cursor.fetchone()
        connection.commit()
        result = _serialize_model_row(row)
        result["elapsed_seconds"] = round(time.perf_counter() - started, 2)
        return result
    finally:
        cursor.close()


def verify_model_version(connection, version_tag: str) -> dict:
    """Kiểm tra toàn vẹn 2 lớp: SHA-256 file `.pkl` + chạy lại trên `test.csv` so khớp metrics DB."""
    started = time.perf_counter()
    info = get_model_version(connection, version_tag)
    if info is None:
        raise FileNotFoundError(f"Không tìm thấy phiên bản mô hình '{version_tag}'.")

    artifact_file = _resolve_artifact_path(info["artifact_path"])
    stored_sha = info["artifact_sha256"]
    if not artifact_file.is_file():
        return {
            "ok": False,
            "version_tag": info["version_tag"],
            "artifact_exists": False,
            "sha256_ok": False,
            "metrics_ok": False,
            "stored_sha256": stored_sha,
            "computed_sha256": "",
            "message": f"Thiếu file mô hình tại {info['artifact_path']}.",
            "elapsed_ms": round((time.perf_counter() - started) * 1000, 1),
        }

    computed_sha = sha256_file(artifact_file)
    sha256_ok = (not stored_sha) or (computed_sha == stored_sha)

    # Lớp 2: nạp model và chấm lại toàn bộ tập test.csv để đối chiếu metrics lưu trong DB.
    with open(artifact_file, "rb") as handle:
        bundle = pickle.load(handle)

    if not TEST_CSV_PATH.is_file():
        return {
            "ok": sha256_ok,
            "version_tag": info["version_tag"],
            "artifact_exists": True,
            "sha256_ok": sha256_ok,
            "metrics_ok": None,
            "stored_sha256": stored_sha,
            "computed_sha256": computed_sha,
            "message": (
                "Khớp SHA-256 file .pkl (bỏ qua re-test vì thiếu test.csv)."
                if sha256_ok
                else "Phát hiện file .pkl bị sửa đổi (SHA-256 không khớp)."
            ),
            "elapsed_ms": round((time.perf_counter() - started) * 1000, 1),
        }

    test_df = load_split(TEST_CSV_PATH)
    vectorizer = bundle["vectorizer"]
    classifier = bundle["classifier"]
    threshold = float(bundle["threshold"])
    slope = float(bundle.get("platt_slope", 1.0))
    intercept = float(bundle.get("platt_intercept", 0.0))

    X_test = vectorizer.transform(test_df[TEXT_COLUMN])
    positive_index = list(classifier.classes_).index(1)
    prob_raw = classifier.predict_proba(X_test)[:, positive_index]
    prob_cal = apply_platt(prob_raw, slope, intercept)
    computed_metrics = compute_metrics(test_df[LABEL_BINARY_COLUMN], prob_cal, threshold)

    stored_metrics = info.get("metrics") or {}
    diffs = {}
    metrics_ok = True
    for key in ("f1", "roc_auc", "pr_auc", "brier", "accuracy"):
        if key in stored_metrics and stored_metrics[key] is not None:
            stored_val = float(stored_metrics[key])
            comp_val = float(computed_metrics[key])
            delta = abs(stored_val - comp_val)
            diffs[key] = {
                "stored": round(stored_val, 4),
                "computed": round(comp_val, 4),
                "delta": round(delta, 6),
                "match": delta <= MODEL_VERIFY_METRIC_TOLERANCE,
            }
            if delta > MODEL_VERIFY_METRIC_TOLERANCE:
                metrics_ok = False

    overall_ok = sha256_ok and metrics_ok
    if overall_ok:
        msg = (
            f"{info['version_tag']} toàn vẹn 100%: khớp SHA-256 file .pkl và khớp toàn bộ chỉ số "
            f"test ({len(test_df):,} review · F1={computed_metrics['f1']:.4f}, ROC-AUC={computed_metrics['roc_auc']:.4f})."
        )
    elif not sha256_ok and not metrics_ok:
        msg = f"Cảnh báo nghiêm trọng trên {info['version_tag']}: cả SHA-256 file .pkl lẫn metrics trong DB đều sai lệch!"
    elif not sha256_ok:
        msg = f"Phát hiện file .pkl của {info['version_tag']} đã bị sửa đổi/tráo (SHA-256 không khớp DB)."
    else:
        msg = f"Phát hiện sai lệch chỉ số metrics của {info['version_tag']} trong PostgreSQL so với kết quả chấm lại trên test.csv."

    return {
        "ok": overall_ok,
        "version_tag": info["version_tag"],
        "artifact_exists": True,
        "sha256_ok": sha256_ok,
        "metrics_ok": metrics_ok,
        "stored_sha256": stored_sha,
        "computed_sha256": computed_sha,
        "stored_metrics": {k: stored_metrics.get(k) for k in ("f1", "roc_auc", "pr_auc", "brier", "accuracy")},
        "computed_metrics": {k: computed_metrics.get(k) for k in ("f1", "roc_auc", "pr_auc", "brier", "accuracy")},
        "diffs": diffs,
        "test_rows": int(len(test_df)),
        "elapsed_ms": round((time.perf_counter() - started) * 1000, 1),
        "message": msg,
    }


def seed_default_versions(connection) -> list[dict]:
    """Đảm bảo 3 phiên bản mẫu V1 (SGD), V2 (L-BFGS), V3 (ComplementNB) luôn sẵn sàng để so sánh."""
    ensure_model_registry_schema(connection)
    existing_algos = {m["algorithm"] for m in list_model_versions(connection)}
    created = []
    if "lbfgs_logistic" not in existing_algos:
        created.append(
            train_and_register_version(
                connection,
                algorithm="lbfgs_logistic",
                max_features=50_000,
                ngram_max=2,
                note="Logistic Regression L-BFGS (C=2.0) + TF-IDF + Platt Scaling.",
                activate=False,
            )
        )
    if "complement_nb" not in existing_algos:
        created.append(
            train_and_register_version(
                connection,
                algorithm="complement_nb",
                max_features=50_000,
                ngram_max=2,
                note="Complement Naive Bayes (alpha=0.5) + TF-IDF + Platt Scaling.",
                activate=False,
            )
        )
    return created


if __name__ == "__main__":
    import argparse
    import _bootstrap  # noqa: F401
    import db

    parser = argparse.ArgumentParser(description="Quản lý & kiểm tra toàn vẹn Model Registry (V1, V2, V3...).")
    parser.add_argument("--seed", action="store_true", help="Train sẵn V2 (L-BFGS) và V3 (ComplementNB) nếu chưa có.")
    parser.add_argument("--verify", action="store_true", help="Kiểm tra toàn vẹn 2 lớp (SHA-256 + Re-test) tất cả phiên bản.")
    args = parser.parse_args()

    conn = db.connect()
    try:
        ensure_model_registry_schema(conn)
        if args.seed:
            added = seed_default_versions(conn)
            for item in added:
                print(
                    f"[SEED] {item['version_tag']} ({item['algorithm_label']}) · "
                    f"F1={item['metrics'].get('f1')} · {item.get('elapsed_seconds')}s"
                )
        models = list_model_versions(conn)
        for item in models:
            flag = "ACTIVE" if item["is_active"] else "standby"
            print(
                f"  - {item['version_tag']} [{flag}] {item['algorithm_label']} | "
                f"F1={item['metrics'].get('f1')} | AUC={item['metrics'].get('roc_auc')} | "
                f"SHA256={item['artifact_sha256'][:12]}..."
            )
            if args.verify:
                rep = verify_model_version(conn, item["version_tag"])
                print(f"    VERIFY: ok={rep['ok']} | sha256={rep['sha256_ok']} | metrics={rep['metrics_ok']} | {rep['elapsed_ms']} ms")
    finally:
        conn.close()
