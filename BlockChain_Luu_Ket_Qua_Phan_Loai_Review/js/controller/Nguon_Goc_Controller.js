// Controller Provenance: nối Model và View, mở chuỗi sự kiện của review, lọc bảng và sao chép hash.

import { NguonGocModel } from '../model/Nguon_Goc_Model.js';
import { NguonGocView } from '../view/Nguon_Goc_View.js';

export class NguonGocController {
  constructor() {
    this.model = new NguonGocModel();
    this.view = new NguonGocView();
    this.dangChon = '';
    this.daGanSuKien = false;
  }

  async init() {
    await this.taiDanhSach();
    this.ganSuKien();
  }

  async taiDanhSach() {
    try {
      const duLieu = await this.model.taiDanhSach();
      this.view.render({ duLieu: Array.isArray(duLieu) ? duLieu : [] });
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
      const dong = suKien.target.closest('[data-hanh-dong="mo-nguon"]');
      if (!dong) return;
      suKien.preventDefault();
      this.moNguon(dong.dataset.id);
    });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'mo-nguon':
        await this.moNguon(phanTu.dataset.id);
        break;
      case 'tai-nguon':
        await this.moNguon(phanTu.dataset.id || this.dangChon);
        break;
      case 'dong-nguon':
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

  async moNguon(reviewId) {
    if (!reviewId) return;
    this.dangChon = reviewId;
    this.view.renderChiTiet({ reviewId, dangTai: true });

    try {
      const chuoi = await this.model.taiChuoi(reviewId);
      this.view.renderChiTiet({ reviewId, chuoi });
    } catch (loi) {
      this.view.renderChiTiet({ reviewId, loi: loi.message });
    }
  }

  dongChiTiet() {
    this.view.dongDrawer();
    this.dangChon = '';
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
