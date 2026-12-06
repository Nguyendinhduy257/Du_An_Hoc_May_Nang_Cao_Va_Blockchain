// View Thông báo: hiển thị danh sách, chi tiết và đối chiếu dataset khi cần.
import { thoat, ngay } from '../common/Dinh_Dang.js';
import { taoThanhPhanTrang, ganVienThuoc, kichHoatChuyenTrang } from '../common/Phan_Trang.js';
import { moLop, dongLop } from '../common/Hop_Thoai.js';

const NHAN_TRANG_THAI = {
  intact: 'Đang khớp bản gốc',
  copy_modified: 'Bản copy hiện tại đã thay đổi',
  original_modified: 'Bản gốc đã thay đổi',
  both_modified: 'Cả hai bản đều đã thay đổi',
  missing_copy: 'Thiếu bản đang theo dõi',
  missing_original: 'Thiếu bản gốc',
  missing_both: 'Không tìm thấy cả hai file',
};

export class ThongBaoView {
  render({ dangTai, loi, duLieu, chiTietId, diff, diffDangTai, diffDangTaiThem, diffLoi, selectionState, bannerMessage, trang = 1, kichThuoc = 8, huong = 'next', animatePage = false }) {
    const app = document.getElementById('app');
    if (!app) return;
    if (dangTai) {
      app.innerHTML = `
        <div class="stack notification-page">
          <div class="card">
            <div class="card-body">
              <div class="skeleton skeleton-line w-40"></div>
              <div class="skeleton skeleton-line w-90" style="margin-top:12px"></div>
              <div class="skeleton skeleton-line w-70" style="margin-top:10px"></div>
            </div>
          </div>
        </div>`;
      return;
    }
    if (loi) {
      app.innerHTML = `<div class="card hien-dan" style="--tre:0ms"><div class="card-body" style="color:#b91c1c">${thoat(loi)}</div></div>`;
      return;
    }
    const items = Array.isArray(duLieu?.items) ? duLieu.items : (Array.isArray(duLieu) ? duLieu : []);
    const unread = Number(duLieu?.unread ?? items.filter((i) => !i.is_read).length) || 0;
    const size = Math.max(1, Number(kichThuoc) || 8);
    const tongTrang = Math.max(1, Math.ceil(items.length / size));
    const safePage = Math.min(tongTrang, Math.max(1, Number(trang) || 1));
    const batDau = (safePage - 1) * size;
    const pageItems = items.slice(batDau, batDau + size);

    app.innerHTML = `
      <div class="stack notification-page">
        <div class="card notification-header-card hien-dan" style="--tre:0ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Thông báo hệ thống</h2>
              <p class="card-sub" data-notification-sub>Tóm tắt cảnh báo tại đây; mở chi tiết khi cần. Chưa đọc: ${unread}</p>
            </div>
            <div class="notification-actions">
              <button class="btn btn-sm" data-hanh-dong="doc-tat-ca-thong-bao">Đánh dấu đã đọc tất cả</button>
              <button class="btn btn-sm" data-hanh-dong="lam-moi-thong-bao">Làm mới</button>
            </div>
          </div>
        </div>
        <div class="notification-banner" data-notification-banner ${bannerMessage ? '' : 'hidden'} role="status" aria-live="polite">
          ${bannerMessage ? thoat(bannerMessage) : ''}
        </div>
        <div class="notification-list-wrap" data-notification-list-wrap>
          ${items.length ? `
            <div class="notification-list" data-sys-notice-list>
              ${pageItems.map((n, index) => this._item(n, {
                isOpen: String(n.id) === String(chiTietId),
                diff,
                diffDangTai,
                diffDangTaiThem,
                diffLoi,
                selectionState,
              }, index)).join('')}
            </div>
            <div class="card" style="margin-top:14px">
              ${taoThanhPhanTrang({
                trang: safePage,
                tongTrang,
                batDau,
                tongKetQua: items.length,
                kichThuoc: size,
                nhan: 'thông báo',
                khoa: 'sys-notifications',
                cacKichThuoc: [8, 15, 30],
              })}
            </div>
          ` : this.khungTrong()}
        </div>
      </div>
      <div id="notification-confirm-root"></div>`;
    ganVienThuoc(app);
    if (animatePage) {
      kichHoatChuyenTrang(app.querySelector('[data-sys-notice-list]'), huong, true);
    }
  }

  khungTrong() {
    return `<div class="card hien-dan" style="--tre:60ms"><div class="card-body"><p class="muted">Chưa có thông báo.</p></div></div>`;
  }

  capNhatBanner(message) {
    const banner = document.querySelector('[data-notification-banner]');
    if (!banner) return;
    banner.textContent = message || '';
    banner.hidden = !message;
  }

  capNhatSoChuaDoc(unread) {
    const sub = document.querySelector('[data-notification-sub]');
    if (sub) {
      sub.textContent = `Tóm tắt cảnh báo tại đây; mở chi tiết khi cần. Chưa đọc: ${Number(unread) || 0}`;
    }
  }

  xoaMucDaGiaiQuyet(resolvedIds, unread) {
    const ids = new Set((resolvedIds || []).map((id) => String(id)));
    document.querySelectorAll('.notification-item[data-notification-id]').forEach((article) => {
      if (!ids.has(article.dataset.notificationId)) return;
      article.classList.add('is-resolving');
      window.setTimeout(() => {
        article.remove();
        const list = document.querySelector('.notification-list');
        if (list && list.children.length === 0) {
          const wrap = document.querySelector('[data-notification-list-wrap]');
          if (wrap) {
            wrap.innerHTML = `<div class="card"><div class="card-body"><p class="muted">Chưa có thông báo.</p></div></div>`;
          }
        }
      }, 240);
    });
    this.capNhatSoChuaDoc(unread);
  }

  capNhatChiTiet({ chiTietId, duLieu, diff, diffDangTai, diffDangTaiThem, diffLoi, selectionState }) {
    const items = Array.isArray(duLieu?.items) ? duLieu.items : (Array.isArray(duLieu) ? duLieu : []);
    const itemById = new Map(items.map((n) => [String(n.id), n]));
    document.querySelectorAll('.notification-item[data-notification-id]').forEach((article) => {
      const id = article.dataset.notificationId;
      const isOpen = chiTietId !== null && chiTietId !== undefined && String(id) === String(chiTietId);
      const btn = article.querySelector('[data-hanh-dong="xem-chi-tiet-thong-bao"]');
      const detail = article.querySelector('.notification-detail');
      if (btn) {
        btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        btn.textContent = isOpen ? 'Ẩn chi tiết' : 'Xem chi tiết';
      }
      if (detail) {
        detail.hidden = !isOpen;
        if (isOpen) {
          const n = itemById.get(String(id));
          detail.innerHTML = n
            ? this._detail(n, { diff, diffDangTai, diffDangTaiThem, diffLoi, selectionState })
            : '';
        } else {
          detail.innerHTML = '';
        }
      }
    });
  }

  capNhatTrangThaiChon({ diff, selectionState }) {
    if (!diff || !selectionState) return;
    const total = Number(diff.changed_rows_total) || 0;
    const selectedCount = this._demDaChon(diff, selectionState);
    const allSelected = total > 0 && selectedCount >= total;
    const headerChanges = Array.isArray(diff.header_changes) ? diff.header_changes : [];
    const canPromote = selectedCount > 0 || (headerChanges.length > 0 && selectionState.includeHeader);

    document.querySelectorAll('[data-diff-row-check]').forEach((input) => {
      const rowNum = Number(input.dataset.diffRowCheck);
      input.checked = this._laDongDuocChon(rowNum, selectionState);
    });

    const toggleBtn = document.querySelector('[data-hanh-dong="chon-tat-ca-diff"]');
    if (toggleBtn) {
      toggleBtn.textContent = allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả';
      toggleBtn.setAttribute('aria-pressed', allSelected ? 'true' : 'false');
    }

    const counter = document.querySelector('[data-diff-selected-count]');
    if (counter) {
      counter.textContent = `Đã chọn ${selectedCount}/${total} dòng thay đổi`;
    }

    const promoteBtn = document.querySelector('[data-hanh-dong="mo-xac-nhan-giu-moi"]');
    if (promoteBtn) {
      promoteBtn.disabled = !canPromote;
    }
  }

  renderConfirmModal(modalState) {
    const root = document.getElementById('notification-confirm-root');
    if (!root) return;
    if (!modalState) {
      root.innerHTML = '';
      dongLop(null, { key: 'notification-confirm' });
      return;
    }

    const wasOpen = Boolean(root.querySelector('[data-notification-confirm-modal]'));
    const isPromote = modalState.kind === 'promote';
    const busy = Boolean(modalState.busy);
    const error = modalState.error || '';
    const diff = modalState.diff || {};
    const selectedCount = Number(modalState.selectedCount) || 0;
    const headerNote = modalState.includeHeader && Array.isArray(diff.header_changes) && diff.header_changes.length
      ? ' kèm thay đổi tên cột'
      : '';

    root.innerHTML = `
      <div class="ui-overlay${wasOpen ? '' : ' is-entering'}" data-notification-confirm-modal>
        <button type="button" class="ui-overlay__backdrop" ${busy ? 'disabled' : 'data-hanh-dong="dong-xac-nhan"'} aria-label="Đóng"></button>
        <section class="ui-modal ui-modal--md ${isPromote ? 'ui-modal--info' : 'ui-modal--warning'}" role="dialog" aria-modal="true" aria-labelledby="confirm-dialog-title">
          <header class="ui-modal__head">
            <span class="ui-modal__icon" aria-hidden="true">${isPromote ? '&#10003;' : '&#8634;'}</span>
            <div class="ui-modal__titles">
              <p class="ui-modal__eyebrow">Toàn vẹn Dataset</p>
              <h2 class="ui-modal__title" id="confirm-dialog-title">
                ${isPromote ? 'Xác nhận giữ làm bản gốc mới' : 'Xác nhận khôi phục về bản gốc'}
              </h2>
              <p class="ui-modal__sub">${thoat(diff.file_name || '')} · ${thoat(diff.version || '')}</p>
            </div>
            <button type="button" class="ui-modal__close" data-hanh-dong="dong-xac-nhan" ${busy ? 'disabled' : ''} aria-label="Đóng">&times;</button>
          </header>
          <form data-bieu-mau="xac-nhan-xu-ly-dataset" novalidate>
            <div class="ui-modal__body ui-modal__body--flush">
              ${isPromote ? `
                <div class="notification-confirm-note">
                  <p><strong>Nguyên tắc Append-only (chuẩn Blockchain):</strong> Bản gốc cũ <code>${thoat(diff.version || '')}</code> và mã SHA-256 cũ được <strong>giữ nguyên bất biến</strong>. Hệ thống sẽ tạo một phiên bản gốc mới từ <strong>${selectedCount} dòng</strong> đã chọn${thoat(headerNote)}.</p>
                </div>
                <div class="field" style="margin-top:12px">
                  <label class="label" for="confirmNewVersion">Tên phiên bản mới</label>
                  <input class="input" id="confirmNewVersion" name="version" maxlength="120"
                         value="${thoat(modalState.version || diff.suggested_version || '')}"
                         placeholder="${thoat(diff.suggested_version || 'vd: v1-rev2')}" ${busy ? 'disabled' : ''} />
                </div>
                <div class="field">
                  <label class="label" for="confirmNewNote">Ghi chú phiên bản (không bắt buộc)</label>
                  <input class="input" id="confirmNewNote" name="note" maxlength="500"
                         value="${thoat(modalState.note || '')}"
                         placeholder="Ví dụ: Đã duyệt cập nhật dữ liệu mới" ${busy ? 'disabled' : ''} />
                </div>
              ` : `
                <div class="notification-confirm-note">
                  <p>Thao tác này sẽ ghi đè <strong>bản copy làm việc</strong> về giống hệt <strong>bản gốc bất biến</strong> đã đăng ký SHA-256. File gốc và hash lịch sử không bị thay đổi.</p>
                </div>
              `}
              <p class="notification-confirm-sub">Sau khi xác nhận, thông báo này sẽ tự động được đánh dấu đã đọc, giải quyết và ẩn khỏi danh sách thông báo.</p>
              ${error ? `<p class="form-error" role="alert">${thoat(error)}</p>` : ''}
            </div>
            <footer class="ui-modal__foot">
              <button type="button" class="ui-btn ui-btn--ghost" data-hanh-dong="dong-xac-nhan" ${busy ? 'disabled' : ''}>Hủy</button>
              <button type="submit" class="ui-btn ui-btn--primary" ${busy ? 'disabled' : ''}>
                ${busy ? 'Đang xử lý...' : (isPromote ? 'Xác nhận tạo bản gốc mới' : 'Xác nhận khôi phục')}
              </button>
            </footer>
          </form>
        </section>
      </div>`;

    const overlay = root.querySelector('[data-notification-confirm-modal]');
    moLop(overlay, {
      key: 'notification-confirm',
      autoFocus: !wasOpen,
      dismiss: () => {
        if (!busy) overlay?.querySelector('[data-hanh-dong="dong-xac-nhan"]')?.click();
      },
    });
  }

  _item(n, detailState, index = 0) {
    const level = String(n.level || 'info').toLowerCase();
    const urgent = ['urgent', 'critical', 'error'].includes(level);
    const severity = urgent ? 'is-urgent' : level === 'warning' ? 'is-warning' : 'is-info';
    const badge = urgent ? 'Khẩn cấp' : level === 'warning' ? 'Cảnh báo' : 'Thông tin';
    const id = thoat(n.id);
    const isOpen = detailState.isOpen;
    const detailId = `notification-detail-${id}`;
    return `
      <article class="notification-item hien-dan ${severity} ${n.is_read ? 'is-read' : 'is-unread'}"
               data-notification-id="${id}"
               style="--tre:${Math.min(index, 10) * 55 + 60}ms">
        <div class="notification-item__layout">
          <div class="notification-item__content">
            <div class="notification-item__meta">
              <span class="chip chip-sm notification-item__badge ${urgent ? 'is-urgent' : ''}">${thoat(badge)}</span>
              ${!n.is_read ? '<span class="chip chip-sm">Chưa đọc</span>' : ''}
              <span class="notification-item__time">${thoat(ngay(n.created_at))}</span>
            </div>
            <h3 class="notification-item__title">${thoat(n.title || 'Thông báo')}</h3>
            <p class="notification-item__message">${thoat(n.message || '')}</p>
          </div>
          <div class="notification-item__actions">
            <button class="btn btn-sm" type="button" data-hanh-dong="xem-chi-tiet-thong-bao"
                    data-id="${id}" aria-expanded="${isOpen ? 'true' : 'false'}"
                    aria-controls="${detailId}">
              ${isOpen ? 'Ẩn chi tiết' : 'Xem chi tiết'}
            </button>
            ${!n.is_read ? `<button class="btn btn-sm" type="button" data-hanh-dong="doc-thong-bao" data-id="${id}">Đã đọc</button>` : ''}
          </div>
        </div>
        <section class="notification-detail" id="${detailId}" ${isOpen ? '' : 'hidden'}
                 aria-label="Chi tiết thông báo">
          ${isOpen ? this._detail(n, detailState) : ''}
        </section>
      </article>`;
  }

  _detail(n, { diff, diffDangTai, diffDangTaiThem, diffLoi, selectionState }) {
    const source = n.source || 'Không ghi nhận';
    const reference = [n.ref_kind, n.ref_id].filter(Boolean).join(' · ') || 'Không có';
    const datasetAlert = n.source === 'dataset-integrity'
      && n.ref_kind === 'dataset'
      && Number(n.ref_id) > 0;
    return `
      <div class="notification-detail__content">
        <h4>Chi tiết thông báo</h4>
        <dl class="notification-detail__meta">
          <div><dt>Thời điểm</dt><dd>${thoat(ngay(n.created_at))}</dd></div>
          <div><dt>Nguồn</dt><dd>${thoat(source)}</dd></div>
          <div><dt>Đối tượng</dt><dd>${thoat(reference)}</dd></div>
        </dl>
        ${datasetAlert
          ? this._datasetDiff({ diff, diffDangTai, diffDangTaiThem, diffLoi, selectionState })
          : ''}
      </div>`;
  }

  _laDongDuocChon(rowNum, selectionState) {
    if (!selectionState) return false;
    const key = Number(rowNum);
    return selectionState.selectAllMode
      ? !selectionState.excludedRows.has(key)
      : selectionState.selectedRows.has(key);
  }

  _demDaChon(diff, selectionState) {
    if (!diff || !selectionState) return 0;
    const total = Number(diff.changed_rows_total) || 0;
    if (!total) return 0;
    if (selectionState.selectAllMode) {
      return Math.max(0, total - selectionState.excludedRows.size);
    }
    return selectionState.selectedRows.size;
  }

  _datasetDiff({ diff, diffDangTai, diffDangTaiThem, diffLoi, selectionState }) {
    if (diffDangTai) {
      return `<div class="notification-diff__state" role="status">Đang so sánh bản đang theo dõi với bản gốc...</div>`;
    }
    if (diffLoi && !diff) {
      return `<div class="notification-diff__state is-error" role="alert">
        Không tải được nội dung đối chiếu: ${thoat(diffLoi)}
      </div>`;
    }
    if (!diff) return '';

    const status = NHAN_TRANG_THAI[diff.integrity_status] || 'Không xác định';
    const hasFiles = diff.original_exists && diff.copy_exists;
    const changedRows = Number(diff.changed_rows_total) || 0;
    const changedCells = Number(diff.changed_cells_total) || 0;
    const formatOnlyRows = Number(diff.format_only_rows_total) || 0;
    const includeFormatOnly = Boolean(diff.include_format_only);
    const headerChanges = Array.isArray(diff.header_changes) ? diff.header_changes : [];
    const rows = Array.isArray(diff.changed_rows) ? diff.changed_rows : [];
    const noDifferences = hasFiles && changedRows === 0 && headerChanges.length === 0 && formatOnlyRows === 0;
    const onlyFormatDiff = hasFiles && changedRows === 0 && headerChanges.length === 0 && formatOnlyRows > 0 && !includeFormatOnly;
    const sel = selectionState || { selectAllMode: false, selectedRows: new Set(), excludedRows: new Set(), includeHeader: true };
    const selectedCount = this._demDaChon(diff, sel);
    const allSelected = changedRows > 0 && selectedCount >= changedRows;
    const canPromote = selectedCount > 0 || (headerChanges.length > 0 && sel.includeHeader);
    const showResolveActions = hasFiles && diff.integrity_status !== 'intact';

    return `
      <section class="notification-diff" aria-label="Đối chiếu tính toàn vẹn dataset">
        <div class="notification-diff__heading">
          <div>
            <h4>Đối chiếu với bản gốc đã đăng ký</h4>
            <p>${thoat(diff.file_name || '')} · ${thoat(diff.version || '')}</p>
          </div>
          <span class="notification-diff__status ${diff.integrity_status === 'intact' ? 'is-intact' : 'is-changed'}">
            ${thoat(status)}
          </span>
        </div>
        ${!hasFiles
          ? `<p class="notification-diff__state is-error">Không đủ hai file để tạo bảng đối chiếu.</p>`
          : `
            <p class="notification-diff__summary">
              ${noDifferences
                ? 'Bản copy hiện tại đang khớp với bản gốc.'
                : onlyFormatDiff
                  ? `Không có thay đổi nội dung dữ liệu. Chỉ phát hiện ${formatOnlyRows} dòng khác định dạng số (ví dụ rating 5.0 ↔ 5) làm đổi SHA-256 của file.`
                  : `${changedRows} dòng dữ liệu và ${changedCells} trường khác nhau. So sánh theo vị trí dòng và cột.`}
            </p>
            ${formatOnlyRows > 0 ? `
              <div class="notification-diff__format-bar">
                <span>${includeFormatOnly
                  ? `Đang hiển thị cả ${formatOnlyRows} dòng chỉ khác định dạng số (ví dụ 5.0 ↔ 5).`
                  : `Đã lọc riêng ${formatOnlyRows} dòng chỉ khác định dạng số (ví dụ 5.0 ↔ 5) để tránh nhầm lẫn.`}</span>
                <label class="notification-diff__format-toggle">
                  <input type="checkbox" data-hanh-dong="doi-loc-dinh-dang" ${includeFormatOnly ? 'checked' : ''} />
                  <span>Hiện khác biệt định dạng số</span>
                </label>
              </div>
            ` : ''}
            ${showResolveActions ? `
              <div class="notification-diff__decision-bar">
                <div class="notification-diff__decision-info">
                  ${rows.length ? `<span class="notification-diff__selected-count" data-diff-selected-count>Đã chọn ${selectedCount}/${changedRows} dòng thay đổi</span>` : '<span>Chọn hướng xử lý cho sai lệch của bản copy.</span>'}
                </div>
                <div class="notification-diff__decision-actions">
                  ${rows.length ? `
                    <button class="btn btn-sm" type="button" data-hanh-dong="chon-tat-ca-diff" aria-pressed="${allSelected ? 'true' : 'false'}">
                      ${allSelected ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                    </button>
                  ` : ''}
                  <button class="btn btn-sm" type="button" data-hanh-dong="mo-xac-nhan-khoi-phuc">Khôi phục về bản gốc</button>
                  <button class="btn btn-sm btn-primary" type="button" data-hanh-dong="mo-xac-nhan-giu-moi" ${canPromote ? '' : 'disabled'}>Giữ làm bản gốc mới</button>
                </div>
              </div>
            ` : ''}
            ${(headerChanges.length || rows.length) ? `
              <div class="notification-diff__columns" aria-hidden="true">
                <span>Bản copy hiện tại · được theo dõi</span>
                <span>Bản gốc · lúc đăng ký hash</span>
              </div>
            ` : ''}
            ${headerChanges.length ? this._headerDiff(headerChanges, sel.includeHeader) : ''}
            ${rows.length ? `
              <div class="notification-diff__tree">
                ${rows.map((row) => this._diffRow(row, this._laDongDuocChon(row.row, sel))).join('')}
              </div>
            ` : ''}
            ${diff.has_more ? `
              <button class="btn btn-sm notification-diff__more" type="button"
                      data-hanh-dong="tai-them-diff" ${diffDangTaiThem ? 'disabled' : ''}>
                ${diffDangTaiThem ? 'Đang tải...' : 'Tải thêm dòng thay đổi'}
              </button>
            ` : ''}
            ${diffLoi ? `<p class="notification-diff__state is-error" role="alert">${thoat(diffLoi)}</p>` : ''}
            <details class="notification-diff__hashes">
              <summary>Xem dấu vân tay SHA-256</summary>
              <dl>
                <div><dt>Hash đăng ký</dt><dd>${thoat(diff.expected_sha256 || 'Không có')}</dd></div>
                <div><dt>Hash bản copy hiện tại</dt><dd>${thoat(diff.copy_sha256 || 'Không có')}</dd></div>
                <div><dt>Hash bản gốc hiện tại</dt><dd>${thoat(diff.original_sha256 || 'Không có')}</dd></div>
                <div><dt>Số dòng dữ liệu</dt><dd>Bản theo dõi: ${Number(diff.copy_rows) || 0} · Bản gốc: ${Number(diff.original_rows) || 0}</dd></div>
              </dl>
            </details>
          `}
      </section>`;
  }

  _headerDiff(changes, includeHeader = true) {
    return `
      <div class="notification-diff__row-item">
        <label class="notification-diff__row-check" title="Áp dụng thay đổi tên cột">
          <input type="checkbox" data-diff-header-check ${includeHeader ? 'checked' : ''} />
        </label>
        <details class="notification-diff__schema">
          <summary class="notification-diff__summary-row">
            <span>${changes.length} tên cột thay đổi</span>
          </summary>
          <div class="notification-diff__fields">
            ${changes.map((field) => this._field({
              name: `Tên cột ${field.column}`,
              copy_value: field.copy_value,
              original_value: field.original_value,
            })).join('')}
          </div>
        </details>
      </div>`;
  }

  _diffRow(row, checked = false) {
    const kind = row.kind === 'added' ? 'Dòng mới'
      : row.kind === 'removed' ? 'Dòng bị thiếu'
        : 'Dòng thay đổi';
    const rowNum = Number(row.row) || 0;
    return `
      <div class="notification-diff__row-item">
        <label class="notification-diff__row-check" title="Chọn giữ dòng này làm bản gốc mới">
          <input type="checkbox" data-diff-row-check="${rowNum}" ${checked ? 'checked' : ''} />
        </label>
        <details class="notification-diff__row${row.format_only ? ' is-format-only' : ''}">
          <summary class="notification-diff__summary-row">
            <span class="notification-diff__row-label">${kind} · dữ liệu ${rowNum} (CSV dòng ${rowNum + 1}) · ${row.fields.length} trường</span>
            ${row.format_only ? '<span class="notification-diff__format-tag">Chỉ khác định dạng số</span>' : ''}
          </summary>
          <div class="notification-diff__fields">
            ${row.fields.map((field) => this._field(field)).join('')}
          </div>
        </details>
      </div>`;
  }

  _field(field) {
    return `
      <div class="notification-diff__field">
        <div class="notification-diff__field-head">
          <strong class="notification-diff__field-name">${thoat(field.name || `Cột ${field.column}`)}</strong>
          ${field.format_only ? '<span class="notification-diff__format-tag">Khác định dạng số (giá trị tương đương)</span>' : ''}
        </div>
        <div class="notification-diff__values">
          ${this._value(field.copy_value, 'copy')}
          ${this._value(field.original_value, 'original')}
        </div>
      </div>`;
  }

  _value(item, side) {
    const value = item?.value;
    const display = value === null || value === undefined
      ? '∅ — không có giá trị'
      : String(value);
    return `
      <div class="notification-diff__value is-${side}">
        <span>${side === 'copy' ? 'Bản copy hiện tại' : 'Bản gốc lúc đăng ký'}</span>
        <pre>${thoat(display)}</pre>
        ${item?.truncated ? '<small>Giá trị được rút gọn để hiển thị.</small>' : ''}
      </div>`;
  }
}
