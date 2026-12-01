// Controller Dataset: nối Model và View, xử lý đăng ký phiên bản, thử lại và sao chép root.

import { TapDuLieuModel } from '../model/Tap_Du_Lieu_Model.js';
import { TapDuLieuView } from '../view/Tap_Du_Lieu_View.js';

export class TapDuLieuController {
  constructor() {
    this.model = new TapDuLieuModel();
    this.view = new TapDuLieuView();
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
    app.addEventListener('submit', (suKien) => this.xuLySubmit(suKien));
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'mo-dang-ky':
        this.view.hienLoiForm('dang-ky', '');
        this.view.moFormDangKy();
        break;
      case 'dong-dang-ky':
        this.view.dongFormDangKy();
        this.view.hienLoiForm('dang-ky', '');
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

  async xuLySubmit(suKien) {
    const bieuMau = suKien.target.closest('[data-bieu-mau="dang-ky"]');
    if (!bieuMau) return;
    suKien.preventDefault();

    const duLieu = new FormData(bieuMau);
    const body = {
      version: String(duLieu.get('version') || '').trim(),
      root: String(duLieu.get('root') || '').trim(),
      row_count: Number(duLieu.get('row_count')) || 0,
      note: String(duLieu.get('note') || '').trim() || null,
    };

    if (!body.version || !body.root) {
      this.view.hienLoiForm('dang-ky', 'Nhập phiên bản và root hash.');
      return;
    }

    const nut = bieuMau.querySelector('button[type="submit"]');
    this.view.datTrangThaiNut(nut, true);
    try {
      await this.model.dangKy(body);
      bieuMau.reset();
      this.view.dongFormDangKy();
      await this.taiDanhSach();
    } catch (loi) {
      this.view.hienLoiForm('dang-ky', loi.message);
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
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
