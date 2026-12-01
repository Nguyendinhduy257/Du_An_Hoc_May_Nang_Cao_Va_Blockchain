// Model Provenance: đọc danh sách sự kiện nguồn gốc và chuỗi sự kiện của một review.
// GET /provenance/list        -> [{ id, review_id, batch_id, action, actor, hash, prev_hash, created_at, on_chain }]
// GET /provenance/:reviewId   -> [{ ... }] hoặc { review_id, events: [{ ... }] }

import { api } from '../common/Goi_API.js';

export class NguonGocModel {
  async taiDanhSach() {
    return api.nguonGoc();
  }

  async taiChuoi(reviewId) {
    return api.nguonGocChiTiet(reviewId);
  }
}
