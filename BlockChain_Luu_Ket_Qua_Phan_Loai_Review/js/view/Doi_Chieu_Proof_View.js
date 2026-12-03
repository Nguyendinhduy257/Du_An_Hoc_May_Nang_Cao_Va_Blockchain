// View Auditor đối chiếu proof: chọn một review thật, băm SHA-256 nội dung đã chuẩn hoá và hiển thị hash lá.
// data_meta.js không có Merkle root hay proof path nên phần đối chiếu mô phỏng để trống kèm giải thích, không bịa giá trị.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so } from '../common/Dinh_Dang.js';
import { khungLoi, khungDangTai, phanTram } from '../common/Thanh_Phan.js';
import { nhom } from '../common/Nhan_Danh.js';

const SO_DONG = 25;
export const SO_MOI_LUOT = SO_DONG;

export class DoiChieuProofView {
  render({ reviews, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được review để băm',
        thongDiep: loi,
        goiY: 'Chạy: python -m http.server 8000 tại thư mục gốc dự án, rồi mở lại trang.',
      });
      return;
    }
    if (!reviews) {
      app.innerHTML = khungDangTai(3);
      return;
    }

    app.innerHTML = `
      <div class="stack">
        <div class="toolbar hien-dan" style="--tre:0ms">
          <p class="toolbar-meta">
            Hash lá = SHA-256 của nội dung sau chuẩn hoá (chữ thường, gộp khoảng trắng) — cùng quy tắc với
            <code>classify.py</code>.
          </p>
          <div class="toolbar-tools">
            <input class="input toolbar-search" data-o-tim type="search" placeholder="Tìm nội dung hoặc nhóm" aria-label="Tìm review" />
          </div>
        </div>

        <div class="split">
          <section class="card hien-dan" style="--tre:60ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Chọn review</h2>
                <p class="card-sub" data-dem-ds>—</p>
              </div>
            </div>
            <div class="card-body" style="padding-top:4px">
              <div id="dsProof"></div>
            </div>
          </section>

          <section class="card hien-dan" style="--tre:120ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Hash lá</h2>
                <p class="card-sub">Kết quả băm và đối chiếu trong sổ hash nội bộ.</p>
              </div>
            </div>
            <div class="card-body" id="chiTietProof">
              ${this.khungCho()}
            </div>
          </section>
        </div>
      </div>`;

    this.capNhatDanhSach(reviews, reviews.length);
  }

  khungCho() {
    return `
      <div class="state state-inline">
        <span class="state-icon">${bieuTuong('xac_minh', 17)}</span>
        <p class="state-title">Chưa chọn review</p>
        <p class="state-text">Chọn một dòng bên trái để băm nội dung và xem hash lá.</p>
      </div>`;
  }

  capNhatDanhSach(danhSach, tong, viTriBatDau = 0) {
    const khung = document.getElementById('dsProof');
    const dem = document.querySelector('[data-dem-ds]');
    if (!khung) return;

    const batDau = Math.min(Math.max(0, viTriBatDau), Math.max(0, danhSach.length - 1));
    const hien = danhSach.slice(batDau, batDau + SO_DONG);
    if (dem) {
      dem.textContent = hien.length
        ? `${so(batDau + 1)}–${so(batDau + hien.length)} / ${so(tong)} review khớp bộ lọc`
        : `0 / ${so(tong)} review khớp bộ lọc`;
    }

    if (hien.length === 0) {
      khung.innerHTML = `
        <div class="state state-inline">
          <span class="state-icon">${bieuTuong('trong', 15)}</span>
          <p class="state-text">Không có review nào khớp từ khoá.</p>
        </div>`;
      return;
    }

    khung.innerHTML = `
      <div class="pick-list">
        ${hien.map((muc) => {
          const thongTin = nhom(muc.nhom);
          return `
            <button class="pick-row" data-hanh-dong="chon-review" data-chi-so="${muc.chiSo}">
              <span class="pick-index">#${so(muc.chiSo)}</span>
              <span class="pick-text">${thoat(muc.text) || '<span class="faint">Không có nội dung</span>'}</span>
              <span class="pick-meta">P(giả) ${phanTram(muc.xacSuat, 1)}</span>
              <span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span>
            </button>`;
        }).join('')}
      </div>`;
  }

  danhDauDong(chiSo) {
    document.querySelectorAll('#dsProof .pick-row').forEach((nut) => {
      nut.classList.toggle('is-chosen', nut.dataset.chiSo === String(chiSo));
    });
  }

  hienDangTai(review) {
    const khung = document.getElementById('chiTietProof');
    if (!khung) return;

    khung.innerHTML = `
      <div class="card-head" style="padding:0 0 12px;border:0">
        <div>
          <p class="addr-label">Review #${so(review.chiSo)}</p>
          <h2 class="card-title">Đang băm nội dung</h2>
        </div>
      </div>
      <div class="skeleton skeleton-line w-40"></div>
      <div class="skeleton" style="height:80px;margin-top:12px"></div>
      <div class="skeleton" style="height:44px;margin-top:12px"></div>`;
  }

  hienChiTiet({ review, hash }) {
    const khung = document.getElementById('chiTietProof');
    if (!khung) return;

    const thongTin = nhom(review.nhom);

    khung.innerHTML = `
      <div class="card-head" style="padding:0 0 12px;border:0">
        <div>
          <p class="addr-label">Review #${so(review.chiSo)}</p>
          <h2 class="card-title">Hash nội dung</h2>
          <p class="card-sub">${thoat(review.sanPham || 'Không rõ sản phẩm')} · ${so(review.soTu)} từ</p>
        </div>
        <span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span>
      </div>

      <p class="detail-text">${thoat(review.text) || '<span class="faint">Không có nội dung.</span>'}</p>

      <dl class="kv-4" style="margin-top:14px">
        <div class="kv-cell">
          <dt>Nhãn thật</dt>
          <dd>${thoat(review.nhanThat)}</dd>
        </div>
        <div class="kv-cell">
          <dt>Dự đoán</dt>
          <dd>${thoat(review.nhanDuDoan)}</dd>
        </div>
        <div class="kv-cell">
          <dt>P(giả)</dt>
          <dd class="num">${phanTram(review.xacSuat, 2)}</dd>
        </div>
        <div class="kv-cell">
          <dt>Kết quả</dt>
          <dd>${review.dung ? 'Đúng' : 'Sai'}</dd>
        </div>
      </dl>

      <section style="margin-top:16px">
        <div class="section-label"><span>Đường dẫn băm</span><span class="num">SHA-256</span></div>
        <ol class="timeline">
          <li class="timeline-item">
            <p class="timeline-time">Bước 1</p>
            <p class="timeline-title">Chuẩn hoá nội dung</p>
            <p class="timeline-actor">Chữ thường, gộp mọi khoảng trắng — giống <code>normalize_text</code>.</p>
          </li>
          <li class="timeline-item">
            <p class="timeline-time">Bước 2</p>
            <p class="timeline-title">Băm UTF-8</p>
            <div class="entry-hash">
              <code class="hash">${thoat(hash)}</code>
              <button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(hash)}" title="Sao chép hash">${bieuTuong('sao_chep', 13)}</button>
              <a class="icon-btn" href="${location.pathname.includes('/roles/') ? '../../Xac_Minh.html' : 'Xac_Minh.html'}?hash=${encodeURIComponent(hash)}" title="Xác minh hash" style="text-decoration:none">${bieuTuong('xac_minh', 13)}</a>
            </div>
          </li>
        </ol>
      </section>

      <div class="addr">
        <div class="addr-head">
          <span class="addr-label">Root đã lưu (sổ hash nội bộ)</span>
          <span class="badge badge-idle"><span class="dot"></span>chưa có trong dữ liệu demo</span>
        </div>
        <div class="addr-row"><code class="hash">—</code></div>
        <p class="faint" style="margin-top:8px;font-size:11.5px">
          data_meta.js không kèm Merkle root hay proof path. Khi back-end chạy, API trả root và proof để
          trang Xác minh tính lại root rồi so với contract.
        </p>
      </div>

      <div class="form-actions">
        <a class="btn btn-sm" href="../verifier/prove-entry.html?review=${encodeURIComponent(review.chiSo)}">
          ${bieuTuong('bo_suu_tap', 14)} Xem toàn bộ entry
        </a>
        <a class="btn btn-sm" href="../../Xac_Minh.html">
          ${bieuTuong('xac_minh', 14)} Mở trang Xác minh
        </a>
      </div>`;
  }

  hienLoiBam(review, thongDiep) {
    const khung = document.getElementById('chiTietProof');
    if (!khung) return;

    khung.innerHTML = `
      <div class="card-head" style="padding:0 0 12px;border:0">
        <div>
          <p class="addr-label">Review #${so(review.chiSo)}</p>
          <h2 class="card-title">Không băm được</h2>
        </div>
      </div>
      <div class="state state-error state-inline">
        <span class="state-icon">${bieuTuong('canh_bao', 16)}</span>
        <p class="state-text">${thoat(thongDiep)}</p>
      </div>
      <p class="detail-text">${thoat(review.text)}</p>`;
  }

  hienLoi(thongDiep) {
    const khung = document.getElementById('chiTietProof');
    if (!khung) return;
    khung.innerHTML = `
      <div class="state state-error state-inline">
        <span class="state-icon">${bieuTuong('canh_bao', 16)}</span>
        <p class="state-text">${thoat(thongDiep)}</p>
      </div>`;
  }
}
