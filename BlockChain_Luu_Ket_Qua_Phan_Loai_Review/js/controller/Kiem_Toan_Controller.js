// Controller Auditor tổng quan: đọc data_meta.js rồi render, không có sự kiện nghiệp vụ.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { KiemToanView } from '../view/Kiem_Toan_View.js';

export class KiemToanController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new KiemToanView();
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
