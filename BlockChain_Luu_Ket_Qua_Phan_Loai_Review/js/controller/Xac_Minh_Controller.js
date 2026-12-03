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
    let dsList = [];
    let loiLo = '';
    let tamper = { tampered: false, message: 'Không đọc được trạng thái demo.' };
    try {
      const [duLieu, duLieuDs, tamperStatus] = await Promise.all([
        this.model.taiDanhSachLo().catch((e) => { loiLo = e.message; return []; }),
        this.model.taiDanhSachDataset().catch(() => []),
        this.model.taiTamperStatus().catch((loi) => ({ tampered: false, message: loi.message })),
      ]);
      loList = Array.isArray(duLieu) ? duLieu : [];
      dsList = Array.isArray(duLieuDs) ? duLieuDs : [];
      tamper = tamperStatus || tamper;
    } catch (loi) {
      loiLo = loi.message;
    }

    this.view.render({ loList, dsList, loiLo, tamper });
    this.ganSuKien();

    const thamSo = new URLSearchParams(location.search);
    const loId = (thamSo.get('lo') || thamSo.get('batch') || '').trim();
    const reviewId = (thamSo.get('review') || '').trim();
    const hash = (thamSo.get('hash') || '').trim();

    if (loId || reviewId || hash) {
      this.view.doiTabXacMinh('ml');
      this.view.dienForm(loId, reviewId, hash);
      if (hash) await this.timKiemHash(hash);
      else if (loId && reviewId) await this.xacMinh(loId, reviewId);
    }
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('submit', (suKien) => this.xuLySubmit(suKien));
    app.addEventListener('change', (suKien) => {
      if (suKien.target.id === 'maLo') this.view.capNhatGoiYReview(suKien.target.value);
    });
    app.addEventListener('input', (suKien) => {
      if (suKien.target.id === 'maLo') this.view.capNhatGoiYReview(suKien.target.value);
    });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    if (phanTu.dataset.hanhDong === 'sao-chep') {
      await this.saoChep(phanTu);
      return;
    }

    if (phanTu.dataset.hanhDong === 'doi-tab-xac-minh') {
      this.view.doiTabXacMinh(phanTu.dataset.tab || 'dataset');
      return;
    }

    if (phanTu.dataset.hanhDong === 'thu-lai') {
      const tab = this.view.tabDangChon || 'dataset';
      if (tab === 'ml') {
        const loId = document.getElementById('maLo')?.value.trim();
        const reviewId = document.getElementById('maReview')?.value.trim();
        const hash = document.getElementById('hashValue')?.value.trim();
        if (loId && reviewId) await this.xacMinh(loId, reviewId);
        else if (hash) await this.timKiemHash(hash);
      } else {
        const version = document.getElementById('dsVersion')?.value.trim();
        const root = document.getElementById('dsRoot')?.value.trim();
        if (version || root) await this.xacMinhDataset(version, root);
      }
      return;
    }

    if (phanTu.dataset.hanhDong === 'tim-hash') {
      const hash = document.getElementById('hashValue')?.value.trim();
      if (!hash) { this.view.hienLoiForm('Dán hash value để tìm kiếm.'); return; }
      this.view.hienLoiForm('');
      await this.timKiemHash(hash);
      return;
    }

    if (phanTu.dataset.hanhDong === 'xac-minh-nhanh') {
      const loId = phanTu.dataset.batch || '';
      const reviewId = phanTu.dataset.review || '';
      if (loId && reviewId) {
        this.view.doiTabXacMinh('ml');
        this.view.dienForm(loId, reviewId);
        await this.xacMinh(loId, reviewId);
      }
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
    const bieuMauDs = suKien.target.closest('[data-bieu-mau="xac-minh-dataset"]');
    if (bieuMauDs) {
      suKien.preventDefault();
      const duLieu = new FormData(bieuMauDs);
      const version = String(duLieu.get('version') || '').trim();
      const root = String(duLieu.get('root') || '').trim();
      if (!version && !root) { this.view.hienLoiFormDs('Chọn dataset hoặc dán root hash để xác minh.'); return; }
      this.view.hienLoiFormDs('');
      await this.xacMinhDataset(version, root);
      return;
    }

    const bieuMau = suKien.target.closest('[data-bieu-mau="xac-minh"]');
    if (!bieuMau) return;
    suKien.preventDefault();

    const duLieu = new FormData(bieuMau);
    const loId = String(duLieu.get('batch') || '').trim();
    const reviewId = String(duLieu.get('review') || '').trim();
    const hashValue = String(duLieu.get('hash_value') || '').trim();

    if ((!loId || !reviewId) && hashValue) {
      this.view.hienLoiForm('');
      await this.timKiemHash(hashValue);
      return;
    }

    if (!loId || !reviewId) {
      this.view.hienLoiForm('Nhập mã lô và mã review, hoặc dán hash value để tìm kiếm.');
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

  async xacMinhDataset(version, root) {
    this.view.hienDangTai();
    try {
      const dsList = Array.isArray(this.view.dsList) ? this.view.dsList : [];
      const rootNorm = String(root || '').trim().toLowerCase();
      let ds = version ? dsList.find((d) => String(d.version || d.name || d.id) === version) : null;
      if (!ds && rootNorm) {
        ds = dsList.find((d) => String(d.root || d.merkle_root || d.dataset_root || '').trim().toLowerCase() === rootNorm) || null;
      }
      const storedRoot = String(ds?.root || ds?.merkle_root || ds?.dataset_root || '').trim();
      const khop = rootNorm ? (storedRoot.toLowerCase() === rootNorm) : Boolean(ds);
      const timThay = Boolean(ds);
      const hopLe = timThay && (!rootNorm || khop) && /^[a-f0-9]{64}$/i.test(storedRoot || rootNorm);
      this.view.hienKetQuaDataset({ version: version || ds?.version || '', rootNhap: root, ds, timThay, khop, hopLe, storedRoot });
    } catch (loi) {
      this.view.hienLoi(loi.message);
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

  async timKiemHash(hash) {
    this.view.hienDangTai();
    try {
      const data = await this.model.timKiemHash(hash);
      this.view.hienKetQuaTimHash(data || {});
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
