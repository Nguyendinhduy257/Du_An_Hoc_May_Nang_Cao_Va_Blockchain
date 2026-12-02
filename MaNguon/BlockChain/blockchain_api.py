"""PostgreSQL-backed API for the provenance and blockchain review UI."""

import hashlib
import json
from datetime import datetime, timezone
from urllib.parse import parse_qs, unquote, urlsplit

import db
from config import RAW_CSV_PATH

TAMPER_BACKUP = {}


def _reply(handler, status, payload):
    body = json.dumps(payload, ensure_ascii=False, default=str).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json; charset=utf-8")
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


def _merkle_root(leaves):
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
    """Tính Merkle proof mô phỏng cho lá tại index. Trả (root, proof, leaf_hash)."""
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
        proof.append({"hash": level[sibling_idx].hex(), "position": position})
        next_level = []
        for i in range(0, len(level), 2):
            next_level.append(hashlib.sha256(level[i] + level[i + 1]).digest())
        level = next_level
        idx //= 2
    return level[0].hex(), proof, leaf_hash


def _events(cursor, review_id=None, limit=500):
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


def _verify_registry(cursor):
    cursor.execute("""SELECT content_hash,previous_record_hash,record_hash,event_type,payload_text
                      FROM marketplace_provenance ORDER BY id""")
    previous = None
    checked = 0
    for digest, stored_previous, record_hash, event_type, payload in cursor.fetchall():
        digest = digest.strip()
        record_hash = record_hash.strip()
        expected = hashlib.sha256(str(payload).encode("utf-8")).hexdigest()
        if expected != record_hash:
            return False, checked + 1
        if event_type == "csv_import":
            if stored_previous is not None:
                return False, checked + 1
        elif (stored_previous.strip() if stored_previous else None) != previous:
            return False, checked + 1
        previous = record_hash
        checked += 1
    return True, checked


def _results(cursor, batch_key=None):
    where = "WHERE b.batch_key=%s" if batch_key is not None else ""
    params = (batch_key,) if batch_key is not None else ()
    cursor.execute(
        f"""SELECT b.id,b.batch_key,b.source_file,b.model_version,b.source,
                   count(p.id),b.created_at
            FROM marketplace_prediction_batches b
            LEFT JOIN marketplace_predictions p ON p.batch_id=b.id
            {where}
            GROUP BY b.id ORDER BY b.created_at DESC""",
        params,
    )
    batches = []
    for batch_id, key, source_file, version, source, count, created_at in cursor.fetchall():
        cursor.execute("""SELECT r.id,r.content,p.predicted_label,p.fake_probability,r.normalized_hash
                         FROM marketplace_predictions p JOIN marketplace_reviews r ON r.id=p.review_id
                         WHERE p.batch_id=%s ORDER BY p.id""", (batch_id,))
        rows = cursor.fetchall()
        root = _merkle_root([str(row[4]).strip() for row in rows])
        batches.append(dict(id=key, batch_id=key, source_file=source_file, source=source,
                            model_version=version, review_count=int(count),
                            merkle_root=root, on_chain=False, created_at=created_at,
                            reviews=[dict(id=int(row[0]), text=row[1], label=row[2],
                                          score=float(row[3]) if row[3] is not None else None,
                                          hash=str(row[4]).strip()) for row in rows]))
    return batches


def seed_source_dataset(connection):
    """Register the imported source CSV by its actual file hash, once."""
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


def _dispatch(cursor, method, path, query, data):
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
                    gan_day=_results(cursor)[:5], recent=events)

    if method == "GET" and path == "/overview/details":
        detail_type = (query.get("type") or [""])[0]
        offset = max(0, int((query.get("offset") or [0])[0]))
        limit = min(100, max(1, int((query.get("limit") or [10])[0])))
        category = (query.get("category") or [None])[0]
        batch_key = (query.get("batch_id") or [None])[0]
        if detail_type == "batches":
            cursor.execute("SELECT count(*) FROM marketplace_prediction_batches")
            total = int(cursor.fetchone()[0])
            cursor.execute("SELECT batch_key,source_file,model_version,source,review_count,created_at FROM marketplace_prediction_batches ORDER BY created_at DESC LIMIT %s OFFSET %s", (limit,offset))
            rows = [dict(id=r[0],product_name=r[1] or r[3],category="Batch",rating=0,author=r[2],content=f"{r[4]} review đã phân loại",ml_status=r[3],registered_at=r[5]) for r in cursor.fetchall()]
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
        return dict(connected=False, registry_valid=valid, chain_id="PostgreSQL",
                    blockNumber=checked, contractAddress=None, verified_records=checked,
                    note="Chưa cấu hình Ethereum/Hardhat; dữ liệu hiện được kiểm chứng bằng hash-chain trong PostgreSQL.",
                    events=list(reversed(events)))

    if method == "GET" and path == "/collections":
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
        cursor.execute("""INSERT INTO blockchain_collection_entries(collection_id,kind,ref_id,title,hash_value,note)
                          SELECT id,%s,%s,%s,%s,%s FROM blockchain_collections WHERE id=%s RETURNING id""",
                       (kind, ref_id, title, digest, note, int(parts[1])))
        row=cursor.fetchone()
        if not row:
            return dict(error="Không tìm thấy collection"),404
        return dict(id=int(row[0]),created=True,hash_value=digest),201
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
               WHERE id=%s RETURNING id""",
            (kind, ref_id, title, digest, note, entry_id),
        )
        if not cursor.fetchone():
            return dict(error="Không tìm thấy hash entry"), 404
        return dict(updated=True, hash_value=digest)

    if len(parts) == 3 and parts[:2] == ["collections", "entries"] and method == "DELETE":
        cursor.execute("DELETE FROM blockchain_collection_entries WHERE id=%s RETURNING id",(int(parts[2]),))
        if not cursor.fetchone():
            return dict(error="Không tìm thấy hash entry"),404
        return dict(deleted=True)

    if method == "GET" and path == "/dataset/list":
        cursor.execute("SELECT id,version,root,row_count,on_chain,note,registered_at FROM blockchain_datasets ORDER BY registered_at DESC")
        return [dict(id=int(r[0]),version=r[1],root=r[2],row_count=int(r[3]),on_chain=bool(r[4]),note=r[5],registered_at=r[6])
                for r in cursor.fetchall()]
    if method == "POST" and path == "/dataset/register":
        version=str(data.get("version", "")).strip()[:120]; root=str(data.get("root", "")).strip()
        if not version or not root:
            raise ValueError("Phiên bản và root hash là bắt buộc")
        cursor.execute("""INSERT INTO blockchain_datasets(version,root,row_count,note)
                          VALUES (%s,%s,%s,%s) RETURNING id""",
                       (version,root,max(0,int(data.get("row_count") or 0)),data.get("note")))
        return dict(id=int(cursor.fetchone()[0]),registered=True,on_chain=False),201

    if method == "GET" and path == "/results/list":
        return _results(cursor)
    if method == "GET" and len(parts) == 2 and parts[0] == "results":
        versions = _results(cursor, parts[1])
        return versions[0] if versions else None

    if method == "GET" and path == "/provenance/list":
        return _events(cursor, limit=500)
    if method == "GET" and len(parts) == 2 and parts[0] == "provenance":
        return _events(cursor, review_id=int(parts[1]), limit=500)

    if method == "GET" and len(parts) == 3 and parts[0] == "verify":
        batch_id = parts[1]
        review_id = int(parts[2])
        cursor.execute(
            "SELECT id, normalized_hash FROM marketplace_reviews WHERE id=%s AND removed_at IS NULL",
            (review_id,),
        )
        review_row = cursor.fetchone()
        exists = review_row is not None
        hash_chain_valid, checked = _verify_registry(cursor)
        events = _events(cursor, review_id=review_id, limit=500)

        cursor.execute(
            """SELECT r.id, r.normalized_hash
               FROM marketplace_predictions p
               JOIN marketplace_reviews r ON r.id = p.review_id
               JOIN marketplace_prediction_batches b ON b.id=p.batch_id
               WHERE b.batch_key = %s AND r.removed_at IS NULL
               ORDER BY p.id""",
            (batch_id,),
        )
        batch_rows = cursor.fetchall()
        leaves = [str(row[1]).strip() for row in batch_rows]
        review_ids = [int(row[0]) for row in batch_rows]
        stored_root = _merkle_root(leaves)

        proof = []
        leaf_hash = None
        leaf_index = None
        computed_root = None
        in_batch = exists and review_id in review_ids
        if in_batch:
            leaf_index = review_ids.index(review_id)
            computed_root, proof, leaf_hash = _merkle_proof(leaves, leaf_index)

        merkle_valid = bool(in_batch and stored_root and computed_root == stored_root)
        verified = bool(exists and in_batch and merkle_valid and hash_chain_valid)
        if not exists:
            reason = "Không tìm thấy review hoặc review đã bị xóa."
        elif not in_batch:
            reason = "Review không thuộc lô/batch này."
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
            review_id=review_id,
            batch_id=batch_id,
            records_checked=checked,
            hash_chain_valid=hash_chain_valid,
            merkle_valid=merkle_valid,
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
        return {
            "tampered": bool(active),
            "record_id": active.get("id") if active else None,
            "message": "Đang có sai lệch demo trong sổ hash." if active else "Sổ hash đang ở trạng thái bình thường.",
        }

    if method == "POST" and path == "/demo/tamper":
        if TAMPER_BACKUP.get("active"):
            active = TAMPER_BACKUP["active"]
            return {
                "tampered": True,
                "record_id": active["id"],
                "message": f"Đã có sai lệch demo ở bản ghi provenance #{active['id']}. Hãy khôi phục trước khi tạo sai lệch mới.",
            }
        cursor.execute(
            """SELECT id, payload_text, record_hash
               FROM marketplace_provenance
               ORDER BY id DESC
               LIMIT 1"""
        )
        row = cursor.fetchone()
        if not row:
            raise ValueError("Chưa có bản ghi provenance để tạo demo sai lệch.")
        record_id, payload_text, record_hash = int(row[0]), str(row[1]), str(row[2]).strip()
        tampered_payload = payload_text + " [TAMPERED_DEMO]"
        cursor.execute(
            "UPDATE marketplace_provenance SET payload_text=%s WHERE id=%s",
            (tampered_payload, record_id),
        )
        TAMPER_BACKUP["active"] = {
            "id": record_id,
            "payload_text": payload_text,
            "record_hash": record_hash,
        }
        return {
            "tampered": True,
            "record_id": record_id,
            "message": f"Đã tạo sai lệch demo tại provenance #{record_id}. Bấm Xác minh để thấy hệ thống phát hiện dữ liệu bị thay đổi.",
        }

    if method == "POST" and path == "/demo/restore":
        active = TAMPER_BACKUP.get("active")
        if not active:
            return {"tampered": False, "message": "Không có sai lệch demo nào cần khôi phục."}
        cursor.execute(
            "UPDATE marketplace_provenance SET payload_text=%s WHERE id=%s",
            (active["payload_text"], active["id"]),
        )
        TAMPER_BACKUP.pop("active", None)
        return {
            "tampered": False,
            "record_id": active["id"],
            "message": f"Đã khôi phục bản ghi provenance #{active['id']} về trạng thái ban đầu.",
        }
    return None


def handle_request(handler, method):
    parsed=urlsplit(handler.path)
    prefix="/api/blockchain"
    if not parsed.path.startswith(prefix + "/"):
        return False
    path=parsed.path[len(prefix):]
    connection=None
    try:
        connection=db.connect(); cursor=connection.cursor()
        data=_body(handler) if method in ("POST","PATCH","PUT") else {}
        result=_dispatch(cursor,method,path,parse_qs(parsed.query),data)
        status=200
        if isinstance(result,tuple): result,status=result
        if status < 400: connection.commit()
        else: connection.rollback()
        if result is None:
            _reply(handler,404,{"error":"Không tìm thấy API blockchain"})
        else:
            _reply(handler,status,result)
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
