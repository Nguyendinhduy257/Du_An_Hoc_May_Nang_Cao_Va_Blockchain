// Controller Auditor đối chiếu proof: lọc danh sách review, băm SHA-256 nội dung đã chuẩn hoá và sao chép hash.

import { DuLieuDemoModel } from '../model/Du_Lieu_Demo_Model.js';
import { DoiChieuProofView, SO_MOI_LUOT } from '../view/Doi_Chieu_Proof_View.js';
import { bamNoiDung } from '../common/Bam.js';

export class DoiChieuProofController {
  constructor() {
    this.model = new DuLieuDemoModel();
    this.view = new DoiChieuProofView();
    this.reviews = [];
    this.danhSach = [];
    this.viTri = 0;
    this.dangChon = null;
    this.daGanSuKien = false;
  }

  async init() {
    try {
      this.reviews = await this.model.taiReview();
    } catch (loi) {
      this.view.render({ loi: loi.message });
      return;
    }

    this.danhSach = this.reviews;
    this.view.render({ reviews: this.reviews });
    this.ganSuKien();

    const thamSo = new URLSearchParams(location.search);
    const chiSo = Number(thamSo.get('review'));
    const coChiSo = Number.isInteger(chiSo) && this.reviews.some((muc) => muc.chiSo === chiSo);
    const dau = coChiSo ? this.reviews.find((muc) => muc.chiSo === chiSo) : this.reviews[0];

    if (dau) await this.chon(dau);
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('input', (suKien) => {
      if (!suKien.target.matches('[data-o-tim]')) return;
      this.loc(suKien.target.value);
    });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    if (phanTu.dataset.hanhDong === 'chon-review') {
      const chiSo = Number(phanTu.dataset.chiSo);
      const muc = this.reviews.find((review) => review.chiSo === chiSo);
      if (muc) await this.chon(muc);
      return;
    }

    if (phanTu.dataset.hanhDong === 'sao-chep') {
      await this.saoChep(phanTu);
    }
  }

  loc(tuKhoa) {
    const khoa = String(tuKhoa || '').trim().toLowerCase();
    this.danhSach = khoa
      ? this.reviews.filter((muc) =>
          `${muc.text} ${muc.nhom} ${muc.sanPham} ${muc.nhanThat} ${muc.nhanDuDoan}`
            .toLowerCase()
            .includes(khoa))
      : this.reviews;

    this.viTri = 0;
    this.view.capNhatDanhSach(this.danhSach, this.danhSach.length, 0);
    if (this.dangChon) this.view.danhDauDong(this.dangChon.chiSo);
  }

  // Nếu review đang chọn nằm ngoài cửa sổ 25 dòng thì trượt cửa sổ để dòng đó hiện ra.
  hienDongDangChon() {
    if (!this.dangChon) return;
    const viTri = this.danhSach.findIndex((muc) => muc.chiSo === this.dangChon.chiSo);
    if (viTri < 0) return;
    if (viTri < this.viTri || viTri >= this.viTri + SO_MOI_LUOT) {
      this.viTri = Math.max(0, viTri - Math.floor(SO_MOI_LUOT / 2));
      this.view.capNhatDanhSach(this.danhSach, this.danhSach.length, this.viTri);
    }
  }

  async chon(review) {
    this.dangChon = review;
    this.hienDongDangChon();
    this.view.danhDauDong(review.chiSo);
    this.view.hienDangTai(review);

    if (!window.isSecureContext || !crypto?.subtle) {
      this.view.hienLoiBam(
        review,
        'Web Crypto chỉ chạy trên localhost hoặc https. Mở trang qua server ở http://127.0.0.1:8000.',
      );
      return;
    }

    try {
      const hash = await bamNoiDung(review.text);
      this.view.hienChiTiet({ review, hash });
    } catch (loi) {
      this.view.hienLoiBam(review, `Không băm được nội dung: ${loi.message}`);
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
