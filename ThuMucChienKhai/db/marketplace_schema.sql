-- Dedicated tables for the simulated marketplace. Existing project tables are untouched.
CREATE TABLE IF NOT EXISTS marketplace_users (
    id BIGSERIAL PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'customer', 'owner', 'auditor', 'verifier')),
    account_kind TEXT NOT NULL DEFAULT 'sample' CHECK (account_kind IN ('sample', 'human', 'simulated', 'dataset')),
    wallet_address TEXT,
    identity_hash CHAR(64),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE marketplace_users ADD COLUMN IF NOT EXISTS wallet_address TEXT;
ALTER TABLE marketplace_users ADD COLUMN IF NOT EXISTS identity_hash CHAR(64);
ALTER TABLE marketplace_users ADD COLUMN IF NOT EXISTS secret_key_hash TEXT;
ALTER TABLE marketplace_users DROP CONSTRAINT IF EXISTS marketplace_users_role_check;
ALTER TABLE marketplace_users ADD CONSTRAINT marketplace_users_role_check CHECK (role IN ('admin', 'customer', 'owner', 'auditor', 'verifier'));

CREATE TABLE IF NOT EXISTS marketplace_products (
    id BIGSERIAL PRIMARY KEY,
    seller_id BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    shop_code TEXT,
    shop_name TEXT NOT NULL DEFAULT 'TrustReview Official Store',
    shop_wallet TEXT,
    shop_hash CHAR(64),
    category TEXT NOT NULL DEFAULT 'Sản phẩm tổng hợp',
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT 'Thông tin sản phẩm đang được hoàn thiện.',
    price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    image_url TEXT NOT NULL DEFAULT '/marketplace/assets/no-image.png',
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'hidden', 'deleted')),
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS shop_code TEXT;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS shop_name TEXT NOT NULL DEFAULT 'TrustReview Official Store';
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS shop_wallet TEXT;
ALTER TABLE marketplace_products ADD COLUMN IF NOT EXISTS shop_hash CHAR(64);

CREATE TABLE IF NOT EXISTS marketplace_orders (
    id BIGSERIAL PRIMARY KEY,
    buyer_id BIGINT NOT NULL REFERENCES marketplace_users(id),
    status TEXT NOT NULL DEFAULT 'placed' CHECK (status IN ('placed', 'shipped', 'delivered', 'cancelled')),
    total_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    placed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS marketplace_order_items (
    id BIGSERIAL PRIMARY KEY,
    order_id BIGINT NOT NULL REFERENCES marketplace_orders(id) ON DELETE CASCADE,
    product_id BIGINT REFERENCES marketplace_products(id) ON DELETE SET NULL,
    product_name_snapshot TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0)
);

CREATE TABLE IF NOT EXISTS marketplace_reviews (
    id BIGSERIAL PRIMARY KEY,
    product_id BIGINT REFERENCES marketplace_products(id) ON DELETE SET NULL,
    user_id BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    order_item_id BIGINT REFERENCES marketplace_order_items(id) ON DELETE SET NULL,
    source TEXT NOT NULL CHECK (source IN ('csv', 'user', 'simulation')),
    source_row INTEGER,
    content TEXT NOT NULL,
    normalized_hash CHAR(64) NOT NULL,
    rating SMALLINT NOT NULL DEFAULT 5 CHECK (rating BETWEEN 1 AND 5),
    source_label TEXT,
    verification_status TEXT NOT NULL DEFAULT 'dataset_import' CHECK (verification_status IN ('dataset_import', 'pending', 'verified_purchase', 'unverified')),
    ml_status TEXT NOT NULL DEFAULT 'not_processed' CHECK (ml_status IN ('not_processed', 'processed_real', 'processed_suspected_fake', 'error')),
    ml_probability NUMERIC(7,6),
    model_version TEXT,
    ml_category TEXT,
    ml_category_basis TEXT,
    ml_flags JSONB,
    ml_reason_codes JSONB,
    ml_is_useful BOOLEAN,
    moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
    moderated_by BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    moderated_at TIMESTAMPTZ,
    moderation_note TEXT,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    removed_at TIMESTAMPTZ,
    removed_reason TEXT,
    UNIQUE(source, source_row)
);

-- Cột thêm cho database đã tồn tại: chỉ bổ sung, không đổi/xóa cột cũ.
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_category TEXT;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_proposed_category TEXT;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_category_basis TEXT;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_flags JSONB;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_reason_codes JSONB;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_is_useful BOOLEAN;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS ml_scanned_at TIMESTAMPTZ;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'pending';
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS moderated_by BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS moderated_at TIMESTAMPTZ;
ALTER TABLE marketplace_reviews ADD COLUMN IF NOT EXISTS moderation_note TEXT;

CREATE TABLE IF NOT EXISTS marketplace_review_events (
    id BIGSERIAL PRIMARY KEY,
    review_id BIGINT REFERENCES marketplace_reviews(id) ON DELETE SET NULL,
    product_id BIGINT REFERENCES marketplace_products(id) ON DELETE SET NULL,
    actor_id BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    old_status TEXT,
    new_status TEXT,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS marketplace_provenance (
    id BIGSERIAL PRIMARY KEY,
    review_id BIGINT REFERENCES marketplace_reviews(id) ON DELETE SET NULL,
    event_id BIGINT REFERENCES marketplace_review_events(id) ON DELETE SET NULL,
    content_hash CHAR(64) NOT NULL,
    previous_record_hash CHAR(64),
    record_hash CHAR(64) NOT NULL UNIQUE,
    event_type TEXT NOT NULL,
    payload_text TEXT NOT NULL DEFAULT '',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE marketplace_provenance
    ADD COLUMN IF NOT EXISTS payload_text TEXT NOT NULL DEFAULT '';
ALTER TABLE marketplace_provenance
    ADD COLUMN IF NOT EXISTS sealed_payload_text TEXT;

CREATE TABLE IF NOT EXISTS marketplace_prediction_batches (
    id BIGSERIAL PRIMARY KEY,
    batch_key TEXT NOT NULL UNIQUE,
    source_file TEXT,
    file_sha256 CHAR(64),
    model_version TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'model' CHECK (source IN ('model', 'csv', 'legacy')),
    review_count INTEGER NOT NULL DEFAULT 0 CHECK (review_count >= 0),
    leaf_version SMALLINT NOT NULL DEFAULT 1,
    merkle_root CHAR(64),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE marketplace_prediction_batches ADD COLUMN IF NOT EXISTS leaf_version SMALLINT NOT NULL DEFAULT 1;
ALTER TABLE marketplace_prediction_batches ADD COLUMN IF NOT EXISTS merkle_root CHAR(64);
ALTER TABLE marketplace_prediction_batches ADD COLUMN IF NOT EXISTS sealed_snapshot JSONB;

CREATE TABLE IF NOT EXISTS marketplace_predictions (
    id BIGSERIAL PRIMARY KEY,
    review_id BIGINT NOT NULL REFERENCES marketplace_reviews(id) ON DELETE CASCADE,
    batch_id BIGINT REFERENCES marketplace_prediction_batches(id) ON DELETE SET NULL,
    model_version TEXT NOT NULL DEFAULT 'baseline_lr_tfidf',
    predicted_label SMALLINT CHECK (predicted_label IN (0,1)),
    fake_probability NUMERIC(7,6),
    status TEXT NOT NULL DEFAULT 'processed',
    predicted_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE marketplace_predictions
    ADD COLUMN IF NOT EXISTS batch_id BIGINT REFERENCES marketplace_prediction_batches(id) ON DELETE SET NULL;

INSERT INTO marketplace_prediction_batches(batch_key,source_file,model_version,source,review_count)
SELECT 'legacy-' || p.model_version,NULL,p.model_version,'legacy',count(*)
FROM marketplace_predictions p
WHERE p.batch_id IS NULL
GROUP BY p.model_version
ON CONFLICT(batch_key) DO NOTHING;

UPDATE marketplace_predictions p
SET batch_id=b.id
FROM marketplace_prediction_batches b
WHERE p.batch_id IS NULL AND b.batch_key='legacy-' || p.model_version;

UPDATE marketplace_prediction_batches b
SET review_count=(SELECT count(*) FROM marketplace_predictions p WHERE p.batch_id=b.id);

CREATE TABLE IF NOT EXISTS marketplace_complaints (
    id BIGSERIAL PRIMARY KEY,
    review_id BIGINT REFERENCES marketplace_reviews(id) ON DELETE SET NULL,
    submitted_by BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    reason TEXT NOT NULL,
    content_snapshot TEXT NOT NULL,
    review_hash CHAR(64) NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','reviewing','resolved','dismissed')),
    resolution_note TEXT,
    resolved_by BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
);
ALTER TABLE marketplace_complaints ADD COLUMN IF NOT EXISTS resolution_note TEXT;
ALTER TABLE marketplace_complaints ADD COLUMN IF NOT EXISTS resolved_by BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS marketplace_favorites (
    user_id BIGINT NOT NULL REFERENCES marketplace_users(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES marketplace_products(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id, product_id)
);

CREATE TABLE IF NOT EXISTS marketplace_notifications (
    id BIGSERIAL PRIMARY KEY,
    event_type TEXT NOT NULL,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    entity_type TEXT,
    entity_id BIGINT,
    is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Trạng thái Lưu/Ẩn của từng Admin cho Notification Orbit (đồng bộ qua database).
CREATE TABLE IF NOT EXISTS marketplace_notification_state (
    notification_id BIGINT NOT NULL REFERENCES marketplace_notifications(id) ON DELETE CASCADE,
    admin_id BIGINT NOT NULL REFERENCES marketplace_users(id) ON DELETE CASCADE,
    saved BOOLEAN NOT NULL DEFAULT FALSE,
    hidden BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (notification_id, admin_id)
);

DROP TABLE IF EXISTS marketplace_simulation_state CASCADE;

CREATE TABLE IF NOT EXISTS marketplace_system_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL DEFAULT '',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE marketplace_reviews
    ADD COLUMN IF NOT EXISTS scan_batch_id BIGINT REFERENCES marketplace_prediction_batches(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS blockchain_collections (
    id BIGSERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    purpose TEXT,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS blockchain_collection_entries (
    id BIGSERIAL PRIMARY KEY,
    collection_id BIGINT NOT NULL REFERENCES blockchain_collections(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'review',
    ref_id TEXT NOT NULL,
    title TEXT,
    hash_value TEXT NOT NULL,
    note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(collection_id, kind, ref_id)
);

CREATE TABLE IF NOT EXISTS blockchain_datasets (
    id BIGSERIAL PRIMARY KEY,
    version TEXT NOT NULL UNIQUE,
    root TEXT NOT NULL,
    row_count BIGINT NOT NULL DEFAULT 0,
    on_chain BOOLEAN NOT NULL DEFAULT FALSE,
    note TEXT,
    parent_dataset_id BIGINT REFERENCES blockchain_datasets(id) ON DELETE SET NULL,
    parent_root TEXT,
    registered_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS blockchain_dataset_integrity (
    dataset_id BIGINT PRIMARY KEY REFERENCES blockchain_datasets(id) ON DELETE CASCADE,
    original_filename TEXT NOT NULL,
    original_relpath TEXT NOT NULL,
    copy_relpath TEXT NOT NULL,
    expected_sha256 CHAR(64) NOT NULL,
    integrity_status TEXT NOT NULL DEFAULT 'intact',
    last_scanned_at TIMESTAMPTZ,
    last_changed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS blockchain_governance_proposals (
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
);

CREATE TABLE IF NOT EXISTS blockchain_governance_votes (
    id BIGSERIAL PRIMARY KEY,
    proposal_id BIGINT NOT NULL REFERENCES blockchain_governance_proposals(id) ON DELETE CASCADE,
    voter_user_id BIGINT REFERENCES marketplace_users(id) ON DELETE SET NULL,
    voter_role TEXT NOT NULL CHECK (voter_role IN ('admin', 'owner', 'auditor', 'verifier')),
    vote TEXT NOT NULL CHECK (vote IN ('approve', 'reject')),
    vote_signature CHAR(64),
    note TEXT,
    voted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE(proposal_id, voter_role)
);
ALTER TABLE blockchain_governance_votes ADD COLUMN IF NOT EXISTS vote_signature CHAR(64);

CREATE INDEX IF NOT EXISTS marketplace_products_active_idx ON marketplace_products(status, category);
CREATE INDEX IF NOT EXISTS marketplace_reviews_active_idx ON marketplace_reviews(registered_at DESC) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS marketplace_reviews_ml_pending_idx ON marketplace_reviews(moderation_status, ml_status, product_id) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS marketplace_reviews_product_approved_idx ON marketplace_reviews(product_id, moderation_status, ml_category, rating) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS marketplace_reviews_user_idx ON marketplace_reviews(user_id, registered_at DESC) WHERE removed_at IS NULL;
CREATE INDEX IF NOT EXISTS marketplace_reviews_hash_idx ON marketplace_reviews(normalized_hash, registered_at);
CREATE INDEX IF NOT EXISTS marketplace_review_events_time_idx ON marketplace_review_events(occurred_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_provenance_review_idx ON marketplace_provenance(review_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_predictions_batch_idx ON marketplace_predictions(batch_id, id);
CREATE INDEX IF NOT EXISTS marketplace_predictions_review_idx ON marketplace_predictions(review_id);
CREATE INDEX IF NOT EXISTS marketplace_reviews_scan_batch_idx ON marketplace_reviews(scan_batch_id);
CREATE INDEX IF NOT EXISTS marketplace_reviews_unscanned_idx ON marketplace_reviews(id) WHERE removed_at IS NULL AND ml_status = 'not_processed';
CREATE INDEX IF NOT EXISTS marketplace_review_events_review_idx ON marketplace_review_events(review_id);
CREATE INDEX IF NOT EXISTS marketplace_complaints_review_idx ON marketplace_complaints(review_id);
CREATE INDEX IF NOT EXISTS marketplace_provenance_event_idx ON marketplace_provenance(event_id);
CREATE INDEX IF NOT EXISTS marketplace_notifications_unread_idx ON marketplace_notifications(is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS marketplace_orders_buyer_idx ON marketplace_orders(buyer_id, placed_at DESC);
