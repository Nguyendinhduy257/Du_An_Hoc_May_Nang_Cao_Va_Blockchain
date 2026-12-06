// View Dataset: đăng ký CSV, xem trạng thái hash và quản lý bản copy làm việc.

import { API_BASE } from '../common/Goi_API.js';
import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';
import { taoThanhPhanTrang, ganVienThuoc, kichHoatChuyenTrang } from '../common/Phan_Trang.js';

function docBanGhi(muc) {
  return {
    id: Number(muc.id),
    version: muc.version || '—',
    root: muc.root || '',
    soDong: Number(muc.row_count) || 0,
    onChain: Boolean(muc.on_chain),
    luc: muc.registered_at,
    note: muc.note || '',
    fileName: muc.original_filename || '',
    integrity: muc.integrity_status || 'unmanaged',
    scannedAt: muc.last_scanned_at,
    parentVersion: muc.parent_version || '',
  };
}

function trangThaiToanVen(status) {
  if (status === 'intact') return { label: 'Toàn vẹn', className: 'is-ok' };
  if (status === 'unmanaged') return { label: 'Chưa có file theo dõi', className: 'is-idle' };
  if (status === 'copy_modified') return { label: 'Bản copy đã đổi', className: 'is-alert' };
  if (status === 'original_modified') return { label: 'Bản gốc đã đổi', className: 'is-alert' };
  if (status === 'both_modified') return { label: 'Cả hai file đã đổi', className: 'is-alert' };
  if (status === 'missing_copy') return { label: 'Thiếu bản copy', className: 'is-alert' };
  if (status === 'missing_original') return { label: 'Thiếu bản gốc', className: 'is-alert' };
  if (status === 'missing_both') return { label: 'Thiếu cả hai file', className: 'is-alert' };
  return { label: 'Chưa quét', className: 'is-idle' };
}

export class TapDuLieuView {
  render({ duLieu, loi, uploadState, scanMessage, trang = 1, kichThuoc = 10, huong = 'next', animatePage = false }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = this.khungLoi(loi);
      return;
    }
    const danhSach = Array.isArray(duLieu) ? duLieu.map(docBanGhi) : [];
    app.innerHTML = this.khungDanhSach(danhSach, uploadState, scanMessage, trang, kichThuoc);
    ganVienThuoc(app);
    if (animatePage) {
      kichHoatChuyenTrang(app.querySelector('[data-dataset-table]'), huong, true);
    }
  }

  khungLoi(thongDiep) {
    return `
      <div class="dataset-page">
        <section class="card dataset-error hien-dan" style="--tre:0ms">
          <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
          <h2 class="card-title">Không tải được danh sách dataset</h2>
          <p class="state-text">${thoat(thongDiep)}</p>
          <button class="btn btn-primary" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </section>
      </div>`;
  }

  khungDanhSach(danhSach, uploadState = {}, scanMessage = '', trang = 1, kichThuoc = 10) {
    const dangTheoDoi = danhSach.filter((item) => item.integrity !== 'unmanaged').length;
    const biThayDoi = danhSach.filter((item) => item.integrity !== 'intact' && item.integrity !== 'unmanaged').length;
    const soDong = danhSach.reduce((total, item) => total + item.soDong, 0);
    const size = Math.max(1, Number(kichThuoc) || 10);
    const tongTrang = Math.max(1, Math.ceil(danhSach.length / size));
    const trangHienTai = Math.min(tongTrang, Math.max(1, Number(trang) || 1));
    const batDau = (trangHienTai - 1) * size;
    const danhSachTrang = danhSach.slice(batDau, batDau + size);
    const trangThaiDropzone = uploadState.kind === 'complete'
      ? ' is-complete'
      : uploadState.kind === 'error'
        ? ' is-error'
        : '';

    return `
      <div class="stack dataset-page">
        <section class="dataset-intro hien-dan" style="--tre:0ms">
          <div class="dataset-intro__copy">
            <p class="dataset-kicker">DATASET INTEGRITY</p>
            <h2 class="dataset-title">Bản gốc được giữ nguyên. Mọi thay đổi đều có dấu vết.</h2>
            <p class="dataset-lead">Đăng ký CSV để lưu SHA-256, tạo bản copy làm việc và đối chiếu tính toàn vẹn.</p>
          </div>
          <div class="dataset-intro__actions">
            <a class="btn" href="Thong_Bao.html">${bieuTuong('chuong', 14)} Thông báo</a>
            <button class="btn btn-primary" data-hanh-dong="quet-toan-bo">${bieuTuong('xac_minh', 14)} Quét tính toàn vẹn</button>
          </div>
        </section>

        <section class="card dataset-upload hien-dan" style="--tre:65ms" aria-labelledby="dataset-upload-title"
                 data-collapse-card="dataset-upload-form" data-collapse-summary="Tải lên CSV bản gốc & tạo bản copy theo dõi SHA-256">
          <div class="dataset-upload__heading">
            <div style="display:flex;align-items:flex-start;gap:12px;min-width:0">
              <span class="dataset-upload__icon">${bieuTuong('tap_du_lieu', 18)}</span>
              <div>
                <h2 class="card-title" id="dataset-upload-title">Đăng ký phiên bản CSV</h2>
                <p class="card-sub">File tải lên trở thành bản gốc bất biến; hệ thống tính hash và tạo bản copy riêng để thử nghiệm.</p>
              </div>
            </div>
          </div>

          <form class="dataset-upload__form" data-bieu-mau="dang-ky-dataset" novalidate>
            <div class="dataset-upload__fields">
              <div class="field">
                <label class="label" for="datasetVersion">Tên phiên bản <span>(không bắt buộc)</span></label>
                <input class="input" id="datasetVersion" name="version" maxlength="120" placeholder="Tự lấy từ tên file nếu để trống" />
              </div>
              <div class="field">
                <label class="label" for="datasetNote">Ghi chú <span>(không bắt buộc)</span></label>
                <input class="input" id="datasetNote" name="note" maxlength="500" placeholder="Ví dụ: bản kiểm tra tính toàn vẹn" />
              </div>
            </div>

            <label class="dataset-dropzone${trangThaiDropzone}" for="datasetCsvFile">
              <input class="dataset-file-input" id="datasetCsvFile" name="file" type="file" accept=".csv,text/csv" required />
              <span class="dataset-dropzone__symbol">${bieuTuong('tai_len', 22)}</span>
              <span class="dataset-dropzone__text">
                <strong>Thả file CSV vào đây</strong>
                <span>hoặc chọn file từ thiết bị · tối đa 64 MB</span>
              </span>
              <span class="dataset-dropzone__button">Chọn file CSV</span>
            </label>

            <div class="dataset-upload__footer">
              <p class="dataset-upload-status" data-upload-status data-state="${thoat(uploadState.kind || 'idle')}" role="status" aria-live="polite">
                ${thoat(uploadState.message || 'Chọn file CSV để đăng ký phiên bản mới.')}
              </p>
              <button class="btn btn-primary" type="submit">${bieuTuong('them', 14)} Đăng ký CSV</button>
            </div>
            <p class="form-error dataset-upload-error" data-loi="dang-ky" role="alert" hidden></p>
          </form>
        </section>

        <div class="dataset-scan-status hien-dan" style="--tre:130ms" data-scan-status data-state="idle" role="status" aria-live="polite">
          <span class="dataset-scan-status__dot" aria-hidden="true"></span>
          <span>${thoat(scanMessage || 'Quét nền tự động mỗi 5 phút; cảnh báo được tạo khi hash thay đổi.')}</span>
        </div>

        <section class="stat-grid cols-3 dataset-stats" aria-label="Tổng quan dataset">
          ${this.theChiSo('Phiên bản đã đăng ký', danhSach.length, 'Mỗi phiên bản có một SHA-256 riêng', false, 180)}
          ${this.theChiSo('Đang được theo dõi', dangTheoDoi, 'Có bản gốc và bản copy trên hệ thống', false, 235)}
          ${this.theChiSo('Sai lệch phát hiện', biThayDoi, 'Dataset cần được xem trong mục Thông báo', biThayDoi > 0, 290)}
        </section>

        <div class="stat-breathing" aria-hidden="true"><span class="stat-breathing__line"></span></div>

        <section class="card dataset-table-card hien-dan" style="--tre:350ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Phiên bản dataset</h2>
              <p class="card-sub">${so(soDong)} dòng dữ liệu · dữ liệu gốc không bị thay đổi khi chỉnh sửa bản copy · Khi sửa bằng Excel hãy lưu dạng <strong>CSV UTF-8 (*.csv)</strong> để tránh lỗi <code>???</code>.</p>
            </div>
          </div>
          ${danhSach.length
            ? `${this.bangDanhSach(danhSachTrang)}${taoThanhPhanTrang({
                trang: trangHienTai,
                tongTrang,
                batDau,
                tongKetQua: danhSach.length,
                kichThuoc: size,
                nhan: 'dataset',
                khoa: 'dataset-list',
                cacKichThuoc: [5, 10, 20, 50],
              })}`
            : this.khungTrong()}
        </section>
      </div>`;
  }

  theChiSo(nhan, giaTri, ghiChu, canhBao = false, tre = 0) {
    return `
      <article class="stat dataset-stat hien-dan${canhBao ? ' dataset-stat--alert' : ''}" style="--tre:${tre}ms">
        <p class="stat-label">${thoat(nhan)}</p>
        <p class="stat-value" data-dem-so="${Number(giaTri) || 0}">${so(giaTri)}</p>
        <p class="stat-meta">${thoat(ghiChu)}</p>
      </article>`;
  }

  khungTrong() {
    return `
      <div class="state dataset-empty hien-dan" style="--tre:380ms">
        <span class="state-icon">${bieuTuong('tap_du_lieu', 18)}</span>
        <p class="state-title">Chưa có phiên bản dataset</p>
        <p class="state-text">Tải CSV lên để lưu bản gốc, tạo copy và bắt đầu theo dõi SHA-256.</p>
      </div>`;
  }

  bangDanhSach(danhSach) {
    return `
      <div class="table-wrap dataset-table-wrap">
        <table class="table dataset-table" data-dataset-table>
          <thead>
            <tr>
              <th>Phiên bản / file</th>
              <th>SHA-256 đã đăng ký</th>
              <th>Dòng</th>
              <th>Tính toàn vẹn</th>
              <th>Đăng ký lúc</th>
              <th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            ${danhSach.map((item, index) => this.hangDataset(item, index)).join('')}
          </tbody>
        </table>
      </div>`;
  }

  hangDataset(item, index = 0) {
    const integrity = trangThaiToanVen(item.integrity);
    const coCopy = item.integrity !== 'unmanaged';
    const downloadGoc = `${API_BASE}/dataset/${encodeURIComponent(item.id)}/original`;
    const downloadCopy = `${API_BASE}/dataset/${encodeURIComponent(item.id)}/copy`;

    return `
      <tr class="dataset-row hien-dan" style="--tre:${390 + Math.min(index, 10) * 40}ms">
        <td>
          <span class="cell-strong">${thoat(item.version)}</span>
          ${item.parentVersion ? `<span class="cell-sub">Kế thừa từ ${thoat(item.parentVersion)}</span>` : ''}
          <span class="cell-sub">${thoat(item.fileName || 'Chưa lưu file CSV')}</span>
          ${item.note ? `<span class="cell-sub">${thoat(item.note)}</span>` : ''}
        </td>
        <td>
          <div class="entry-hash cell-hash dataset-hash">
            <code class="hash">${thoat(rutGonHash(item.root))}</code>
            ${item.root ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(item.root)}" title="Sao chép SHA-256" aria-label="Sao chép SHA-256">${bieuTuong('sao_chep', 13)}</button>
              <a class="icon-btn" href="Xac_Minh.html?hash=${encodeURIComponent(item.root)}" title="Tra cứu SHA-256" aria-label="Tra cứu SHA-256">${bieuTuong('xac_minh', 13)}</a>` : ''}
          </div>
        </td>
        <td class="cell-num">${so(item.soDong)}</td>
        <td>
          <span class="dataset-integrity ${integrity.className}">
            <span class="dataset-integrity__dot" aria-hidden="true"></span>${thoat(integrity.label)}
          </span>
          ${item.scannedAt ? `<span class="cell-sub">Quét ${thoat(thoiDiem(item.scannedAt))}</span>` : ''}
        </td>
        <td class="cell-muted cell-num">${thoat(thoiDiem(item.luc))}</td>
        <td>
          ${coCopy ? `
            <div class="dataset-row-actions">
              <a class="dataset-action" href="${thoat(downloadGoc)}" download>${bieuTuong('tai_xuong', 13)} Gốc</a>
              <a class="dataset-action" href="${thoat(downloadCopy)}" download>${bieuTuong('tai_xuong', 13)} Copy</a>
              <label class="dataset-action dataset-action--upload">
                ${bieuTuong('tai_len', 13)} Nạp bản đã sửa
                <input class="dataset-copy-input" id="dataset-copy-${item.id}" type="file" accept=".csv,text/csv" data-copy-upload="${item.id}" aria-label="Nạp bản copy đã chỉnh sửa cho ${thoat(item.version)}" />
              </label>
              <button class="dataset-action" type="button" data-hanh-dong="quet-dataset" data-id="${item.id}">${bieuTuong('xac_minh', 13)} Quét</button>
            </div>` : '<span class="cell-sub">Tải lại CSV để tạo bản copy được theo dõi.</span>'}
        </td>
      </tr>`;
  }

  capNhatUpload(state) {
    const status = document.querySelector('[data-upload-status]');
    const dropzone = document.querySelector('.dataset-dropzone');
    if (status) {
      status.dataset.state = state.kind || 'idle';
      status.textContent = state.message || '';
    }
    if (dropzone) {
      dropzone.classList.toggle('is-processing', state.kind === 'processing');
      dropzone.classList.toggle('is-complete', state.kind === 'complete');
      dropzone.classList.toggle('is-error', state.kind === 'error');
    }
  }

  capNhatQuet(message, state = 'idle') {
    const status = document.querySelector('[data-scan-status]');
    if (!status) return;
    status.dataset.state = state;
    const text = status.querySelector('span:last-child');
    if (text) text.textContent = message;
  }

  hienLoiForm(thongDiep) {
    const error = document.querySelector('[data-loi="dang-ky"]');
    if (!error) return;
    error.textContent = thongDiep || '';
    error.hidden = !thongDiep;
  }

  datTrangThaiNut(nut, dangChay) {
    if (nut) nut.disabled = dangChay;
  }
}
