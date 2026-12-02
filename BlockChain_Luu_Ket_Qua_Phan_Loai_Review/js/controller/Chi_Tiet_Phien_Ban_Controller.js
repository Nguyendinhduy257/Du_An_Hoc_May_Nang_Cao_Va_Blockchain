// Controller chi tiết Phiên bản dữ liệu (admin): chỉ đọc data_meta.js và render.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { ChiTietPhienBanView } from '../view/Chi_Tiet_Phien_Ban_View.js';

export class ChiTietPhienBanController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new ChiTietPhienBanView();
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
