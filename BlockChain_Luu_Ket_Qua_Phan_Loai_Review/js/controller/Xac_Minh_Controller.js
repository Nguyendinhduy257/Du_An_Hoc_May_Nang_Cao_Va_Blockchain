// Controller Verify: nạp danh sách lô, đọc ?lo=&review= trên URL, gọi đối chiếu proof và hiển thị kết quả.

import { XacMinhModel } from '../model/Xac_Minh_Model.js';
import { XacMinhView } from '../view/Xac_Minh_View.js';

export class XacMinhController {
  constructor() {
    this.model = new XacMinhModel();
    this.view = new XacMinhView();
    this.daGanSuKien = false;
  }

  async init() {
    let loList = [];
    let loiLo = '';
    let tamper = { tampered: false, message: 'Không đọc được trạng thái demo.' };
    try {
      const [duLieu, tamperStatus] = await Promise.all([
        this.model.taiDanhSachLo(),
        this.model.taiTamperStatus().catch((loi) => ({ tampered: false, message: loi.message })),
      ]);
      loList = Array.isArray(duLieu) ? duLieu : [];
      tamper = tamperStatus || tamper;
    } catch (loi) {
      loiLo = loi.message;
    }

    this.view.render({ loList, loiLo, tamper });
    this.ganSuKien();

    const thamSo = new URLSearchParams(location.search);
    const loId = (thamSo.get('lo') || '').trim();
    const reviewId = (thamSo.get('review') || '').trim();

    if (loId || reviewId) {
      this.view.dienForm(loId, reviewId);
      if (loId && reviewId) await this.xacMinh(loId, reviewId);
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

    if (phanTu.dataset.hanhDong === 'sao-chep') {
      await this.saoChep(phanTu);
      return;
    }

    if (phanTu.dataset.hanhDong === 'thu-lai') {
      const loId = document.getElementById('maLo')?.value.trim();
      const reviewId = document.getElementById('maReview')?.value.trim();
      if (loId && reviewId) await this.xacMinh(loId, reviewId);
      return;
    }

    if (phanTu.dataset.hanhDong === 'tao-tamper') {
      await this.thucHienTamper('tao', phanTu);
      return;
    }

    if (phanTu.dataset.hanhDong === 'khoi-phuc-tamper') {
      await this.thucHienTamper('khoi-phuc', phanTu);
    }
  }

  async thucHienTamper(kieu, nut) {
    this.view.datTrangThaiNut(nut, true);
    try {
      const kq = kieu === 'tao'
        ? await this.model.taoTamper()
        : await this.model.khoiPhucTamper();
      this.view.hienTamper(kq || {});
    } catch (loi) {
      this.view.hienTamper({ tampered: true, message: loi.message });
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async xuLySubmit(suKien) {
    const bieuMau = suKien.target.closest('[data-bieu-mau="xac-minh"]');
    if (!bieuMau) return;
    suKien.preventDefault();

    const duLieu = new FormData(bieuMau);
    const loId = String(duLieu.get('batch') || '').trim();
    const reviewId = String(duLieu.get('review') || '').trim();

    if (!loId || !reviewId) {
      this.view.hienLoiForm('Nhập mã lô và mã review.');
      return;
    }

    this.view.hienLoiForm('');
    const nut = bieuMau.querySelector('button[type="submit"]');
    this.view.datTrangThaiNut(nut, true);
    try {
      await this.xacMinh(loId, reviewId);
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async xacMinh(loId, reviewId) {
    this.view.hienDangTai();
    try {
      const kq = await this.model.xacMinh(loId, reviewId);
      this.view.hienKetQua({ loId, reviewId, kq: kq || {} });
    } catch (loi) {
      this.view.hienLoi(loi.message);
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
