// Model Verify: đọc danh sách lô để chọn và gọi đối chiếu Merkle proof của một review.
// GET /verify/:batchId/:reviewId -> { verified, reason?, merkle_root, computed_root, on_chain,
//                                     leaf: { hash, index }, proof: [{ hash, position }] | [hash] }

import { api } from '../common/Goi_API.js';

export class XacMinhModel {
  async taiDanhSachLo() {
    return api.loKetQua();
  }

  async taiDanhSachDataset() {
    return api.tapDuLieu();
  }

  async xacMinh(batchId, reviewId) {
    return api.xacMinh(batchId, reviewId);
  }

  async timKiemHash(hash) {
    return api.timKiemHash(hash);
  }

  async taiTamperStatus() {
    return api.tamperStatus();
  }

  async taoTamper() {
    return api.taoTamper();
  }

  async khoiPhucTamper() {
    return api.khoiPhucTamper();
  }

  async suaDutGay(mode) {
    return api.suaDutGayProvenance(mode);
  }
}
