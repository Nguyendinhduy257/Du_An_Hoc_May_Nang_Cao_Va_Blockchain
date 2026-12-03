// Model Thông báo: đọc danh sách thông báo và đánh dấu đã đọc.
import { api } from '../common/Goi_API.js';

export class ThongBaoModel {
  async taiDanhSach() {
    return api.thongBao();
  }

  async danhDauDaDoc(id) {
    return api.docThongBao(id);
  }

  async taiSoSanhDataset(id, params) {
    return api.soSanhDataset(id, params);
  }

  async khoiPhucDataset(id, body) {
    return api.khoiPhucDataset(id, body);
  }

  async giuBanGocMoiDataset(id, body) {
    return api.giuBanGocMoiDataset(id, body);
  }
}
