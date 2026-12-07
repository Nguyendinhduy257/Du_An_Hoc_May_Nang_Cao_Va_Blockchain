// Controller ML Results: nối Model và View, mở drawer chi tiết lô, lọc bảng, phân trang 3 cụm và sao chép root.

import { KetQuaMLModel } from '../model/Ket_Qua_ML_Model.js';
import { KetQuaMLView } from '../view/Ket_Qua_ML_View.js';
import { docCacheNhanh } from '../common/Goi_API.js';

export class KetQuaMLController {
  constructor() {
    this.model = new KetQuaMLModel();
    this.view = new KetQuaMLView();
    this.danhSach = [];
    this.tuKhoa = '';
    this.trang = 1;
    this.kichThuoc = 10;
    this.huong = 'next';

    this.dangChon = null;
    this.chiTietCache = null;
    this.trangDrawer = 1;
    this.kichThuocDrawer = 10;
    this.huongDrawer = 'next';

    this.daGanSuKien = false;
  }

  async init() {
    this.ganSuKien();
    const cached = docCacheNhanh('/results/list');
    if (Array.isArray(cached)) {
      this.danhSach = cached;
      this.veDanhSach(false);
    }
    await this.taiDanhSach();
  }

  async taiDanhSach() {
    try {
      const duLieu = await this.model.taiDanhSach();
      this.danhSach = Array.isArray(duLieu) ? duLieu : [];
      this.trang = 1;
      this.veDanhSach(false);
    } catch (loi) {
      if (!this.danhSach.length) this.view.render({ loi: loi.message });
    }
  }

  veDanhSach(animatePage = false) {
    this.view.render({
      duLieu: this.danhSach,
      tuKhoa: this.tuKhoa,
      trang: this.trang,
      kichThuoc: this.kichThuoc,
      huong: this.huong,
      animatePage,
    });
  }

  veDrawer(animateDrawer = false) {
    if (!this.dangChon || !this.chiTietCache) return;
    this.view.renderChiTiet({
      lo: this.dangChon,
      chiTiet: this.chiTietCache,
      trangDrawer: this.trangDrawer,
      kichThuocDrawer: this.kichThuocDrawer,
      huongDrawer: this.huongDrawer,
      animateDrawer,
    });
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));

    app.addEventListener('submit', (suKien) => {
      const jumpForm = suKien.target.closest('[data-page-jump-form]');
      if (!jumpForm) return;
      suKien.preventDefault();
      const owner = jumpForm.dataset.pgOwner || '';
      const input = jumpForm.querySelector('[data-page-jump]');
      const max = Math.max(1, Number(input?.dataset.max) || 1);
      const next = Math.min(max, Math.max(1, Number(input?.value) || 1));
      this.chuyenTrang(owner, next);
    });

    app.addEventListener('change', (suKien) => {
      const sizeSel = suKien.target.closest('[data-pg-size]');
      if (!sizeSel) return;
      const owner = sizeSel.dataset.pgOwner || '';
      const newSize = Math.max(1, Number(sizeSel.value) || 10);
      if (owner === 'ml-drawer-reviews') {
        this.kichThuocDrawer = newSize;
        this.trangDrawer = 1;
        this.huongDrawer = 'next';
        this.veDrawer(true);
      } else {
        this.kichThuoc = newSize;
        this.trang = 1;
        this.huong = 'next';
        this.veDanhSach(true);
      }
    });

    app.addEventListener('input', (suKien) => {
      if (!suKien.target.matches('[data-o-tim]')) return;
      this.tuKhoa = suKien.target.value;
      this.trang = 1;
      this.huong = 'next';
      this.veDanhSach(false);
      const oTim = app.querySelector('[data-o-tim]');
      oTim?.focus();
      oTim?.setSelectionRange(this.tuKhoa.length, this.tuKhoa.length);
    });

    app.addEventListener('keydown', (suKien) => {
      if (suKien.key !== 'Enter' && suKien.key !== ' ') return;
      const dong = suKien.target.closest('[data-hanh-dong="mo-lo"]');
      if (!dong) return;
      suKien.preventDefault();
      this.moLo(dong.dataset.id);
    });
  }

  chuyenTrang(owner, nextPage) {
    const page = Math.max(1, Number(nextPage) || 1);
    if (owner === 'ml-drawer-reviews') {
      this.huongDrawer = page >= this.trangDrawer ? 'next' : 'prev';
      this.trangDrawer = page;
      this.veDrawer(true);
    } else {
      this.huong = page >= this.trang ? 'next' : 'prev';
      this.trang = page;
      this.veDanhSach(true);
    }
  }

  async xuLyClick(suKien) {
    const pgBtn = suKien.target.closest('[data-trang]');
    if (pgBtn && !pgBtn.disabled) {
      if (suKien.detail > 0) pgBtn.blur();
      const owner = pgBtn.dataset.pgOwner || pgBtn.closest('.pagination-unified')?.dataset.pgKey || '';
      this.chuyenTrang(owner, Number(pgBtn.dataset.trang) || 1);
      return;
    }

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
    this.chiTietCache = null;
    this.trangDrawer = 1;
    this.huongDrawer = 'next';
    this.view.renderChiTiet({ lo, dangTai: true });

    try {
      const chiTiet = await this.model.taiChiTiet(id);
      this.chiTietCache = chiTiet;
      this.veDrawer(false);
    } catch (loi) {
      this.view.renderChiTiet({ lo, loi: loi.message });
    }
  }

  dongChiTiet() {
    this.view.dongDrawer();
    this.dangChon = null;
    this.chiTietCache = null;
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
