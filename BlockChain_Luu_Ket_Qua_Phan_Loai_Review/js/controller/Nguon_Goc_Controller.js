// Controller Provenance: nối Model và View, mở chuỗi sự kiện của review, lọc bảng và sao chép hash.

import { NguonGocModel } from '../model/Nguon_Goc_Model.js';
import { NguonGocView } from '../view/Nguon_Goc_View.js';
import { docCacheNhanh } from '../common/Goi_API.js';

export class NguonGocController {
  constructor() {
    this.model = new NguonGocModel();
    this.view = new NguonGocView();
    this.dangChon = '';
    this.daGanSuKien = false;
    this.duLieu = [];
    this.tuKhoa = '';
    this.trang = 1;
    this.kichThuoc = 10;
    this.huong = 'next';
  }

  async init() {
    this.ganSuKien();
    const cached = docCacheNhanh('/provenance/list');
    if (cached) {
      this.duLieu = Array.isArray(cached) ? cached : Array.isArray(cached?.events) ? cached.events : [];
      if (this.duLieu.length) this.veDanhSach();
    }
    await this.taiDanhSach();
  }

  async taiDanhSach() {
    try {
      const duLieu = await this.model.taiDanhSach();
      this.duLieu = Array.isArray(duLieu) ? duLieu : Array.isArray(duLieu?.events) ? duLieu.events : [];
      this.trang = 1;
      this.veDanhSach();
    } catch (loi) {
      if (!this.duLieu.length) this.view.render({ loi: loi.message });
    }
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('submit', (suKien) => {
      const form = suKien.target.closest('[data-page-jump-form]');
      if (!form) return;
      suKien.preventDefault();
      const input = form.querySelector('[data-page-jump]');
      const max = Number(input?.dataset.max) || 1;
      const nextPage = Math.min(max, Math.max(1, Number(input?.value) || 1));
      this.huong = nextPage >= this.trang ? 'next' : 'prev';
      this.trang = nextPage;
      this.veDanhSach();
    });
    app.addEventListener('change', (suKien) => {
      if (!suKien.target.matches('[data-pg-size]')) return;
      this.kichThuoc = Math.max(1, Number(suKien.target.value) || 10);
      this.trang = 1;
      this.huong = 'next';
      this.veDanhSach();
    });
    app.addEventListener('input', (suKien) => {
      if (!suKien.target.matches('[data-o-tim]')) return;
      this.tuKhoa = suKien.target.value;
      this.trang = 1;
      this.veDanhSach();
      const oTim = app.querySelector('[data-o-tim]');
      oTim?.focus();
      oTim?.setSelectionRange(this.tuKhoa.length, this.tuKhoa.length);
    });
    app.addEventListener('keydown', (suKien) => {
      if (suKien.key !== 'Enter' && suKien.key !== ' ') return;
      const dong = suKien.target.closest('[data-hanh-dong="mo-nguon"]');
      if (!dong) return;
      suKien.preventDefault();
      this.moNguon(dong.dataset.id);
    });
  }

  veDanhSach() {
    this.view.render({ duLieu: this.duLieu, tuKhoa: this.tuKhoa, trang: this.trang, kichThuoc: this.kichThuoc, huong: this.huong });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong], [data-trang]');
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
        if (phanTu.hasAttribute('data-trang')) {
          const nextPage = Number(phanTu.dataset.trang) || 1;
          this.huong = nextPage >= this.trang ? 'next' : 'prev';
          this.trang = nextPage;
          this.veDanhSach();
        }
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
