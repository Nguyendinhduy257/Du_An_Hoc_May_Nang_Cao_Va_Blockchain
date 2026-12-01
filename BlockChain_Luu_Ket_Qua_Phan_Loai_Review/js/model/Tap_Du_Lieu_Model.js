// Model Dataset: đọc và đăng ký phiên bản dataset.
// GET  /dataset/list    -> [{ id, version, root, row_count, on_chain, registered_at, note }]
// POST /dataset/register { version, root, row_count, note } -> bản ghi vừa tạo

import { api } from '../common/Goi_API.js';

export class TapDuLieuModel {
  async taiDanhSach() {
    return api.tapDuLieu();
  }

  async dangKy(body) {
    return api.dangKyTapDuLieu(body);
  }
}
