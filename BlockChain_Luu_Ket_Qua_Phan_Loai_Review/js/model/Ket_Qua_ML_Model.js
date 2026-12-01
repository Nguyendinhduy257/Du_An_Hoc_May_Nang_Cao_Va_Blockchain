// Model ML Results: đọc danh sách lô kết quả và chi tiết từng lô.
// GET /results/list -> [{ id, model_version, review_count, merkle_root, on_chain, created_at }]
// GET /results/:id  -> { id, model_version, merkle_root, on_chain, created_at,
//                        metrics?: { accuracy, precision, recall, f1 },
//                        reviews: [{ id, text, label, score }] }

import { api } from '../common/Goi_API.js';

export class KetQuaMLModel {
  async taiDanhSach() {
    return api.loKetQua();
  }

  async taiChiTiet(id) {
    return api.loKetQuaChiTiet(id);
  }
}
