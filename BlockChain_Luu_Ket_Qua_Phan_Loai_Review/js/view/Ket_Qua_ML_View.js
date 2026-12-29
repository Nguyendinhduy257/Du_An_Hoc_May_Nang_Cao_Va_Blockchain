// View ML Results: 3 chỉ số tổng hợp, bảng lô kết quả có tìm kiếm, drawer chi tiết review.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';
import { taoThanhPhanTrang, ganVienThuoc, kichHoatChuyenTrang } from '../common/Phan_Trang.js';
import { moLop, dongLop } from '../common/Hop_Thoai.js';

function docLo(muc) {
  return {
    id: muc.id ?? muc.batch_id ?? muc.ma_lo ?? '',
    model: muc.model_version || muc.model || muc.version_model || '—',
    reviews: Number(muc.review_count ?? muc.reviews ?? muc.count ?? 0) || 0,
    root: muc.merkle_root || muc.batch_root || muc.root || '',
    onChain: Boolean(
      muc.on_chain || muc.da_ghi || muc.verified || String(muc.merkle_root || muc.batch_root || muc.root || '').trim()
    ),
    luc: muc.created_at || muc.registered_at || muc.timestamp,
  };
}

function docReview(muc, chiSo) {
  return {
    id: muc.id ?? muc.review_id ?? muc.ma_review ?? '',
    text: muc.text || muc.content || muc.review_text || muc.noi_dung || '',
    nhan: muc.label ?? muc.prediction ?? muc.nhan ?? muc.result,
    score: muc.score ?? muc.probability ?? muc.confidence ?? muc.xac_suat,
    viTri: chiSo + 1,
  };
}

// Nhãn của dataset là OR (thật) / CG (máy sinh); ngoài ra giữ nguyên giá trị API trả về.
function docNhan(giaTri) {
  const goc = String(giaTri ?? '').trim();
  const khoa = goc.toLowerCase();
  if (['or', 'real', 'genuine', 'thật', 'that'].includes(khoa)) return { ten: 'Thật', loai: 'ok' };
  if (['cg', 'fake', 'deceptive', 'giả', 'gia'].includes(khoa)) return { ten: 'Giả', loai: 'danger' };
  return { ten: goc || '—', loai: 'idle' };
}

function docPhanTram(giaTri) {
  const n = Number(giaTri);
  if (!Number.isFinite(n)) return null;
  const phanTram = n <= 1 ? n * 100 : n;
  return Math.min(100, Math.max(0, Math.round(phanTram)));
}

export class KetQuaMLView {
  render({ duLieu, loi, tuKhoa = '', trang = 1, kichThuoc = 10, huong = 'next', animatePage = false }) {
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
    if (animatePage) {
      kichHoatChuyenTrang(app.querySelector('[data-bang-lo]'), huong, true);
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
          <p class="state-title">Không đọc được lô kết quả</p>
          <p class="state-text">${thoat(thongDiep)}</p>
          <p class="state-text">Kiểm tra Node API đang chạy, rồi thử lại.</p>
          <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </div>
      </div>`;
  }

  khungDanhSach(danhSachGoc, tuKhoa = '', trang = 1, kichThuoc = 10) {
    const danhSach = danhSachGoc.map(docLo);
    const daGhi = danhSach.filter((muc) => muc.onChain).length;
    const tongReview = danhSach.reduce((tong, muc) => tong + muc.reviews, 0);
    const khoa = String(tuKhoa || '').trim().toLowerCase();
    const daLoc = danhSach.filter((muc) => !khoa || `${muc.id} ${muc.model}`.toLowerCase().includes(khoa));
    const size = Math.max(1, Number(kichThuoc) || 10);
    const tongTrang = Math.max(1, Math.ceil(daLoc.length / size));
    const trangHienTai = Math.min(tongTrang, Math.max(1, Number(trang) || 1));
    const batDau = (trangHienTai - 1) * size;
    const danhSachTrang = daLoc.slice(batDau, batDau + size);

    return `
      <div class="stack">
        <div class="toolbar hien-dan" style="--tre:0ms">
          <p class="toolbar-meta">Mỗi lô một Merkle root; mở một lô để xem review và đường dẫn xác minh.</p>
          <div class="toolbar-tools">
            <input class="input toolbar-search" data-o-tim type="search" value="${thoat(tuKhoa)}" placeholder="Tìm mã lô hoặc model" aria-label="Tìm lô kết quả" />
            <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Làm mới</button>
          </div>
        </div>

        <div class="stat-grid cols-3">
          ${this.theChiSo('Lô kết quả', danhSach.length, 'Mỗi lần chạy model sinh một lô', false, 40)}
          ${this.theChiSo('Review đã phân loại', tongReview, 'Cộng dồn review trong các lô', true, 100)}
          ${this.theChiSo('Đã ghi sổ hash', daGhi, 'Có Merkle root trong sổ hash nội bộ', false, 160)}
        </div>

        <div class="stat-breathing" aria-hidden="true"><span class="stat-breathing__line"></span></div>

        <section class="card hien-dan" style="--tre:220ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Lô kết quả</h2>
              <p class="card-sub">Chọn một lô để xem chi tiết; thứ tự mới nhất ở trên.</p>
            </div>
          </div>
          ${danhSach.length === 0
            ? this.khungTrong()
            : daLoc.length === 0
              ? '<div class="state state-compact"><p class="state-title">Không có lô nào khớp từ khoá tìm kiếm</p></div>'
              : `${this.bangDanhSach(danhSachTrang)}${taoThanhPhanTrang({
                  trang: trangHienTai,
                  tongTrang,
                  batDau,
                  tongKetQua: daLoc.length,
                  kichThuoc: size,
                  nhan: 'lô kết quả',
                  khoa: 'ml-batches',
                  cacKichThuoc: [10, 20, 50],
                })}`}
        </section>
      </div>

      <div class="drawer" id="drawerKetQua"></div>`;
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
        <span class="state-icon">${bieuTuong('ket_qua', 17)}</span>
        <p class="state-title">Chưa có lô kết quả</p>
        <p class="state-text">Chạy phân loại một batch review để sinh lô đầu tiên.</p>
      </div>`;
  }

  bangDanhSach(danhSach) {
    return `
      <div class="table-wrap">
        <table class="table" data-bang-lo>
          <thead>
            <tr>
              <th>Mã lô</th>
              <th>Model</th>
              <th>Review</th>
              <th>Trạng thái</th>
              <th>Ghi nhận lúc</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${danhSach.map((muc) => this.theDong(muc)).join('')}
            <tr class="hang-trong" hidden>
              <td colspan="6"><span class="faint">Không có lô nào khớp từ khoá tìm kiếm.</span></td>
            </tr>
          </tbody>
        </table>
      </div>`;
  }

  theDong(muc) {
    return `
      <tr data-hanh-dong="mo-lo" data-id="${thoat(muc.id)}" data-tim="${thoat(`${muc.id} ${muc.model}`.toLowerCase())}" tabindex="0">
        <td><span class="cell-strong">${thoat(muc.id)}</span></td>
        <td class="cell-muted">${thoat(muc.model)}</td>
        <td class="cell-num">${so(muc.reviews)}</td>
        <td>
          <span class="badge ${muc.onChain ? 'badge-ok' : 'badge-idle'}">
            <span class="dot"></span>${muc.onChain ? 'Đã ghi sổ hash' : 'Chưa niêm phong'}
          </span>
        </td>
        <td class="cell-muted cell-num">${thoat(thoiDiem(muc.luc))}</td>
        <td class="cell-muted">${bieuTuong('mo_lo', 14)}</td>
      </tr>`;
  }

  locBang(tuKhoa) {
    const bang = document.querySelector('[data-bang-lo]');
    if (!bang) return;
    const khoa = String(tuKhoa || '').trim().toLowerCase();

    let khop = 0;
    bang.querySelectorAll('tbody tr[data-hanh-dong]').forEach((dong) => {
      const dung = !khoa || (dong.dataset.tim || '').includes(khoa);
      dong.hidden = !dung;
      if (dung) khop += 1;
    });

    const hangTrong = bang.querySelector('.hang-trong');
    if (hangTrong) hangTrong.hidden = khop > 0;
  }

  renderChiTiet({ lo, chiTiet, loi, dangTai, trangDrawer = 1, kichThuocDrawer = 10, huongDrawer = 'next', animateDrawer = false }) {
    const drawer = document.getElementById('drawerKetQua');
    if (!drawer) return;

    const thongTin = docLo(lo || {});
    const alreadyOpen = drawer.classList.contains('is-open');

    const dau = `
      <div class="drawer-backdrop" data-hanh-dong="dong-lo"></div>
      <div class="drawer-panel">
        <div class="drawer-head">
          <div>
            <p class="addr-label">Lô kết quả</p>
            <h2 class="collection-name">${thoat(thongTin.id)}</h2>
            <p class="card-sub">${so(thongTin.reviews)} review · model ${thoat(thongTin.model)}</p>
          </div>
          <button class="icon-btn" data-hanh-dong="dong-lo" title="Đóng">${bieuTuong('dong', 16)}</button>
        </div>`;

    if (loi) {
      drawer.innerHTML = `${dau}
          <div class="drawer-body">
            <div class="state state-error state-inline">
              <span class="state-icon">${bieuTuong('canh_bao', 16)}</span>
              <p class="state-text">${thoat(loi)}</p>
              <button class="btn btn-sm" data-hanh-dong="tai-lo" data-id="${thoat(thongTin.id)}">Thử lại</button>
            </div>
          </div>
        </div>`;
      if (!alreadyOpen) this.moDrawer();
      return;
    }

    if (dangTai) {
      drawer.innerHTML = `${dau}
          <div class="drawer-body">
            <div class="skeleton skeleton-line w-40"></div>
            <div class="skeleton" style="height:60px;margin-top:12px"></div>
            <div class="skeleton" style="height:120px;margin-top:12px"></div>
          </div>
        </div>`;
      if (!alreadyOpen) this.moDrawer();
      return;
    }

    const reviews = (Array.isArray(chiTiet?.reviews) ? chiTiet.reviews : []).map(docReview);
    const thongKe = chiTiet?.metrics || {};
    const size = Math.max(1, Number(kichThuocDrawer) || 10);
    const tongTrang = Math.max(1, Math.ceil(reviews.length / size));
    const safePage = Math.min(tongTrang, Math.max(1, Number(trangDrawer) || 1));
    const batDau = (safePage - 1) * size;
    const reviewsTrang = reviews.slice(batDau, batDau + size);

    drawer.innerHTML = `${dau}
        <div class="drawer-body" data-ml-drawer-body>
          <dl class="kv-3">
            <div class="kv-cell">
              <dt>Model</dt>
              <dd>${thoat(thongTin.model)}</dd>
            </div>
            <div class="kv-cell">
              <dt>Review</dt>
              <dd class="num">${so(thongTin.reviews)}</dd>
            </div>
            <div class="kv-cell">
              <dt>Ghi nhận lúc</dt>
              <dd>${thoat(thoiDiem(thongTin.luc))}</dd>
            </div>
          </dl>

          <div class="addr">
            <div class="addr-head">
              <span class="addr-label">Merkle root</span>
              ${thongTin.root
                ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(thongTin.root)}" title="Sao chép Merkle root">${bieuTuong('sao_chep', 14)}</button>`
                : ''}
            </div>
            <div class="addr-row">
              <code class="hash">${thongTin.root ? thoat(thongTin.root) : '—'}</code>
            </div>
            <div class="addr-head" style="margin-top:8px">
              <span class="addr-label">Trạng thái</span>
              <span class="badge ${thongTin.onChain ? 'badge-ok' : 'badge-idle'}">
                <span class="dot"></span>${thongTin.onChain ? 'Đã ghi sổ hash' : 'Chỉ lưu local'}
              </span>
            </div>
          </div>

          ${this.theThongKe(thongKe)}

          <section>
            <div class="section-label"><span>Review trong lô</span><span class="num">${so(reviews.length)}</span></div>
            ${reviews.length === 0
              ? `<div class="state state-inline">
                   <span class="state-icon">${bieuTuong('trong', 15)}</span>
                   <p class="state-text">Lô này chưa có review nào.</p>
                 </div>`
              : `<div class="entry-list" data-ml-drawer-entries>${reviewsTrang.map((muc) => this.theReview(muc, thongTin.id)).join('')}</div>
                 <div style="margin-top:10px">
                   ${taoThanhPhanTrang({
                     trang: safePage,
                     tongTrang,
                     batDau,
                     tongKetQua: reviews.length,
                     kichThuoc: size,
                     nhan: 'review',
                     khoa: 'ml-drawer-reviews',
                     cacKichThuoc: [10, 20, 50],
                   })}
                 </div>`}
          </section>
        </div>
      </div>`;

    ganVienThuoc(drawer);
    if (animateDrawer) {
      kichHoatChuyenTrang(drawer.querySelector('[data-ml-drawer-entries]'), huongDrawer, false);
      drawer.querySelector('[data-ml-drawer-body]')?.scrollTo({ top: 0, behavior: 'smooth' });
    }
    if (!alreadyOpen) this.moDrawer();
  }

  theThongKe(thongKe) {
    const muc = [
      ['Accuracy', thongKe.accuracy],
      ['Precision', thongKe.precision],
      ['Recall', thongKe.recall],
      ['F1', thongKe.f1 ?? thongKe.f1_score],
    ].filter(([, giaTri]) => giaTri !== undefined && giaTri !== null && giaTri !== '');

    if (muc.length === 0) return '';

    return `
      <section>
        <div class="section-label"><span>Chỉ số của lô</span></div>
        <dl class="kv-4">
          ${muc.map(([nhan, giaTri]) => {
            const phanTram = docPhanTram(giaTri);
            return `
              <div class="kv-cell">
                <dt>${thoat(nhan)}</dt>
                <dd class="num">${phanTram === null ? thoat(giaTri) : `${phanTram}%`}</dd>
              </div>`;
          }).join('')}
        </dl>
      </section>`;
  }

  theReview(muc, loId) {
    const nhan = docNhan(muc.nhan);
    const phanTram = docPhanTram(muc.score);
    const lienKet = `Xac_Minh.html?lo=${encodeURIComponent(loId)}&review=${encodeURIComponent(muc.id)}`;

    return `
      <article class="entry">
        <div class="entry-top">
          <span class="badge badge-${nhan.loai}"><span class="dot"></span>${thoat(nhan.ten)}</span>
          <span class="entry-title">Review #${so(muc.viTri)}</span>
          ${phanTram === null ? '' : `<span class="chip chip-sm num">${phanTram}%</span>`}
        </div>
        <p class="review-text">${thoat(muc.text) || '<span class="faint">Không có nội dung.</span>'}</p>
        <div class="review-foot">
          <code class="hash">${thoat(rutGonHash(muc.id, 8, 6))}</code>
          <a class="link" href="${thoat(lienKet)}">Xác minh</a>
        </div>
      </article>`;
  }

  moDrawer() {
    const drawer = document.getElementById('drawerKetQua');
    if (!drawer) return;
    void drawer.offsetWidth;
    drawer.classList.add('is-open');
    moLop(drawer, {
      key: 'drawer-ml',
      dismiss: () => drawer.querySelector('[data-hanh-dong="dong-lo"]')?.click(),
    });
  }

  dongDrawer() {
    const drawer = document.getElementById('drawerKetQua');
    if (!drawer) return;
    drawer.classList.remove('is-open');
    dongLop(drawer, { key: 'drawer-ml' });
    setTimeout(() => {
      if (!drawer.classList.contains('is-open')) drawer.innerHTML = '';
    }, 320);
  }

  datTrangThaiNut(nut, dangChay) {
    if (!nut) return;
    nut.disabled = dangChay;
  }
}
