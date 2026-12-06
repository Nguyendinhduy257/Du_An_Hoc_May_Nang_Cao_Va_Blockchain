// View Provenance: 3 chỉ số, bảng sự kiện nguồn gốc có tìm kiếm, drawer hiển thị chuỗi hash của một review.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';
import { taoThanhPhanTrang, ganVienThuoc } from '../common/Phan_Trang.js';
import { moLop, dongLop } from '../common/Hop_Thoai.js';

const TEN_HANH_DONG = {
  created: 'Tạo bản ghi',
  stamped: 'Đóng dấu thời gian',
  hashed: 'Tính hash',
  batched: 'Gộp vào lô',
  anchored: 'Ghi sổ hash',
  updated: 'Cập nhật',
};

function docSuKien(muc) {
  const hanhDong = String(muc.action || muc.hanh_dong || muc.event || '').toLowerCase();
  return {
    id: muc.id ?? muc.event_id ?? '',
    reviewId: String(muc.review_id ?? muc.reviewId ?? muc.ma_review ?? ''),
    batchId: muc.batch_id || muc.batch || muc.ma_lo || '',
    hanhDong,
    tenHanhDong: TEN_HANH_DONG[hanhDong] || muc.action || muc.hanh_dong || 'Sự kiện',
    actor: muc.actor || muc.nguoi_thuc_hien || '—',
    hash: muc.hash || muc.hash_value || muc.event_hash || '',
    hashTruoc: muc.prev_hash || muc.previous_hash || muc.hash_truoc || '',
    luc: muc.created_at || muc.timestamp || muc.thoi_diem,
    onChain: Boolean(muc.on_chain ?? muc.da_ghi),
  };
}

function docChuoi(duLieu) {
  const mang = Array.isArray(duLieu) ? duLieu : Array.isArray(duLieu?.events) ? duLieu.events : [];
  return mang.map(docSuKien).sort((a, b) => new Date(a.luc || 0) - new Date(b.luc || 0));
}

export class NguonGocView {
  render({ duLieu, loi, tuKhoa = '', trang = 1, kichThuoc = 10, huong = 'next' }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = this.khungLoi(loi);
      return;
    }
    if (!duLieu) {
      app.innerHTML = this.khungDangTai();
      return;
    }
    app.innerHTML = this.khungDanhSach(duLieu, tuKhoa, trang, kichThuoc);
    ganVienThuoc(app);
    const table = app.querySelector('[data-bang-nguon]');
    if (table) {
      table.dataset.pageTransition = 'true';
      table.dataset.direction = huong;
      table.querySelectorAll('tbody tr[data-hanh-dong]').forEach((row, index) => row.style.setProperty('--row-delay', `${Math.min(index, 11) * 26}ms`));
    }
  }

  khungDangTai() {
    return `
      <div class="stack">
        <div class="stat-grid cols-3">
          ${Array.from({ length: 3 }).map(() => `
            <div class="stat">
              <div class="skeleton skeleton-line w-40"></div>
              <div class="skeleton skeleton-line w-70" style="height:26px"></div>
            </div>`).join('')}
        </div>
        <div class="card"><div class="card-body"><div class="skeleton" style="height:180px"></div></div></div>
      </div>`;
  }

  khungLoi(thongDiep) {
    return `
      <div class="card">
        <div class="state state-error">
          <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
          <p class="state-title">Không đọc được dữ liệu nguồn gốc</p>
          <p class="state-text">${thoat(thongDiep)}</p>
          <p class="state-text">Kiểm tra Node API đang chạy, rồi thử lại.</p>
          <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </div>
      </div>`;
  }

// Dựng khung danh sách có gắn phạm vi riêng cho trang Nguồn gốc
  khungDanhSach(danhSachGoc, tuKhoa = '', trang = 1, kichThuoc = 10) {
    const danhSach = danhSachGoc.map(docSuKien);
    const khoa = String(tuKhoa).trim().toLowerCase();
    const daLoc = danhSach.filter((muc) => !khoa || `${muc.reviewId} ${muc.batchId}`.toLowerCase().includes(khoa));
    const kichThuocTrang = Math.max(1, Number(kichThuoc) || 10);
    const tongTrang = Math.max(1, Math.ceil(daLoc.length / kichThuocTrang));
    const trangHienTai = Math.min(Math.max(1, Number(trang) || 1), tongTrang);
    const batDau = (trangHienTai - 1) * kichThuocTrang;
    const danhSachTrang = daLoc.slice(batDau, batDau + kichThuocTrang);
    const soReview = new Set(danhSach.map((muc) => muc.reviewId).filter(Boolean)).size;
    const soLo = new Set(danhSach.map((muc) => muc.batchId).filter(Boolean)).size;

    return `
      <div class="stack" data-trang-nguon-goc>
        <div class="toolbar hien-dan" style="--tre:0ms">
          <p class="toolbar-meta">Mỗi review có một chuỗi sự kiện nối bằng hash; mở một dòng để xem cả chuỗi.</p>
          <div class="toolbar-tools">
            <input class="input toolbar-search" data-o-tim type="search" value="${thoat(tuKhoa)}" placeholder="Tìm mã review hoặc lô" aria-label="Tìm sự kiện nguồn gốc" />
            <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Làm mới</button>
          </div>
        </div>

        <div class="stat-grid cols-3">
          ${this.theChiSo('Sự kiện ghi nhận', danhSach.length, 'Tạo, hash, gộp lô và ghi sổ hash', false, 40)}
          ${this.theChiSo('Review có nguồn gốc', soReview, 'Mỗi review một chuỗi riêng', true, 100)}
          ${this.theChiSo('Lô liên quan', soLo, 'Số lô xuất hiện trong chuỗi', false, 160)}
        </div>

        <div class="stat-breathing" aria-hidden="true"><span class="stat-breathing__line"></span></div>

        <section class="card hien-dan" style="--tre:220ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Sự kiện nguồn gốc</h2>
              <p class="card-sub">Mới nhất ở trên; bấm vào một dòng để xem chuỗi hash đầy đủ của review.</p>
            </div>
          </div>
          ${danhSach.length === 0 ? this.khungTrong() : daLoc.length === 0 ? this.khungKhongKetQua() : `${this.bangDanhSach(danhSachTrang)}${this.phanTrang({ trangHienTai, tongTrang, batDau, tongKetQua: daLoc.length, kichThuocTrang })}`}
        </section>
      </div>

      <div class="drawer" id="drawerNguonGoc"></div>`;
  }

  theChiSo(nhan, giaTri, ghiChu, nhanManh = false, tre = 0) {
    return `
      <article class="stat hien-dan${nhanManh ? ' stat-accent' : ''}" style="--tre:${tre}ms">
        <p class="stat-label">${thoat(nhan)}</p>
        <p class="stat-value" data-dem-so="${Number(giaTri) || 0}">${so(giaTri)}</p>
        <p class="stat-meta">${thoat(ghiChu)}</p>
      </article>`;
  }

  khungTrong() {
    return `
      <div class="state">
        <span class="state-icon">${bieuTuong('nguon_goc', 17)}</span>
        <p class="state-title">Chưa có sự kiện nguồn gốc</p>
        <p class="state-text">Chạy một batch phân loại để ghi sự kiện đầu tiên cho review.</p>
      </div>`;
  }

  khungKhongKetQua() {
    return `<div class="state state-compact"><p class="state-title">Không tìm thấy sự kiện phù hợp</p><p class="state-text">Thử mã review hoặc mã lô khác.</p></div>`;
  }

  phanTrang({ trangHienTai, tongTrang, batDau, tongKetQua, kichThuocTrang = 10 }) {
    return taoThanhPhanTrang({ trang: trangHienTai, tongTrang, batDau, tongKetQua, kichThuoc: kichThuocTrang, nhan: 's\u1ef1 ki\u1ec7n', khoa: 'provenance' });
  }

  bangDanhSach(danhSach) {
    return `
      <div class="table-wrap">
        <table class="table" data-bang-nguon>
          <thead>
            <tr>
              <th>Review</th>
              <th>Sự kiện</th>
              <th>Lô</th>
              <th>Hash</th>
              <th>Ghi nhận lúc</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${danhSach.map((muc) => this.theDong(muc)).join('')}
            <tr class="hang-trong" hidden>
              <td colspan="6"><span class="faint">Không có sự kiện nào khớp từ khoá tìm kiếm.</span></td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  theDong(muc) {
    return `
      <tr data-hanh-dong="mo-nguon" data-id="${thoat(muc.reviewId)}"
          data-tim="${thoat(`${muc.reviewId} ${muc.batchId}`.toLowerCase())}" tabindex="0">
        <td><span class="cell-strong">${thoat(muc.reviewId || '—')}</span></td>
        <td><span class="chip chip-sm event-chip">${thoat(muc.tenHanhDong)}</span></td>
        <td class="cell-muted">${thoat(muc.batchId || '—')}</td>
        <td><code class="hash">${thoat(rutGonHash(muc.hash, 8, 6))}</code></td>
        <td class="cell-muted cell-num">${thoat(thoiDiem(muc.luc))}</td>
        <td>${bieuTuong('mo_lo', 14)}</td>
      </tr>`;
  }

  renderChiTiet({ reviewId, chuoi, loi, dangTai }) {
    const drawer = document.getElementById('drawerNguonGoc');
    if (!drawer) return;

    const dau = `
      <div class="drawer-backdrop" data-hanh-dong="dong-nguon"></div>
      <div class="drawer-panel">
        <div class="drawer-head">
          <div>
            <p class="addr-label">Nguồn gốc review</p>
            <h2 class="collection-name">${thoat(reviewId)}</h2>
            <p class="card-sub">Chuỗi sự kiện nối bằng hash, cũ nhất ở trên.</p>
          </div>
          <button class="icon-btn" data-hanh-dong="dong-nguon" title="Đóng">${bieuTuong('dong', 16)}</button>
        </div>`;

    if (loi) {
      drawer.innerHTML = `${dau}
          <div class="drawer-body">
            <div class="state state-error state-inline">
              <span class="state-icon">${bieuTuong('canh_bao', 16)}</span>
              <p class="state-text">${thoat(loi)}</p>
              <button class="btn btn-sm" data-hanh-dong="tai-nguon" data-id="${thoat(reviewId)}">Thử lại</button>
            </div>
          </div>
        </div>`;
      this.moDrawer();
      return;
    }

    if (dangTai) {
      drawer.innerHTML = `${dau}
          <div class="drawer-body">
            <div class="skeleton skeleton-line w-40"></div>
            <div class="skeleton" style="height:120px;margin-top:12px"></div>
          </div>
        </div>`;
      this.moDrawer();
      return;
    }

    const suKien = docChuoi(chuoi);
    const lo = suKien.find((muc) => muc.batchId)?.batchId || '';
    const daGhi = suKien.some((muc) => muc.onChain);

    drawer.innerHTML = `${dau}
        <div class="drawer-body">
          <dl class="kv-3">
            <div class="kv-cell">
              <dt>Sự kiện</dt>
              <dd class="num">${so(suKien.length)}</dd>
            </div>
            <div class="kv-cell">
              <dt>Lô</dt>
              <dd>${thoat(lo || '—')}</dd>
            </div>
            <div class="kv-cell">
              <dt>Trạng thái</dt>
              <dd>${daGhi ? 'Đã ghi sổ hash' : 'Chỉ lưu local'}</dd>
            </div>
          </dl>

          <section>
            <div class="section-label"><span>Chuỗi sự kiện</span><span class="num">${so(suKien.length)}</span></div>
            ${suKien.length === 0
              ? `<div class="state state-inline">
                   <span class="state-icon">${bieuTuong('trong', 15)}</span>
                   <p class="state-text">Review này chưa có sự kiện nào.</p>
                 </div>`
              : `<ol class="timeline">${suKien.map((muc, chiSo) => this.theSuKien(muc, chiSo)).join('')}</ol>`}
          </section>

          ${lo
            ? `<a class="btn btn-sm" style="align-self:flex-start"
                  href="Xac_Minh.html?lo=${encodeURIComponent(lo)}&review=${encodeURIComponent(reviewId)}">
                 ${bieuTuong('xac_minh', 14)} Xác minh review này
               </a>`
            : ''}
        </div>
      </div>`;

    this.moDrawer();
  }

  theSuKien(muc, chiSo) {
    return `
      <li class="timeline-item">
        <p class="timeline-time">${thoat(thoiDiem(muc.luc))}</p>
        <p class="timeline-title">${thoat(muc.tenHanhDong)}${muc.onChain && muc.hanhDong !== 'anchored' ? ' · sổ hash' : ''}</p>
        <p class="timeline-actor">${thoat(muc.actor)}</p>
        <div class="entry-hash">
          <code class="hash">${thoat(rutGonHash(muc.hash, 12, 10))}</code>
          ${muc.hash
            ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(muc.hash)}" title="Sao chép hash">${bieuTuong('sao_chep', 13)}</button>
               <a class="icon-btn" href="Xac_Minh.html?hash=${encodeURIComponent(muc.hash)}" title="Xác minh hash" style="text-decoration:none">${bieuTuong('xac_minh', 13)}</a>`
            : ''}
        </div>
        ${muc.hashTruoc ? `<p class="timeline-prev">nối sau ${thoat(rutGonHash(muc.hashTruoc, 10, 8))}</p>` : ''}
        ${chiSo === 0 ? '<p class="timeline-prev">điểm bắt đầu chuỗi</p>' : ''}
      </li>`;
  }

  moDrawer() {
    const drawer = document.getElementById('drawerNguonGoc');
    if (!drawer) return;
    void drawer.offsetWidth;
    drawer.classList.add('is-open');
    moLop(drawer, {
      key: 'drawer-provenance',
      dismiss: () => drawer.querySelector('[data-hanh-dong="dong-nguon"]')?.click(),
    });
  }

  dongDrawer() {
    const drawer = document.getElementById('drawerNguonGoc');
    if (!drawer) return;
    drawer.classList.remove('is-open');
    dongLop(drawer, { key: 'drawer-provenance' });
    setTimeout(() => {
      if (!drawer.classList.contains('is-open')) drawer.innerHTML = '';
    }, 320);
  }
}
