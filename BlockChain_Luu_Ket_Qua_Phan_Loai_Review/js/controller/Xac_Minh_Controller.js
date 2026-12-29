// Controller Verify: nạp danh sách lô, đọc ?lo=&review= trên URL, gọi đối chiếu proof và hiển thị kết quả.

import { XacMinhModel } from '../model/Xac_Minh_Model.js';
import { XacMinhView } from '../view/Xac_Minh_View.js';
import { xacNhan, baoLoi, toast } from '../common/Hop_Thoai.js';
import { api } from '../common/Goi_API.js';
import { moDeXuatBoPhieu } from '../common/Bo_Phieu_Noi_Bo.js';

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
    const nhayTamper = thamSo.get('tamper') === '1';

    if (loId || reviewId || hash) {
      this.view.doiTabXacMinh('ml');
      this.view.dienForm(loId, reviewId, hash);
      if (hash) await this.timKiemHash(hash);
      else if (loId && reviewId) {
        await this.xacMinh(loId, reviewId, { scroll: !(nhayTamper || tamper?.tampered) });
        if (nhayTamper || tamper?.tampered) {
          requestAnimationFrame(() => this.view.focusDiemDutGay());
        }
      }
    } else if (nhayTamper && tamper?.tampered) {
      await this.diToiDiemDutGay(tamper);
    } else if (tamper?.tampered) {
      this.view.hienSoDoTamperDocLap(tamper);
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
    window.addEventListener('governance-resolved', async (ev) => {
      const prop = ev.detail || {};
      if (prop.status !== 'approved_executed') return;
      try {
        const tamper = await this.model.taiTamperStatus();
        this.view.hienTamper(tamper);
        window.dispatchEvent(new CustomEvent('tamper-status-changed', { detail: tamper }));
        const loId = document.getElementById('maLo')?.value.trim();
        const reviewId = document.getElementById('maReview')?.value.trim();
        if (loId && reviewId) {
          await this.xacMinh(loId, reviewId, { scroll: false });
        } else if (!tamper?.tampered) {
          this.view.xoaKetQua?.();
          const kqEl = document.getElementById('vungKetQua');
          if (kqEl && kqEl.querySelector('#circuitBreakTarget')) {
            const msgOk = prop.action_type === 'merkle_reseal'
              ? 'Cây Merkle của lô đã được niêm phong lại sau biểu quyết đồng thuận 4/4. Không còn sai lệch Merkle Root.'
              : 'Chuỗi Provenance đã được niêm phong lại sau biểu quyết đồng thuận 4/4. Không còn mắt xích đứt gãy.';
            kqEl.innerHTML = `
              <section class="card hien-dan">
                <div class="card-body" style="display:flex;align-items:center;gap:12px;color:#15803d;font-weight:600;">
                  <span class="badge badge-ok"><span class="dot"></span>Toàn vẹn</span>
                  <span>${msgOk}</span>
                </div>
              </section>`;
          }
        }
      } catch (_err) {}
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
      if (phanTu.disabled || phanTu.classList.contains('is-busy')) return;
      const hash = document.getElementById('hashValue')?.value.trim();
      if (!hash) { this.view.hienLoiForm('Dán hash value để tìm kiếm.'); return; }
      this.view.hienLoiForm('');
      this.view.datTrangThaiNut(phanTu, true, 'Đang tìm…');
      try {
        await this.timKiemHash(hash);
        this.view.datTrangThaiXong(phanTu, 'Tìm xong');
      } catch (_e) {
        this.view.datTrangThaiNut(phanTu, false);
      }
      return;
    }

    if (phanTu.dataset.hanhDong === 'xac-minh-nhanh') {
      if (phanTu.disabled || phanTu.classList.contains('is-busy')) return;
      const loId = phanTu.dataset.batch || '';
      const reviewId = phanTu.dataset.review || '';
      if (loId && reviewId) {
        this.view.datTrangThaiNut(phanTu, true, 'Đang xác minh…');
        try {
          this.view.doiTabXacMinh('ml');
          this.view.dienForm(loId, reviewId);
          await this.xacMinh(loId, reviewId);
          this.view.datTrangThaiXong(phanTu, 'Đã xác minh');
        } catch (_e) {
          this.view.datTrangThaiNut(phanTu, false);
        }
      }
      return;
    }

    if (phanTu.dataset.hanhDong === 'tao-tamper') {
      await this.thucHienTamper('tao', phanTu);
      return;
    }

    if (phanTu.dataset.hanhDong === 'khoi-phuc-tamper') {
      if (this.view.tamperInfo?.tamper_kind === 'merkle' && this.view.tamperInfo?.merkle_break?.batch_key) {
        await this.xuLyDutGayMerkle(this.view.tamperInfo.merkle_break.batch_key, 'restore', phanTu);
      } else {
        await this.xuLyDutGay('restore', phanTu);
      }
      return;
    }

    if (phanTu.dataset.hanhDong === 'sua-dut-gay') {
      const mode = phanTu.dataset.mode === 'reseal_chain' ? 'reseal_chain' : 'restore';
      await this.xuLyDutGay(mode, phanTu);
      return;
    }

    if (phanTu.dataset.hanhDong === 'sua-merkle') {
      const mode = phanTu.dataset.mode === 'reseal' ? 'reseal' : 'restore';
      const batchId = phanTu.dataset.batch || document.getElementById('maLo')?.value.trim() || '';
      await this.xuLyDutGayMerkle(batchId, mode, phanTu);
      return;
    }

    if (phanTu.dataset.hanhDong === 'nhay-diem-gay') {
      const batch = phanTu.dataset.batch || '';
      const review = phanTu.dataset.review || '';
      if (batch && review) {
        await this.diToiDiemDutGay({ break_info: { batch_key: batch, review_id: review } });
      } else {
        await this.diToiDiemDutGay(this.view.tamperInfo);
      }
    }
  }

  async diToiDiemDutGay(tamperInfo) {
    const br = tamperInfo?.break_info || tamperInfo?.merkle_break || {};
    if (br.batch_key && br.review_id) {
      this.view.doiTabXacMinh('ml');
      this.view.dienForm(br.batch_key, br.review_id);
      await this.xacMinh(br.batch_key, br.review_id, { scroll: false });
    } else {
      this.view.hienSoDoTamperDocLap(tamperInfo || this.view.tamperInfo);
    }
    requestAnimationFrame(() => this.view.focusDiemDutGay());
  }

  async _dongBoSauCapNhatChuoi(kq, laTaoTamper = false) {
    this.view.hienTamper(kq || {});
    window.dispatchEvent(new CustomEvent('tamper-status-changed', { detail: kq || {} }));
    window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
    if (laTaoTamper) {
      await this.diToiDiemDutGay(kq || {});
      return;
    }
    const loId = document.getElementById('maLo')?.value.trim();
    const reviewId = document.getElementById('maReview')?.value.trim();
    if (loId && reviewId) {
      await this.xacMinh(loId, reviewId);
    } else if (document.getElementById('soDoMachDan')) {
      this.view.hienSoDoTamperDocLap(kq || {});
    }
  }

  async xuLyDutGay(mode, nut) {
    if (mode === 'reseal_chain') {
      const ok = await xacNhan({
        title: 'Mở biểu quyết niêm phong lại chuỗi Provenance?',
        message: 'Hành động chấp nhận dữ liệu mới cần đủ 4/4 thành viên nội bộ (Admin, Owner, Auditor, Verifier) bỏ phiếu trong 120 giây (quy chuẩn 30 phút).',
        confirmText: 'Mở cuộc bỏ phiếu',
        cancelText: 'Hủy',
        variant: 'warning',
      });
      if (!ok) return;
      this.view.datTrangThaiNut(nut, true);
      try {
        const recId = this.view.tamperInfo?.break_info?.record_id || 'chain';
        await moDeXuatBoPhieu({
          action_type: 'provenance_reseal',
          target_ref: `provenance:${recId}`,
          title: `Niêm phong lại chuỗi Provenance từ mắt xích #${recId}`,
          summary: 'Chấp nhận dữ liệu hiện tại trong DB và tính lại SHA-256 từ điểm đứt gãy tới cuối chuỗi.',
        });
      } catch (loi) {
        await baoLoi(loi, 'Không thể mở cuộc bỏ phiếu');
      } finally {
        this.view.datTrangThaiNut(nut, false);
      }
      return;
    }

    this.view.datTrangThaiNut(nut, true);
    try {
      const kq = await this.model.suaDutGay(mode);
      await this._dongBoSauCapNhatChuoi(kq, false);
      toast(kq?.message || 'Đã cập nhật chuỗi Provenance.', {
        variant: kq?.tampered ? 'warning' : 'success',
        title: 'Đã khôi phục toàn vẹn',
        duration: 5000,
      });
    } catch (loi) {
      await baoLoi(loi, 'Không thể xử lý điểm đứt gãy');
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async xuLyDutGayMerkle(batchId, mode, nut) {
    if (!batchId) return;
    if (mode === 'reseal') {
      const ok = await xacNhan({
        title: `Mở biểu quyết niêm phong lại Merkle lô ${batchId}?`,
        message: 'Cần đủ 4/4 thành viên nội bộ (Admin, Owner, Auditor, Verifier) bỏ phiếu đồng thuận trước khi cập nhật Merkle root mới.',
        confirmText: 'Mở cuộc bỏ phiếu',
        cancelText: 'Hủy',
        variant: 'warning',
      });
      if (!ok) return;
      this.view.datTrangThaiNut(nut, true);
      try {
        await moDeXuatBoPhieu({
          action_type: 'merkle_reseal',
          target_ref: batchId,
          title: `Niêm phong lại Cây Merkle lô ${batchId}`,
          summary: 'Chấp nhận dữ liệu review/AI hiện tại trong lô và tính lại Merkle root v2 + bản chụp mới.',
        });
      } catch (loi) {
        await baoLoi(loi, 'Không thể mở cuộc bỏ phiếu');
      } finally {
        this.view.datTrangThaiNut(nut, false);
      }
      return;
    }

    this.view.datTrangThaiNut(nut, true);
    try {
      const kq = await api.suaDutGayMerkle(batchId, 'restore');
      toast(kq?.message || 'Đã khôi phục lô Merkle về bản gốc.', {
        variant: kq?.merkle_valid ? 'success' : 'warning',
        duration: 5000,
      });
      const tamper = await this.model.taiTamperStatus().catch(() => null);
      if (tamper) {
        this.view.hienTamper(tamper);
        window.dispatchEvent(new CustomEvent('tamper-status-changed', { detail: tamper }));
        window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
      }
      const reviewId = document.getElementById('maReview')?.value.trim();
      if (reviewId) await this.xacMinh(batchId, reviewId);
    } catch (loi) {
      await baoLoi(loi, 'Không thể khôi phục lô Merkle');
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async thucHienTamper(kieu, nut) {
    if (kieu !== 'tao') {
      await this.xuLyDutGay('restore', nut);
      return;
    }
    this.view.datTrangThaiNut(nut, true);
    try {
      const kq = await this.model.taoTamper();
      await this._dongBoSauCapNhatChuoi(kq, true);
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
      const nutDs = bieuMauDs.querySelector('button[type="submit"]');
      if (nutDs && (nutDs.disabled || nutDs.classList.contains('is-busy'))) return;
      const duLieu = new FormData(bieuMauDs);
      const version = String(duLieu.get('version') || '').trim();
      const root = String(duLieu.get('root') || '').trim();
      if (!version && !root) { this.view.hienLoiFormDs('Chọn dataset hoặc dán root hash để xác minh.'); return; }
      this.view.hienLoiFormDs('');
      this.view.datTrangThaiNut(nutDs, true, 'Đang xác minh…');
      try {
        await this.xacMinhDataset(version, root);
        this.view.datTrangThaiXong(nutDs, 'Đã xác minh');
        toast('Đã hoàn tất đối chiếu dataset.', { variant: 'success', duration: 2200 });
      } catch (_e) {
        this.view.datTrangThaiNut(nutDs, false);
      }
      return;
    }

    const bieuMau = suKien.target.closest('[data-bieu-mau="xac-minh"]');
    if (!bieuMau) return;
    suKien.preventDefault();
    const nut = bieuMau.querySelector('button[type="submit"]');
    if (nut && (nut.disabled || nut.classList.contains('is-busy'))) return;

    const duLieu = new FormData(bieuMau);
    const loId = String(duLieu.get('batch') || '').trim();
    const reviewId = String(duLieu.get('review') || '').trim();
    const hashValue = String(duLieu.get('hash_value') || '').trim();

    if ((!loId || !reviewId) && hashValue) {
      this.view.hienLoiForm('');
      this.view.datTrangThaiNut(nut, true, 'Đang tìm…');
      try {
        await this.timKiemHash(hashValue);
        this.view.datTrangThaiXong(nut, 'Tìm xong');
      } catch (_e) {
        this.view.datTrangThaiNut(nut, false);
      }
      return;
    }

    if (!loId || !reviewId) {
      this.view.hienLoiForm('Nhập mã lô và mã review, hoặc dán hash value để tìm kiếm.');
      return;
    }

    if (!/^\d+$/.test(reviewId) || Number(reviewId) <= 0) {
      this.view.hienLoiForm('Mã review phải là số nguyên dương (ví dụ: 1111).');
      return;
    }

    this.view.hienLoiForm('');
    this.view.datTrangThaiNut(nut, true, 'Đang xác minh…');
    try {
      await this.xacMinh(loId, reviewId);
      this.view.datTrangThaiXong(nut, 'Đã xác minh');
      toast('Đã xác minh xong Merkle Proof & Provenance.', { variant: 'success', duration: 2200 });
    } catch (_e) {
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
      this.view.cuonToiKetQua();
    } catch (loi) {
      this.view.hienLoi(loi.message);
      this.view.cuonToiKetQua();
    }
  }

  async xacMinh(loId, reviewId, { scroll = true } = {}) {
    this.view.hienDangTai();
    try {
      const kq = await this.model.xacMinh(loId, reviewId);
      this.view.hienKetQua({ loId, reviewId, kq: kq || {} });
      if (scroll) this.view.cuonToiKetQua();
    } catch (loi) {
      this.view.hienLoi(loi.message);
      if (scroll) this.view.cuonToiKetQua();
    }
  }

  async timKiemHash(hash, { scroll = true } = {}) {
    this.view.hienDangTai();
    try {
      const data = await this.model.timKiemHash(hash);
      this.view.hienKetQuaTimHash(data || {});
      if (scroll) this.view.cuonToiKetQua();
    } catch (loi) {
      this.view.hienLoi(loi.message);
      if (scroll) this.view.cuonToiKetQua();
    }
  }

  async saoChep(nut) {
    const giaTri = nut.dataset.giaTri || '';
    if (!giaTri || nut.classList.contains('is-copied')) return;
    try {
      await navigator.clipboard.writeText(giaTri);
      if (nut.dataset.origCopyHtml === undefined) {
        nut.dataset.origCopyHtml = nut.innerHTML;
      }
      nut.classList.add('is-copied');
      nut.innerHTML = '<span style="font-weight:800;font-size:12px;" aria-hidden="true">✓</span>';
      nut.setAttribute('title', 'Đã sao chép thành công');
      toast('Đã sao chép mã băm vào bộ nhớ tạm.', { variant: 'success', duration: 1800 });
      setTimeout(() => {
        nut.classList.remove('is-copied');
        if (nut.dataset.origCopyHtml !== undefined) {
          nut.innerHTML = nut.dataset.origCopyHtml;
        }
        nut.setAttribute('title', 'Sao chép');
      }, 1500);
    } catch (loi) {
      console.warn('Không sao chép được:', loi);
    }
  }
}
