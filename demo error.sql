SELECT p.id AS pred_id, p.review_id, b.batch_key, p.fake_probability, b.merkle_root
FROM marketplace_predictions p
JOIN marketplace_prediction_batches b ON b.id = p.batch_id
WHERE b.leaf_version = 2 AND b.merkle_root IS NOT NULL
ORDER BY p.id DESC
LIMIT 10;

-- pred_id: 40432, review_id: 40432, batch_key: model-20261207055511-6dd6bc
UPDATE marketplace_predictions
SET fake_probability = 0.030851
WHERE id = 40432;