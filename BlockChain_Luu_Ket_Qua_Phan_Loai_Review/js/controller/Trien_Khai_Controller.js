// Controller Owner triển khai: chỉ đọc data_meta.js và render.
// Ba thẻ chi tiết là liên kết thật trong HTML nên không cần bắt sự kiện click.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { TrienKhaiView } from '../view/Trien_Khai_View.js';

export class TrienKhaiController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new TrienKhaiView();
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
