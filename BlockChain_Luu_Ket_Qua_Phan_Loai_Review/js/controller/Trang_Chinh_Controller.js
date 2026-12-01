// Controller Tổng quan: gọi Model lấy dữ liệu, đẩy sang View, xử lý nút Thử lại và Sao chép.

import { TrangChinhModel } from '../model/Trang_Chinh_Model.js';
import { TrangChinhView } from '../view/Trang_Chinh_View.js';

export class TrangChinhController {
  constructor() {
    this.model = new TrangChinhModel();
    this.view = new TrangChinhView();
    this.daGanSuKien = false;
  }

  async init() {
    try {
      const duLieu = await this.model.taiTongQuan();
      this.view.render({ duLieu });
    } catch (loi) {
      this.view.render({ loi: loi.message });
    }
    this.ganSuKien();
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', async (suKien) => {
      const nutThuLai = suKien.target.closest('[data-hanh-dong="thu-lai"]');
      if (nutThuLai) {
        this.init();
        return;
      }

      const nutSaoChep = suKien.target.closest('[data-hanh-dong="sao-chep"]');
      if (nutSaoChep) {
        await this.saoChep(nutSaoChep);
      }
    });
  }

  async saoChep(nut) {
    const giaTri = nut.dataset.giaTri || '';
    if (!giaTri) return;
    try {
      await navigator.clipboard.writeText(giaTri);
      nut.classList.add('is-copied');
      setTimeout(() => nut.classList.remove('is-copied'), 1200);
    } catch (loi) {
      console.warn('Không sao chép được:', loi);
    }
  }
}
