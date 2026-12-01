// Controller Verifier tổng quan: nạp dữ liệu demo rồi render, không có sự kiện nghiệp vụ.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { NguoiXacThucView } from '../view/Nguoi_Xac_Thuc_View.js';

export class NguoiXacThucController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new NguoiXacThucView();
  }

  async init() {
    try {
      const duLieu = await this.model.taiCaHai();
      this.view.render({ duLieu });
    } catch (loi) {
      this.view.render({ loi: loi.message });
    }
  }
}
