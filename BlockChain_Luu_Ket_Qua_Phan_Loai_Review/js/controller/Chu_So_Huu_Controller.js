// Controller Owner tổng quan: nạp dữ liệu demo rồi render, không có sự kiện nghiệp vụ.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { ChuSoHuuView } from '../view/Chu_So_Huu_View.js';

export class ChuSoHuuController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new ChuSoHuuView();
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
