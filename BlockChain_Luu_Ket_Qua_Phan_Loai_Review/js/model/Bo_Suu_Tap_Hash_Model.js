// Model Hash Collections: đọc danh sách collection, đọc mục lục hash, tạo/xóa collection và thẻ hash.

import { api } from '../common/Goi_API.js';

export class BoSuuTapHashModel {
  async taiDanhSach() {
    return api.boSuuTap();
  }

  async taiMucLuc(id) {
    return api.mucLuc(id);
  }

  async taoCollection(body) {
    return api.taoBoSuuTap(body);
  }

  async suaCollection(id, body) {
    return api.suaBoSuuTap(id, body);
  }

  async xoaCollection(id) {
    return api.xoaBoSuuTap(id);
  }

  async themMucLuc(id, body) {
    return api.themMucLuc(id, body);
  }

  async suaMucLuc(id, body) {
    return api.suaMucLuc(id, body);
  }

  async xoaMucLuc(id) {
    return api.xoaMucLuc(id);
  }
}
