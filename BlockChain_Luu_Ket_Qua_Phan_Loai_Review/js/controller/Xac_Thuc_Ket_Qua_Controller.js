// Controller Verifier xác minh kết quả ML: giữ bộ lọc, cắt trang danh sách và mở chi tiết entry.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { XacThucKetQuaView } from '../view/Xac_Thuc_Ket_Qua_View.js';
import { THU_TU_NHOM, nhom } from '../common/Nhan_Danh.js';

const MOI_TRANG = 40;

export class XacThucKetQuaController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new XacThucKetQuaView();
    this.reviews = [];
    this.boLoc = { tuKhoa: '', nhom: '', ketQua: '' };
    this.hien = MOI_TRANG;
    this.daGanSuKien = false;
  }

  async init() {
    try {
      this.reviews = await this.model.taiReview();
    } catch (loi) {
      this.view.render({ loi: loi.message });
      return;
    }

    const dung = this.reviews.filter((muc) => muc.dung).length;
    this.view.render({
      tongHop: {
        tong: this.reviews.length,
        dung,
        sai: this.reviews.length - dung,
        chinhXac: this.reviews.length ? dung / this.reviews.length : 0,
        theoNhom: THU_TU_NHOM.map((khoa) => ({
          khoa,
          ten: nhom(khoa).ten,
          so: this.reviews.filter((muc) => muc.nhom === khoa).length,
        })).filter((muc) => muc.so > 0),
      },
    });

    this.ganSuKien();
    this.capNhat();
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('input', (suKien) => {
      if (!suKien.target.matches('[data-o-tim]')) return;
      this.boLoc.tuKhoa = suKien.target.value;
      this.hien = MOI_TRANG;
      this.capNhat();
    });

    app.addEventListener('change', (suKien) => {
      if (suKien.target.matches('[data-loc-nhom]')) {
        this.boLoc.nhom = suKien.target.value;
        this.hien = MOI_TRANG;
        this.capNhat();
      }
      if (suKien.target.matches('[data-loc-ket-qua]')) {
        this.boLoc.ketQua = suKien.target.value;
        this.hien = MOI_TRANG;
        this.capNhat();
      }
    });

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('keydown', (suKien) => {
      if (suKien.key !== 'Enter' && suKien.key !== ' ') return;
      const dong = suKien.target.closest('[data-hanh-dong="mo-entry"]');
      if (!dong) return;
      suKien.preventDefault();
      this.moEntry(dong.dataset.chiSo);
    });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'tai-them':
        this.hien += MOI_TRANG;
        this.capNhat();
        break;
      case 'mo-entry':
        this.moEntry(phanTu.dataset.chiSo);
        break;
      default:
        break;
    }
  }

  moEntry(chiSo) {
    if (chiSo === undefined || chiSo === null || chiSo === '') return;
    location.href = `prove-entry.html?review=${encodeURIComponent(chiSo)}`;
  }

  locDanhSach() {
    const khoa = this.boLoc.tuKhoa.trim().toLowerCase();
    return this.reviews.filter((muc) => {
      if (this.boLoc.nhom && muc.nhom !== this.boLoc.nhom) return false;
      if (this.boLoc.ketQua === 'dung' && !muc.dung) return false;
      if (this.boLoc.ketQua === 'sai' && muc.dung) return false;
      if (!khoa) return true;
      return `${muc.text} ${muc.sanPham} ${muc.nhom}`.toLowerCase().includes(khoa);
    });
  }

  capNhat() {
    const danhSach = this.locDanhSach();
    this.view.capNhatBang({
      danhSach,
      tongLoc: danhSach.length,
      hien: Math.min(this.hien, danhSach.length),
    });
  }
}
