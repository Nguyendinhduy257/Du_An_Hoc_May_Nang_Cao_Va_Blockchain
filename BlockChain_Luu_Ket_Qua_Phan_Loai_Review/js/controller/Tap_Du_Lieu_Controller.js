// Controller Dataset: tải CSV, quản lý bản copy và quét tính toàn vẹn.

import { TapDuLieuModel } from '../model/Tap_Du_Lieu_Model.js';
import { TapDuLieuView } from '../view/Tap_Du_Lieu_View.js';
import { docCacheNhanh } from '../common/Goi_API.js';

export class TapDuLieuController {
  constructor() {
    this.model = new TapDuLieuModel();
    this.view = new TapDuLieuView();
    this.daGanSuKien = false;
    this.danhSach = [];
    this.trang = 1;
    this.kichThuoc = 10;
    this.huong = 'next';
    this.uploadState = { kind: 'idle', message: 'Chọn file CSV để đăng ký phiên bản mới.' };
    this.scanMessage = 'Quét nền tự động mỗi 5 phút; cảnh báo được tạo khi hash thay đổi.';
  }

  async init() {
    this.ganSuKien();
    const cached = docCacheNhanh('/dataset/list');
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
      this.veDanhSach(false);
    } catch (loi) {
      if (!this.danhSach.length) {
        this.view.render({ loi: loi.message, uploadState: this.uploadState, scanMessage: this.scanMessage });
      }
    }
  }

  veDanhSach(animatePage = false) {
    this.view.render({
      duLieu: this.danhSach,
      uploadState: this.uploadState,
      scanMessage: this.scanMessage,
      trang: this.trang,
      kichThuoc: this.kichThuoc,
      huong: this.huong,
      animatePage,
    });
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('submit', (suKien) => this.xuLySubmit(suKien));
    app.addEventListener('change', (suKien) => this.xuLyChange(suKien));
    app.addEventListener('dragenter', (suKien) => this.xuLyDrag(suKien));
    app.addEventListener('dragover', (suKien) => this.xuLyDrag(suKien));
    app.addEventListener('dragleave', (suKien) => this.xuLyDrag(suKien));
    app.addEventListener('drop', (suKien) => this.xuLyDrag(suKien));
    app.addEventListener('pointermove', (suKien) => this.xuLyPointer(suKien));
  }

  async xuLyClick(suKien) {
    const target = suKien.target instanceof Element ? suKien.target : null;
    const pgBtn = target?.closest('[data-trang]');
    if (pgBtn && !pgBtn.disabled) {
      if (suKien.detail > 0) pgBtn.blur();
      const next = Math.max(1, Number(pgBtn.dataset.trang) || 1);
      this.huong = next >= this.trang ? 'next' : 'prev';
      this.trang = next;
      this.veDanhSach(true);
      return;
    }

    const phanTu = target?.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'quet-toan-bo':
        await this.quetTinhToanVen(null, phanTu);
        break;
      case 'quet-dataset':
        await this.quetTinhToanVen(Number(phanTu.dataset.id), phanTu);
        break;
      case 'sao-chep':
        await this.saoChep(phanTu);
        break;
      case 'thu-lai':
        await this.taiDanhSach();
        break;
      case 'chon-copy':
        document.getElementById(`dataset-copy-${phanTu.dataset.id}`)?.click();
        break;
      default:
        break;
    }
  }

  async xuLySubmit(suKien) {
    const target = suKien.target instanceof Element ? suKien.target : null;
    const jumpForm = target?.closest('[data-page-jump-form]');
    if (jumpForm) {
      suKien.preventDefault();
      const input = jumpForm.querySelector('[data-page-jump]');
      const max = Math.max(1, Number(input?.dataset.max) || 1);
      const next = Math.min(max, Math.max(1, Number(input?.value) || 1));
      this.huong = next >= this.trang ? 'next' : 'prev';
      this.trang = next;
      this.veDanhSach(true);
      return;
    }

    const bieuMau = target?.closest('[data-bieu-mau="dang-ky-dataset"]');
    if (!bieuMau) return;
    suKien.preventDefault();

    const file = bieuMau.querySelector('#datasetCsvFile')?.files?.[0];
    if (!this.kiemTraCsv(file)) return;
    const version = String(new FormData(bieuMau).get('version') || '').trim();
    const note = String(new FormData(bieuMau).get('note') || '').trim();
    const nut = bieuMau.querySelector('button[type="submit"]');

    this.view.hienLoiForm('');
    this.uploadState = { kind: 'processing', message: 'Đang đọc CSV và ghi nhận SHA-256…' };
    this.view.capNhatUpload(this.uploadState);
    this.view.datTrangThaiNut(nut, true);
    try {
      const result = await this.model.dangKy(file, version, note);
      bieuMau.reset();
      this.scanMessage = 'Bản gốc và bản copy mới đã được khởi tạo với cùng SHA-256.';
      this.uploadState = {
        kind: 'complete',
        message: `Đã đăng ký ${result.version}; bản gốc và bản copy đã sẵn sàng.`,
      };
      await this.taiDanhSach();
    } catch (loi) {
      this.uploadState = { kind: 'error', message: loi.message };
      this.view.capNhatUpload(this.uploadState);
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async xuLyChange(suKien) {
    const el = suKien.target instanceof Element ? suKien.target : null;
    if (el?.matches('[data-pg-size]')) {
      this.kichThuoc = Math.max(1, Number(el.value) || 10);
      this.trang = 1;
      this.huong = 'next';
      this.veDanhSach(true);
      return;
    }

    const target = suKien.target instanceof HTMLInputElement ? suKien.target : null;
    if (!target) return;

    if (target.id === 'datasetCsvFile') {
      const file = target.files?.[0];
      if (!file) return;
      if (!this.kiemTraCsv(file)) {
        target.value = '';
        return;
      }
      this.uploadState = { kind: 'selected', message: `${file.name} · ${this.dinhDangKichThuoc(file.size)}` };
      this.view.capNhatUpload(this.uploadState);
      return;
    }

    if (!target.matches('[data-copy-upload]')) return;
    const file = target.files?.[0];
    const datasetId = Number(target.dataset.copyUpload);
    target.value = '';
    if (!file || !this.kiemTraCsv(file)) return;

    this.scanMessage = `Đang nạp bản copy đã chỉnh sửa của dataset #${datasetId}…`;
    this.view.capNhatQuet(this.scanMessage, 'processing');
    try {
      const uploadRes = await this.model.thayBanCopy(datasetId, file);
      const result = await this.model.quetTinhToanVen(datasetId);
      const baseMsg = this.moTaKetQuaQuet(result, datasetId);
      this.scanMessage = uploadRes?.encoding_warning
        ? `${baseMsg} ${uploadRes.encoding_warning}`
        : baseMsg;
      window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
      await this.taiDanhSach();
      if (uploadRes?.encoding_warning) {
        this.view.capNhatQuet(this.scanMessage, 'error');
      }
    } catch (loi) {
      this.scanMessage = loi.message;
      this.view.capNhatQuet(this.scanMessage, 'error');
    }
  }

  async xuLyDrag(suKien) {
    const target = suKien.target instanceof Element ? suKien.target : null;
    const vung = target?.closest('.dataset-dropzone');
    if (!vung) return;

    if (suKien.type === 'dragenter' || suKien.type === 'dragover') {
      suKien.preventDefault();
      vung.classList.add('is-dragging');
      return;
    }
    if (suKien.type === 'dragleave') {
      if (!vung.contains(suKien.relatedTarget)) vung.classList.remove('is-dragging');
      return;
    }
    if (suKien.type === 'drop') {
      suKien.preventDefault();
      vung.classList.remove('is-dragging');
      const file = suKien.dataTransfer?.files?.[0];
      if (!file || !this.kiemTraCsv(file)) return;
      const input = document.getElementById('datasetCsvFile');
      if (input) {
        const transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
      }
      this.uploadState = { kind: 'selected', message: `${file.name} · ${this.dinhDangKichThuoc(file.size)}` };
      this.view.capNhatUpload(this.uploadState);
    }
  }

  xuLyPointer(suKien) {
    if (suKien.pointerType !== 'mouse') return;
    const target = suKien.target instanceof Element ? suKien.target : null;
    const vung = target?.closest('.dataset-dropzone');
    if (!vung) return;
    const rect = vung.getBoundingClientRect();
    vung.style.setProperty('--pointer-x', `${suKien.clientX - rect.left}px`);
    vung.style.setProperty('--pointer-y', `${suKien.clientY - rect.top}px`);
  }

  async quetTinhToanVen(datasetId, nut) {
    this.view.datTrangThaiNut(nut, true);
    this.scanMessage = datasetId
      ? `Đang quét tính toàn vẹn dataset #${datasetId}…`
      : 'Đang quét các file dataset đã đăng ký…';
    this.view.capNhatQuet(this.scanMessage, 'processing');
    try {
      const result = await this.model.quetTinhToanVen(datasetId);
      this.scanMessage = this.moTaKetQuaQuet(result, datasetId);
      window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
      await this.taiDanhSach();
    } catch (loi) {
      this.scanMessage = loi.message;
      this.view.capNhatQuet(this.scanMessage, 'error');
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  moTaKetQuaQuet(result, datasetId) {
    if (result.changed) {
      const thongBao = result.notifications
        ? 'Đã thêm cảnh báo mới trong mục Thông báo.'
        : 'Cảnh báo cho trạng thái này đã có trong mục Thông báo.';
      return `Quét ${result.checked} dataset: phát hiện ${result.changed} sai lệch. ${thongBao}`;
    }
    return datasetId
      ? `Dataset #${datasetId} toàn vẹn; hash bản gốc và bản copy khớp.`
      : `Đã quét ${result.checked} dataset; chưa phát hiện thay đổi.`;
  }

  kiemTraCsv(file) {
    if (!file) {
      this.view.hienLoiForm('Hãy chọn một file CSV.');
      return false;
    }
    if (!file.name.toLowerCase().endsWith('.csv')) {
      this.view.hienLoiForm('Chỉ chấp nhận file có đuôi .csv.');
      return false;
    }
    this.view.hienLoiForm('');
    return true;
  }

  dinhDangKichThuoc(bytes) {
    return bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;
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
