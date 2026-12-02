// View Tổng quan: render 4 chỉ số, tỉ lệ review bị gắn cờ, trạng thái chuỗi và bảng batch gần đây.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem, rutGonHash } from '../common/Dinh_Dang.js';

export class TrangChinhView {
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
    app.innerHTML = this.khungTongQuan(duLieu);
  }

  khungDangTai() {
    const the = Array.from({ length: 4 })
      .map(() => `
        <div class="stat">
          <div class="skeleton skeleton-line w-40"></div>
          <div class="skeleton skeleton-line w-70" style="height:26px"></div>
          <div class="skeleton skeleton-line w-90"></div>
        </div>`)
      .join('');

    return `
      <div class="stack">
        <div class="stat-grid">${the}</div>
        <div class="card"><div class="card-body"><div class="skeleton" style="height:180px"></div></div></div>
        <div class="card"><div class="card-body"><div class="skeleton" style="height:120px"></div></div></div>
      </div>`;
  }

  khungLoi(thongDiep) {
    return `
      <div class="card">
        <div class="state state-error">
          <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
          <p class="state-title">Không đọc được dữ liệu tổng quan</p>
          <p class="state-text">${thoat(thongDiep)}</p>
          <p class="state-text">Kiểm tra Node API đang chạy, rồi thử lại.</p>
          <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </div>
      </div>`;
  }

  khungTongQuan(duLieu) {
    const chuoi = duLieu.chuoi || duLieu.chain || {};
    const co = Array.isArray(duLieu.co) ? duLieu.co : Array.isArray(duLieu.flags) ? duLieu.flags : [];
    const ganDay = Array.isArray(duLieu.gan_day) ? duLieu.gan_day : Array.isArray(duLieu.recent) ? duLieu.recent : [];

    return `
      <div class="stack">
        <div class="stat-grid">
          ${this.theChiSo('Batch đã ghi nhận', duLieu.batches, 'Mỗi batch một Merkle root', false, 0)}
          ${this.theChiSo('Review trong batch', duLieu.reviews, 'Kiểm chứng bằng Merkle proof', false, 60)}
          ${this.theChiSo('Hash Collection', duLieu.collections, 'Lớp tổ chức trên giao diện và PostgreSQL', true, 120)}
          ${this.theChiSo('Review có nguồn gốc', duLieu.provenance, 'Lịch sử xử lý của từng review', false, 180)}
        </div>

        <div class="split">
          ${this.theCo(co)}
          ${this.theChuoi(chuoi)}
        </div>

        ${this.theBatch(ganDay)}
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

  theCo(co) {
    const lonNhat = Math.max(...co.map((muc) => Number(muc.n) || 0), 1);

    const than = co.length === 0
      ? `<div class="state state-inline">
           <span class="state-icon">${bieuTuong('trong', 16)}</span>
           <p class="state-text">Chưa có review nào bị gắn cờ.</p>
         </div>`
      : `<div class="bars">
          ${co.map((muc, chiSo) => {
            const giaTri = Number(muc.n) || 0;
            const phanTram = Math.round((giaTri / lonNhat) * 100);
            return `
              <div>
                <div class="bar-top">
                  <span class="bar-label">${thoat(muc.category || muc.nhom || 'Khác')}</span>
                  <span class="bar-value">${so(giaTri)}</span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" data-muc="${phanTram}" style="--tre:${240 + chiSo * 70}ms"></div>
                </div>
              </div>`;
          }).join('')}
        </div>`;

    return `
      <section class="card hien-dan" style="--tre:240ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Review bị gắn cờ</h2>
            <p class="card-sub">Theo nhóm luật suy luận, không phải nhãn ground truth.</p>
          </div>
        </div>
        <div class="card-body">${than}</div>
      </section>`;
  }

  theChuoi(chuoi) {
    const dangKetNoi = Boolean(chuoi.connected || chuoi.ket_noi);
    const soBlock = chuoi.blockNumber ?? chuoi.so_block;
    const chainId = chuoi.chainId ?? chuoi.chain_id;

    return `
      <section class="card hien-dan" style="--tre:300ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Trạng thái blockchain</h2>
            <p class="card-sub">Đọc qua ethers từ Node API.</p>
          </div>
        </div>
        <div class="card-body">
          <dl class="kv">
            <div class="kv-row">
              <dt>Kết nối</dt>
              <dd>
                <span class="badge ${dangKetNoi ? 'badge-ok' : 'badge-idle'}">
                  <span class="dot"></span>${dangKetNoi ? 'Sổ hash nội bộ' : 'Chưa kết nối'}
                </span>
              </dd>
            </div>
            <div class="kv-row">
              <dt>Chain ID</dt>
              <dd class="num">${chainId ? thoat(chainId) : '—'}</dd>
            </div>
            <div class="kv-row">
              <dt>Block hiện tại</dt>
              <dd class="num">${soBlock !== undefined && soBlock !== null ? so(soBlock) : '—'}</dd>
            </div>
          </dl>
          <div class="addr">
            <div class="addr-head">
              <span class="addr-label">Contract address</span>
              ${chuoi.contractAddress
                ? `<button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(chuoi.contractAddress)}" title="Sao chép địa chỉ">${bieuTuong('sao_chep', 14)}</button>`
                : ''}
            </div>
            <div class="addr-row">
              <code class="hash">${chuoi.contractAddress ? thoat(chuoi.contractAddress) : '—'}</code>
            </div>
          </div>
        </div>
      </section>`;
  }

  theBatch(ganDay) {
    const dong = ganDay.length === 0
      ? `<tr><td colspan="6">
           <div class="state state-inline">
             <span class="state-icon">${bieuTuong('trong', 16)}</span>
             <p class="state-title">Chưa có batch</p>
             <p class="state-text">Batch đầu tiên sẽ xuất hiện sau khi kết quả phân loại được đăng ký.</p>
           </div>
         </td></tr>`
      : ganDay.map((lo) => `
          <tr>
            <td class="cell-strong">${thoat(lo.id)}</td>
            <td><code class="hash">${rutGonHash(lo.merkle_root)}</code></td>
            <td class="cell-num">${so(lo.review_count)}</td>
            <td class="cell-muted">${thoat(lo.model_version || '—')}</td>
            <td>
              <span class="badge ${lo.on_chain ? 'badge-ok' : 'badge-idle'}">
                <span class="dot"></span>${lo.on_chain ? 'Đã ghi sổ hash' : 'Local'}
              </span>
            </td>
            <td class="cell-muted cell-num">${thoat(thoiDiem(lo.registered_at))}</td>
          </tr>`).join('');

    return `
      <section class="card hien-dan" style="--tre:360ms">
        <div class="card-head">
          <div>
            <h2 class="card-title">Batch gần đây</h2>
            <p class="card-sub">Mỗi dòng tương ứng một giao dịch đăng ký.</p>
          </div>
          <a class="link" href="Ket_Qua_ML.html">Xem tất cả</a>
        </div>
        <div class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th>Batch</th>
                <th>Merkle root</th>
                <th>Review</th>
                <th>Model</th>
                <th>Trạng thái</th>
                <th>Thời điểm</th>
              </tr>
            </thead>
            <tbody>${dong}</tbody>
          </table>
        </div>
      </section>`;
  }
}
