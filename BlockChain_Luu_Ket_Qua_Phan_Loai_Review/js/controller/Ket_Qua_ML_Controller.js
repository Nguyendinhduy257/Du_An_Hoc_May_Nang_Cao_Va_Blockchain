// Controller ML Results: nối Model và View, mở drawer chi tiết lô, lọc bảng và sao chép root.

import { KetQuaMLModel } from '../model/Ket_Qua_ML_Model.js';
import { KetQuaMLView } from '../view/Ket_Qua_ML_View.js';

export class KetQuaMLController {
  constructor() {
    this.model = new KetQuaMLModel();
    this.view = new KetQuaMLView();
    this.danhSach = [];
    this.dangChon = null;
    this.daGanSuKien = false;
  }

  async init() {
    await this.taiDanhSach();
    this.ganSuKien();
  }

  async taiDanhSach() {
    try {
      const duLieu = await this.model.taiDanhSach();
      this.danhSach = Array.isArray(duLieu) ? duLieu : [];
      this.view.render({ duLieu: this.danhSach });
    } catch (loi) {
      this.view.render({ loi: loi.message });
    }
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('input', (suKien) => {
      if (!suKien.target.matches('[data-o-tim]')) return;
      this.view.locBang(suKien.target.value);
    });
    app.addEventListener('keydown', (suKien) => {
      if (suKien.key !== 'Enter' && suKien.key !== ' ') return;
      const dong = suKien.target.closest('[data-hanh-dong="mo-lo"]');
      if (!dong) return;
      suKien.preventDefault();
      this.moLo(dong.dataset.id);
    });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'mo-lo':
        await this.moLo(phanTu.dataset.id);
        break;
      case 'tai-lo':
        await this.moLo(phanTu.dataset.id || this.dangChon?.id);
        break;
      case 'dong-lo':
        this.dongChiTiet();
        break;
      case 'sao-chep':
        await this.saoChep(phanTu);
        break;
      case 'thu-lai':
        await this.taiDanhSach();
        break;
      default:
        break;
    }
  }

  async moLo(id) {
    if (!id) return;
    const lo = this.danhSach.find((muc) => String(muc.id) === String(id)) || { id };
    this.dangChon = lo;
    this.view.renderChiTiet({ lo, dangTai: true });

    try {
      const chiTiet = await this.model.taiChiTiet(id);
      this.view.renderChiTiet({ lo, chiTiet });
    } catch (loi) {
      this.view.renderChiTiet({ lo, loi: loi.message });
    }
  }

  dongChiTiet() {
    this.view.dongDrawer();
    this.dangChon = null;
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
