// Controller Owner cấu hình: chỉ đọc data_meta.js và render, không có thao tác ghi.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { CauHinhView } from '../view/Cau_Hinh_View.js';

export class CauHinhController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new CauHinhView();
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
