// Controller Thông báo: tải danh sách, đánh dấu đã đọc, hiển thị trạng thái.
import { ThongBaoModel } from '../model/Thong_Bao_Model.js';
import { moDeXuatBoPhieu } from '../common/Bo_Phieu_Noi_Bo.js';
import { ThongBaoView } from '../view/Thong_Bao_View.js';
import { docCacheNhanh } from '../common/Goi_API.js';

export class ThongBaoController {
  constructor() {
    this.model = new ThongBaoModel();
    this.view = new ThongBaoView();
    this.duLieu = null;
    this.chiTietId = null;
    this.diff = null;
    this.diffDangTai = false;
    this.diffDangTaiThem = false;
    this.diffLoi = '';
    this.diffRequestToken = 0;
    this.includeFormatOnly = false;
    this.selectionState = {
      selectAllMode: false,
      selectedRows: new Set(),
      excludedRows: new Set(),
      includeHeader: true,
    };
    this.confirmModal = null;
    this.bannerMessage = '';
    this.trang = 1;
    this.kichThuoc = 8;
    this.huong = 'next';
  }

  async init() {
    this.ganSuKien();
    const cached = docCacheNhanh('/notifications');
    if (cached) {
      this.duLieu = cached;
      this.render();
    }
    await this.taiDanhSach();
  }

  async taiDanhSach() {
    if (!this.duLieu) this.view.render({ dangTai: true });
    try {
      this.duLieu = await this.model.taiDanhSach();
      this.render();
      window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
    } catch (loi) {
      if (!this.duLieu) this.view.render({ loi: loi.message });
    }
  }

  resetSelectionState() {
    this.selectionState = {
      selectAllMode: false,
      selectedRows: new Set(),
      excludedRows: new Set(),
      includeHeader: true,
    };
  }

  demDaChon() {
    const total = Number(this.diff?.changed_rows_total) || 0;
    if (!total) return 0;
    if (this.selectionState.selectAllMode) {
      return Math.max(0, total - this.selectionState.excludedRows.size);
    }
    return this.selectionState.selectedRows.size;
  }

  tatCaDangDuocChon() {
    const total = Number(this.diff?.changed_rows_total) || 0;
    return total > 0 && this.demDaChon() >= total;
  }

  render(animatePage = false) {
    this.view.render({
      duLieu: this.duLieu,
      chiTietId: this.chiTietId,
      diff: this.diff,
      diffDangTai: this.diffDangTai,
      diffDangTaiThem: this.diffDangTaiThem,
      diffLoi: this.diffLoi,
      selectionState: this.selectionState,
      bannerMessage: this.bannerMessage,
      trang: this.trang,
      kichThuoc: this.kichThuoc,
      huong: this.huong,
      animatePage,
    });
  }

  renderChiTiet() {
    this.view.capNhatChiTiet({
      duLieu: this.duLieu,
      chiTietId: this.chiTietId,
      diff: this.diff,
      diffDangTai: this.diffDangTai,
      diffDangTaiThem: this.diffDangTaiThem,
      diffLoi: this.diffLoi,
      selectionState: this.selectionState,
    });
  }

  thongBaoTheoId(id) {
    const items = Array.isArray(this.duLieu?.items) ? this.duLieu.items : [];
    return items.find((item) => String(item.id) === String(id));
  }

  coSoSanhDataset(thongBao) {
    return thongBao?.source === 'dataset-integrity'
      && thongBao.ref_kind === 'dataset'
      && Number.isSafeInteger(Number(thongBao.ref_id))
      && Number(thongBao.ref_id) > 0;
  }

  async moChiTiet(id) {
    if (String(this.chiTietId) === String(id)) {
      this.diffRequestToken += 1;
      this.chiTietId = null;
      this.diffDangTai = false;
      this.diffDangTaiThem = false;
      this.resetSelectionState();
      this.renderChiTiet();
      return;
    }

    const requestToken = ++this.diffRequestToken;
    this.chiTietId = id;
    this.diff = null;
    this.diffLoi = '';
    this.diffDangTai = false;
    this.includeFormatOnly = false;
    this.resetSelectionState();

    const thongBao = this.thongBaoTheoId(id);
    if (!this.coSoSanhDataset(thongBao)) {
      this.renderChiTiet();
      return;
    }

    this.diffDangTai = true;
    this.renderChiTiet();
    try {
      const diff = await this.model.taiSoSanhDataset(thongBao.ref_id, {
        include_format_only: this.includeFormatOnly ? '1' : '0',
      });
      if (requestToken !== this.diffRequestToken) return;
      this.diff = diff;
    } catch (loi) {
      if (requestToken !== this.diffRequestToken) return;
      this.diffLoi = loi.message;
    } finally {
      if (requestToken === this.diffRequestToken) {
        this.diffDangTai = false;
        this.renderChiTiet();
      }
    }
  }

  async taiLaiDiff() {
    const thongBao = this.thongBaoTheoId(this.chiTietId);
    if (!this.coSoSanhDataset(thongBao)) return;

    const requestToken = ++this.diffRequestToken;
    this.diffLoi = '';
    this.diffDangTai = true;
    this.resetSelectionState();
    this.renderChiTiet();
    try {
      const diff = await this.model.taiSoSanhDataset(thongBao.ref_id, {
        include_format_only: this.includeFormatOnly ? '1' : '0',
      });
      if (requestToken !== this.diffRequestToken) return;
      this.diff = diff;
    } catch (loi) {
      if (requestToken !== this.diffRequestToken) return;
      this.diffLoi = loi.message;
    } finally {
      if (requestToken === this.diffRequestToken) {
        this.diffDangTai = false;
        this.renderChiTiet();
      }
    }
  }

  async taiThemDiff() {
    if (!this.diff?.has_more || this.diffDangTaiThem) return;
    const thongBao = this.thongBaoTheoId(this.chiTietId);
    if (!this.coSoSanhDataset(thongBao)) return;

    const requestToken = this.diffRequestToken;
    const chiTietId = this.chiTietId;
    this.diffLoi = '';
    this.diffDangTaiThem = true;
    this.renderChiTiet();
    try {
      const trang = await this.model.taiSoSanhDataset(thongBao.ref_id, {
        offset: this.diff.changed_rows.length,
        limit: this.diff.limit,
        include_format_only: this.includeFormatOnly ? '1' : '0',
      });
      if (requestToken !== this.diffRequestToken || chiTietId !== this.chiTietId) return;
      this.diff = {
        ...trang,
        changed_rows: [...this.diff.changed_rows, ...trang.changed_rows],
      };
    } catch (loi) {
      if (requestToken !== this.diffRequestToken || chiTietId !== this.chiTietId) return;
      this.diffLoi = loi.message;
    } finally {
      if (requestToken === this.diffRequestToken && chiTietId === this.chiTietId) {
        this.diffDangTaiThem = false;
        this.renderChiTiet();
      }
    }
  }

  doiChonTatCa() {
    if (!this.diff) return;
    if (this.tatCaDangDuocChon()) {
      this.selectionState.selectAllMode = false;
      this.selectionState.selectedRows.clear();
      this.selectionState.excludedRows.clear();
    } else {
      this.selectionState.selectAllMode = true;
      this.selectionState.selectedRows.clear();
      this.selectionState.excludedRows.clear();
    }
    this.view.capNhatTrangThaiChon({ diff: this.diff, selectionState: this.selectionState });
  }

  doiChonDong(rowNum, checked) {
    const num = Number(rowNum);
    if (!Number.isInteger(num) || num < 1) return;
    const total = Number(this.diff?.changed_rows_total) || 0;

    if (this.selectionState.selectAllMode) {
      if (checked) {
        this.selectionState.excludedRows.delete(num);
      } else {
        this.selectionState.excludedRows.add(num);
      }
    } else {
      if (checked) {
        this.selectionState.selectedRows.add(num);
      } else {
        this.selectionState.selectedRows.delete(num);
      }
      if (total > 0 && this.selectionState.selectedRows.size >= total) {
        this.selectionState.selectAllMode = true;
        this.selectionState.selectedRows.clear();
        this.selectionState.excludedRows.clear();
      }
    }
    this.view.capNhatTrangThaiChon({ diff: this.diff, selectionState: this.selectionState });
  }

  moXacNhan(kind) {
    const thongBao = this.thongBaoTheoId(this.chiTietId);
    if (!this.coSoSanhDataset(thongBao) || !this.diff) return;
    const selectedCount = this.demDaChon();
    const headerChanges = Array.isArray(this.diff.header_changes) ? this.diff.header_changes : [];
    if (kind === 'promote' && selectedCount === 0 && !(headerChanges.length && this.selectionState.includeHeader)) {
      return;
    }
    this.confirmModal = {
      kind,
      notificationId: thongBao.id,
      datasetId: Number(thongBao.ref_id),
      diff: this.diff,
      selectedCount,
      includeHeader: this.selectionState.includeHeader,
      version: this.diff.suggested_version || '',
      note: '',
      busy: false,
      error: '',
    };
    this.view.renderConfirmModal(this.confirmModal);
  }

  dongXacNhan() {
    if (this.confirmModal?.busy) return;
    this.confirmModal = null;
    this.view.renderConfirmModal(null);
  }

  async thucHienXacNhan(form) {
    if (!this.confirmModal || this.confirmModal.busy) return;
    const modal = this.confirmModal;
    modal.busy = true;
    modal.error = '';
    if (modal.kind === 'promote' && form) {
      const fd = new FormData(form);
      modal.version = String(fd.get('version') || '').trim();
      modal.note = String(fd.get('note') || '').trim();
    }
    this.view.renderConfirmModal(modal);

    try {
      let res;
      if (modal.kind === 'restore') {
        res = await this.model.khoiPhucDataset(modal.datasetId, {
          notification_id: modal.notificationId,
        });
      } else {
        await moDeXuatBoPhieu({
          action_type: 'dataset_promote',
          target_ref: String(modal.datasetId),
          title: `Chốt phiên bản mới Dataset #${modal.datasetId}`,
          summary: 'Chấp nhận các thay đổi đã chọn trên bản copy để tạo phiên bản gốc CSV mới (giữ nguyên bản gốc cũ).',
          payload: {
            notification_id: modal.notificationId,
            mode: this.selectionState.selectAllMode ? 'all' : 'selected',
            selected_rows: Array.from(this.selectionState.selectedRows),
            exclude_rows: Array.from(this.selectionState.excludedRows),
            include_header: this.selectionState.includeHeader,
            include_format_only: this.includeFormatOnly,
            version: modal.version || undefined,
            note: modal.note || undefined,
          },
        });
        this.confirmModal = null;
        this.view.renderConfirmModal(null);
        return;
      }

      this.confirmModal = null;
      this.view.renderConfirmModal(null);

      const items = Array.isArray(this.duLieu?.items) ? this.duLieu.items : [];
      const resolvedIds = items
        .filter((item) =>
          String(item.id) === String(modal.notificationId)
          || (item.source === 'dataset-integrity' && item.ref_kind === 'dataset' && String(item.ref_id) === String(modal.datasetId))
        )
        .map((item) => item.id);
      const removedUnread = items.filter((item) => resolvedIds.includes(item.id) && !item.is_read).length;

      if (this.duLieu && Array.isArray(this.duLieu.items)) {
        this.duLieu.items = items.filter((item) => !resolvedIds.includes(item.id));
        this.duLieu.unread = Math.max(0, (Number(this.duLieu.unread) || 0) - removedUnread);
      }

      this.chiTietId = null;
      this.diff = null;
      this.resetSelectionState();
      this.bannerMessage = res?.message || 'Thông báo đã được giải quyết, đánh dấu đã đọc và ẩn khỏi danh sách.';
      this.view.capNhatBanner(this.bannerMessage);
      this.view.xoaMucDaGiaiQuyet(resolvedIds, this.duLieu?.unread ?? 0);
      window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
    } catch (loi) {
      modal.busy = false;
      modal.error = loi.message;
      this.view.renderConfirmModal(modal);
    }
  }

  ganSuKien() {
    const app = document.getElementById('app');
    if (!app) return;
    app.addEventListener('click', async (e) => {
      const pgBtn = e.target.closest('[data-trang]');
      if (pgBtn && !pgBtn.disabled) {
        if (e.detail > 0) pgBtn.blur();
        const next = Math.max(1, Number(pgBtn.dataset.trang) || 1);
        this.huong = next >= this.trang ? 'next' : 'prev';
        this.trang = next;
        this.render(true);
        return;
      }

      const nut = e.target.closest('[data-hanh-dong]');
      if (!nut) return;
      const hanhDong = nut.dataset.hanhDong;
      if (hanhDong === 'xem-chi-tiet-thong-bao') {
        await this.moChiTiet(nut.dataset.id);
      }
      if (hanhDong === 'tai-them-diff') {
        await this.taiThemDiff();
      }
      if (hanhDong === 'chon-tat-ca-diff') {
        this.doiChonTatCa();
      }
      if (hanhDong === 'mo-xac-nhan-khoi-phuc') {
        this.moXacNhan('restore');
      }
      if (hanhDong === 'mo-xac-nhan-giu-moi') {
        this.moXacNhan('promote');
      }
      if (hanhDong === 'dong-xac-nhan') {
        this.dongXacNhan();
      }
      if (hanhDong === 'lam-moi-thong-bao') {
        this.bannerMessage = '';
        await this.taiDanhSach();
      }
      if (hanhDong === 'doc-tat-ca-thong-bao') {
        await this.model.danhDauDaDoc(null);
        await this.taiDanhSach();
      }
      if (hanhDong === 'doc-thong-bao') {
        await this.model.danhDauDaDoc(nut.dataset.id);
        await this.taiDanhSach();
      }
    });
    app.addEventListener('change', async (e) => {
      const target = e.target;
      if (target instanceof Element && target.matches('[data-pg-size]')) {
        this.kichThuoc = Math.max(1, Number(target.value) || 8);
        this.trang = 1;
        this.huong = 'next';
        this.render(true);
        return;
      }
      if (!(target instanceof HTMLInputElement)) return;
      if (target.matches('[data-diff-row-check]')) {
        this.doiChonDong(target.dataset.diffRowCheck, target.checked);
        return;
      }
      if (target.matches('[data-diff-header-check]')) {
        this.selectionState.includeHeader = target.checked;
        this.view.capNhatTrangThaiChon({ diff: this.diff, selectionState: this.selectionState });
        return;
      }
      if (target.matches('[data-hanh-dong="doi-loc-dinh-dang"]')) {
        this.includeFormatOnly = target.checked;
        await this.taiLaiDiff();
      }
    });
    app.addEventListener('submit', async (e) => {
      const jumpForm = e.target.closest('[data-page-jump-form]');
      if (jumpForm) {
        e.preventDefault();
        const input = jumpForm.querySelector('[data-page-jump]');
        const max = Math.max(1, Number(input?.dataset.max) || 1);
        const next = Math.min(max, Math.max(1, Number(input?.value) || 1));
        this.huong = next >= this.trang ? 'next' : 'prev';
        this.trang = next;
        this.render(true);
        return;
      }

      const form = e.target.closest('[data-bieu-mau="xac-nhan-xu-ly-dataset"]');
      if (!form) return;
      e.preventDefault();
      await this.thucHienXacNhan(form);
    });
  }
}
