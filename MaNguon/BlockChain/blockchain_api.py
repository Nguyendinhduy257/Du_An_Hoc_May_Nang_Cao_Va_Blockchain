"""PostgreSQL-backed API for the provenance and blockchain review UI."""

import hashlib
import json
from urllib.parse import parse_qs, unquote, urlsplit

import db
from config import RAW_CSV_PATH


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


def _events(cursor, review_id=None, limit=500):
    params = []
    where = ""
    if review_id is not None:
        where = "WHERE p.review_id=%s"
        params.append(review_id)
    params.append(limit)
    cursor.execute(
        f"""SELECT p.id,p.review_id,p.content_hash,p.previous_record_hash,p.record_hash,
                   p.event_type,p.payload_text,p.recorded_at,e.actor_id,u.display_name
            FROM marketplace_provenance p
            LEFT JOIN marketplace_review_events e ON e.id=p.event_id
            LEFT JOIN marketplace_users u ON u.id=e.actor_id
            {where} ORDER BY p.id DESC LIMIT %s""",
        params,
    )
    return [dict(id=int(r[0]), review_id=r[1], hash=r[2].strip(),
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


def _results(cursor, model_version=None):
    where = "WHERE p.model_version=%s" if model_version is not None else ""
    params = (model_version,) if model_version is not None else ()
    cursor.execute(
        f"""SELECT p.model_version,count(*),min(p.predicted_at)
            FROM marketplace_predictions p {where}
            GROUP BY p.model_version ORDER BY min(p.predicted_at) DESC""",
        params,
    )
    batches = []
    for version, count, created_at in cursor.fetchall():
        cursor.execute("""SELECT r.id,r.content,p.predicted_label,p.fake_probability,r.normalized_hash
                         FROM marketplace_predictions p JOIN marketplace_reviews r ON r.id=p.review_id
                         WHERE p.model_version=%s ORDER BY p.id""", (version,))
        rows = cursor.fetchall()
        root = _merkle_root([str(row[4]).strip() for row in rows])
        batches.append(dict(id=version, model_version=version, review_count=int(count),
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
        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE source='csv'")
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
        cursor.execute("""SELECT count(DISTINCT model_version),count(*) FROM marketplace_predictions""")
        batches, predicted_reviews = cursor.fetchone()
        cursor.execute("SELECT count(*) FROM blockchain_collections")
        collections = cursor.fetchone()[0]
        cursor.execute("SELECT count(*) FROM marketplace_provenance")
        provenance = cursor.fetchone()[0]
        cursor.execute("""SELECT coalesce(p.category,'Khác'),count(*)
                          FROM marketplace_reviews r LEFT JOIN marketplace_products p ON p.id=r.product_id
                          WHERE r.ml_status='processed_suspected_fake' AND r.removed_at IS NULL
                          GROUP BY p.category ORDER BY count(*) DESC LIMIT 8""")
        flags = [dict(category=r[0], n=int(r[1])) for r in cursor.fetchall()]
        events = _events(cursor, limit=8)
        cursor.execute("SELECT count(*) FROM marketplace_reviews WHERE removed_at IS NULL")
        reviews = cursor.fetchone()[0]
        return dict(batches=int(batches), reviews=int(reviews), predicted_reviews=int(predicted_reviews),
                    collections=int(collections), provenance=int(provenance), co=flags,
                    chuoi=dict(connected=False, chain_id=None, blockNumber=None,
                               contractAddress=None, note="Đang xác minh bằng PostgreSQL; chưa cấu hình Ethereum node."),
                    gan_day=_results(cursor)[:5], recent=events)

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
        ref_id=str(data.get("ref_id", "")).strip(); digest=str(data.get("hash_value", "")).strip()
        if not ref_id or not digest:
            raise ValueError("Mã tham chiếu và hash value là bắt buộc")
        cursor.execute("""INSERT INTO blockchain_collection_entries(collection_id,kind,ref_id,title,hash_value,note)
                          SELECT id,%s,%s,%s,%s,%s FROM blockchain_collections WHERE id=%s RETURNING id""",
                       (data.get("kind") or "review",ref_id,data.get("title"),digest,data.get("note"),int(parts[1])))
        row=cursor.fetchone()
        if not row:
            return dict(error="Không tìm thấy collection"),404
        return dict(id=int(row[0]),created=True),201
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
        review_id=int(parts[2])
        cursor.execute("SELECT id FROM marketplace_reviews WHERE id=%s AND removed_at IS NULL",(review_id,))
        exists=cursor.fetchone() is not None
        valid,checked=_verify_registry(cursor)
        events=_events(cursor,review_id=review_id,limit=500)
        return dict(valid=bool(valid and exists and events),review_exists=exists,
                    review_id=review_id,batch_id=parts[1],records_checked=checked,
                    events=list(reversed(events)),message=("Chuỗi hash hợp lệ" if valid and exists and events else "Không tìm thấy review hoặc chuỗi hash không hợp lệ"))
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
