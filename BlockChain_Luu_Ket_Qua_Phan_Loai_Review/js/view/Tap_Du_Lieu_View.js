// View Dataset: 3 chỉ số tổng hợp, bảng phiên bản dataset và form đăng ký phiên bản mới.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';
import { hienLoiBieuMau } from '../common/Bieu_Mau.js';

function docBanGhi(muc) {
  return {
    id: muc.id,
    version: muc.version || muc.name || muc.label || '—',
    root: muc.root || muc.merkle_root || muc.dataset_root || muc.root_hash || '',
    soDong: Number(muc.row_count ?? muc.rows ?? muc.record_count ?? 0) || 0,
    onChain: Boolean(muc.on_chain ?? muc.da_dang_ky),
    luc: muc.registered_at || muc.created_at || muc.thoi_diem,
    note: muc.note || muc.ghi_chu || '',
  };
}

export class TapDuLieuView {
  render({ duLieu, loi }) {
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
    app.innerHTML = this.khungDanhSach(duLieu);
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
        <div class="card"><div class="card-body"><div class="skeleton" style="height:160px"></div></div></div>
      </div>`;
  }

  khungLoi(thongDiep) {
    return `
      <div class="card">
        <div class="state state-error">
          <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
          <p class="state-title">Không đọc được danh sách dataset</p>
          <p class="state-text">${thoat(thongDiep)}</p>
          <p class="state-text">Kiểm tra Node API đang chạy, rồi thử lại.</p>
          <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </div>
      </div>`;
  }

  khungDanhSach(danhSachGoc) {
    const danhSach = danhSachGoc.map(docBanGhi);
    const daDangKy = danhSach.filter((muc) => muc.onChain).length;
    const tongDong = danhSach.reduce((tong, muc) => tong + muc.soDong, 0);

    return `
      <div class="stack">
        <div class="toolbar hien-dan" style="--tre:0ms">
          <p class="toolbar-meta">Root của mỗi phiên bản dùng để đối chiếu dữ liệu trong sổ hash nội bộ (mô phỏng blockchain).</p>
          <button class="btn btn-primary" data-hanh-dong="mo-dang-ky">${bieuTuong('them', 15)} Đăng ký phiên bản</button>
        </div>

        <div class="stat-grid cols-3">
          ${this.theChiSo('Phiên bản dataset', danhSach.length, 'Mỗi phiên bản một root riêng', false, 40)}
          ${this.theChiSo('Đã đăng ký sổ hash', daDangKy, 'Có root được ghi nhận trong sổ hash nội bộ', false, 100)}
          ${this.theChiSo('Tổng dòng dữ liệu', tongDong, 'Cộng dồn các phiên bản', true, 160)}
        </div>

        <section class="card hien-dan" style="--tre:220ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Phiên bản dataset</h2>
              <p class="card-sub">Thứ tự theo thời điểm đăng ký, mới nhất ở trên.</p>
            </div>
          </div>
          ${danhSach.length === 0 ? this.khungTrong() : this.bangDanhSach(danhSach)}
        </section>
      </div>

      <div class="modal" id="modalDangKy">
        <div class="modal-backdrop" data-hanh-dong="dong-dang-ky"></div>
        <div class="modal-panel">
          <div class="modal-head">
            <div>
              <h2 class="card-title">Đăng ký phiên bản dataset</h2>
              <p class="card-sub">Root được ghi nhận vào sổ hash nội bộ, bản ghi chi tiết lưu trong PostgreSQL.</p>
            </div>
            <button class="icon-btn" data-hanh-dong="dong-dang-ky" title="Đóng">${bieuTuong('dong', 16)}</button>
          </div>
          <form class="modal-body" data-bieu-mau="dang-ky" novalidate>
            <div class="field-grid">
              <div class="field">
                <label class="label" for="phienBan">Phiên bản</label>
                <input class="input" id="phienBan" name="version" placeholder="v1.2" required />
              </div>
              <div class="field">
                <label class="label" for="soDong">Số dòng</label>
                <input class="input" id="soDong" name="row_count" type="number" min="0" placeholder="40432" />
              </div>
              <div class="field field-span-2">
                <label class="label" for="rootHash">Root hash</label>
                <input class="input input-mono" id="rootHash" name="root" placeholder="0x…" required />
              </div>
              <div class="field field-span-2">
                <label class="label" for="ghiChuDataset">Ghi chú</label>
                <input class="input" id="ghiChuDataset" name="note" placeholder="Không bắt buộc" />
              </div>
            </div>
            <p class="form-error" data-loi="dang-ky" hidden></p>
            <div class="form-actions">
              <button type="button" class="btn" data-hanh-dong="dong-dang-ky">Hủy</button>
              <button type="submit" class="btn btn-primary">Đăng ký</button>
            </div>
          </form>
        </div>
      </div>`;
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
        <span class="state-icon">${bieuTuong('tap_du_lieu', 17)}</span>
        <p class="state-title">Chưa có phiên bản dataset</p>
        <p class="state-text">Đăng ký phiên bản đầu tiên để bắt đầu đối chiếu root trong sổ hash nội bộ.</p>
        <button class="btn btn-primary btn-sm" data-hanh-dong="mo-dang-ky">${bieuTuong('them', 14)} Đăng ký phiên bản</button>
      </div>`;
  }

  bangDanhSach(danhSach) {
    return `
      <div class="table-wrap">
        <table class="table">
          <thead>
            <tr>
              <th>Phiên bản</th>
              <th>Root hash</th>
              <th>Số dòng</th>
              <th>Trạng thái</th>
              <th>Đăng ký lúc</th>
            </tr>
          </thead>
          <tbody>
            ${danhSach.map((muc) => `
              <tr>
                <td>
                  <span class="cell-strong">${thoat(muc.version)}</span>
                  ${muc.note ? `<span class="cell-sub">${thoat(muc.note)}</span>` : ''}
                </td>
                <td>
                  <div class="entry-hash cell-hash">
                    <code class="hash">${thoat(rutGonHash(muc.root))}</code>
                    ${muc.root
                      ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(muc.root)}" title="Sao chép root">${bieuTuong('sao_chep', 13)}</button>`
                      : ''}
                  </div>
                </td>
                <td class="cell-num">${so(muc.soDong)}</td>
                <td>
                  <span class="badge ${muc.onChain ? 'badge-ok' : 'badge-idle'}">
                    <span class="dot"></span>${muc.onChain ? 'Đã ghi sổ hash' : 'Local'}
                  </span>
                </td>
                <td class="cell-muted cell-num">${thoat(thoiDiem(muc.luc))}</td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  }

  moFormDangKy() {
    const modal = document.getElementById('modalDangKy');
    if (!modal) return;
    void modal.offsetWidth;
    modal.classList.add('is-open');
    document.getElementById('phienBan')?.focus();
  }

  dongFormDangKy() {
    const modal = document.getElementById('modalDangKy');
    if (!modal) return;
    modal.classList.remove('is-open');
  }

  hienLoiForm(tenBieuMau, thongDiep) {
    const truongIds = [];
    if (tenBieuMau === 'dang-ky') truongIds.push('phienBan', 'rootHash');
    hienLoiBieuMau(tenBieuMau, thongDiep, truongIds);
  }

  datTrangThaiNut(nut, dangChay) {
    if (!nut) return;
    nut.disabled = dangChay;
  }
}
