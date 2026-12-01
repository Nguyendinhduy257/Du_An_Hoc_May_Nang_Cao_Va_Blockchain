// Controller Auditor kiểm toán chuỗi: đọc data_meta.js rồi render, không có sự kiện nghiệp vụ.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { KiemToanChuoiView } from '../view/Kiem_Toan_Chuoi_View.js';

export class KiemToanChuoiController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new KiemToanChuoiView();
  }

  async init() {
    try {
      const meta = await this.model.taiMeta();
      this.view.render({ duLieu: { meta } });
    } catch (loi) {
      this.view.render({ loi: loi.message });
    }
  }
}
