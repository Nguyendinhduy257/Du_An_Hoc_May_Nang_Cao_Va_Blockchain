// Model Tổng quan: gọi api.tongQuan() lấy số liệu tổng hợp, cờ review, trạng thái chuỗi và batch gần đây.

import { api } from '../common/Goi_API.js';

export class TrangChinhModel {
  async taiTongQuan() {
    return api.tongQuan();
  }
}
