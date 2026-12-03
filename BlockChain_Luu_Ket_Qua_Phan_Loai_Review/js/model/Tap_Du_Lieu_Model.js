// Model Dataset: đọc phiên bản, tải CSV, thay bản copy và quét tính toàn vẹn.

import { api } from '../common/Goi_API.js';

export class TapDuLieuModel {
  async taiDanhSach() {
    return api.tapDuLieu();
  }

  async dangKy(file, version, note) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    if (version) formData.append('version', version);
    if (note) formData.append('note', note);
    return api.dangKyTapDuLieu(formData);
  }

  async thayBanCopy(datasetId, file) {
    const formData = new FormData();
    formData.append('file', file, file.name);
    return api.thayCopyDataset(datasetId, formData);
  }

  async quetTinhToanVen(datasetId = null) {
    return api.quetDataset(datasetId);
  }
}
