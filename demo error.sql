SELECT p.id AS pred_id, p.review_id, b.batch_key, p.fake_probability, b.merkle_root
FROM marketplace_predictions p
JOIN marketplace_prediction_batches b ON b.id = p.batch_id
WHERE b.leaf_version = 2 AND b.merkle_root IS NOT NULL
ORDER BY p.id DESC
LIMIT 10;

-- sửa lén 1 trường dữ liệu trong 5 trường
UPDATE marketplace_predictions
SET fake_probability = 0.030852
WHERE id = 40432;

--Kiểm tra tính năng kiểm tra sự toàn vẹn của các lô khi chạy ngầm
UPDATE marketplace_provenance
SET payload_text = payload_text || ' [SUA_LEN_DB]'
WHERE id = 40432;

-- Chạy trước khi Demo
UPDATE marketplace_provenance
SET sealed_payload_text = payload_text
WHERE sealed_payload_text IS NULL;

select * from marketplace_provenance
limit 10

-- Hash leaf lưu 
SELECT
    p.id AS pred_id,
    r.id AS review_id,
    b.batch_key,
    b.leaf_version,
    -- 5 trường đầu vào của lá leaf v2
    trim(r.normalized_hash) AS normalized_hash,
    r.ml_category,
    p.predicted_label,
    to_char(coalesce(p.fake_probability, 0)::numeric, 'FM0.000000') AS fake_probability,
    p.model_version,
    -- Chuỗi gốc trước khi băm (v2|normalized_hash|ml_category|predicted_label|prob|model)
    (
      'v2|' || lower(trim(coalesce(r.normalized_hash, ''))) || '|' ||
      coalesce(r.ml_category, '') || '|' ||
      coalesce(p.predicted_label, 0)::text || '|' ||
      to_char(coalesce(p.fake_probability, 0)::numeric, 'FM0.000000') || '|' ||
      coalesce(p.model_version, '')
    ) AS leaf_payload_v2,
    -- Mã vân tay lá leaf v2 (SHA-256) tính trực tiếp ngay trong PostgreSQL
    encode(
      sha256(
        convert_to(
          'v2|' || lower(trim(coalesce(r.normalized_hash, ''))) || '|' ||
          coalesce(r.ml_category, '') || '|' ||
          coalesce(p.predicted_label, 0)::text || '|' ||
          to_char(coalesce(p.fake_probability, 0)::numeric, 'FM0.000000') || '|' ||
          coalesce(p.model_version, ''),
          'UTF8'
        )
      ),
      'hex'
    ) AS leaf_hash_v2,
    b.merkle_root
FROM marketplace_predictions p
JOIN marketplace_reviews r ON r.id = p.review_id
JOIN marketplace_prediction_batches b ON b.id = p.batch_id
WHERE b.leaf_version = 2
  AND b.merkle_root IS NOT NULL
  AND r.removed_at IS NULL
ORDER BY p.id DESC
LIMIT 50;