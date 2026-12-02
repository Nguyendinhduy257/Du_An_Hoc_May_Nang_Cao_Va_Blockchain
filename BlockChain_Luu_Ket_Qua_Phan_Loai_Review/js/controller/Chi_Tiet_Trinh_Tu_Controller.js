// Controller chi tiết Trình tự triển khai (admin): chỉ đọc data_meta.js và render.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { ChiTietTrinhTuView } from '../view/Chi_Tiet_Trinh_Tu_View.js';

export class ChiTietTrinhTuController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new ChiTietTrinhTuView();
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
