// View Verifier chi tiết entry: toàn bộ trường của một review thật, cờ, mã lý do và hash nội dung.
// Hash tính lại bằng SHA-256 trên nội dung đã chuẩn hoá, đúng quy tắc của pipeline.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so } from '../common/Dinh_Dang.js';
import { khungLoi, khungDangTai, phanTram } from '../common/Thanh_Phan.js';
import { nhom, tenCo, tenLyDo } from '../common/Nhan_Danh.js';

const SO_DONG = 20;

const NHOM_THEO = {
  model: 'Model',
  rule: 'Luật suy luận',
  'model+rule': 'Model + luật',
};

// Tham số trong reason_codes là chuỗi đã định dạng sẵn kiểu "2.7%"; đổi dấu thập phân sang vi-VN.
function thamSoHienThi(giaTri) {
  return String(giaTri ?? '').replace(/^(\d+)\.(\d+)%$/, '$1,$2%');
}

export class ChiTietEntryView {
  render({ reviews, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được review',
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
          <p class="toolbar-meta">Chọn một review để xem mọi trường và băm lại nội dung.</p>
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
              <div id="dsEntry"></div>
            </div>
          </section>

          <section class="card hien-dan" style="--tre:120ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Chi tiết entry</h2>
                <p class="card-sub">Toàn bộ trường model đã chấm.</p>
              </div>
            </div>
            <div class="card-body" id="chiTietEntry">
              <div class="state state-inline">
                <span class="state-icon">${bieuTuong('bo_suu_tap', 17)}</span>
                <p class="state-title">Chưa chọn review</p>
                <p class="state-text">Chọn một dòng bên trái để xem chi tiết.</p>
              </div>
            </div>
          </section>
        </div>
      </div>`;

    this.capNhatDanhSach(reviews, reviews.length);
  }

  capNhatDanhSach(danhSach, tong) {
    const khung = document.getElementById('dsEntry');
    const dem = document.querySelector('[data-dem-ds]');
    if (!khung) return;

    const hien = danhSach.slice(0, SO_DONG);
    if (dem) dem.textContent = `${so(hien.length)} / ${so(tong)} review khớp bộ lọc`;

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
            <button class="pick-row" data-hanh-dong="chon-entry" data-chi-so="${muc.chiSo}">
              <span class="pick-index">#${so(muc.chiSo)}</span>
              <span class="pick-text">${thoat(muc.text) || '<span class="faint">Không có nội dung</span>'}</span>
              <span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span>
            </button>`;
        }).join('')}
      </div>`;
  }

  danhDauDong(chiSo) {
    document.querySelectorAll('#dsEntry .pick-row').forEach((nut) => {
      nut.classList.toggle('is-chosen', nut.dataset.chiSo === String(chiSo));
    });
  }

  hienDangTai(review) {
    const khung = document.getElementById('chiTietEntry');
    if (!khung) return;

    khung.innerHTML = `
      <div class="card-head" style="padding:0 0 12px;border:0">
        <div>
          <p class="addr-label">Review #${so(review.chiSo)}</p>
          <h2 class="card-title">Đang nạp chi tiết</h2>
        </div>
      </div>
      <div class="skeleton" style="height:120px"></div>
      <div class="skeleton" style="height:80px;margin-top:12px"></div>`;
  }

  hienChiTiet({ review, hash }) {
    const khung = document.getElementById('chiTietEntry');
    if (!khung) return;

    const thongTin = nhom(review.nhom);
    const co = review.co.length ? review.co : [];
    const lyDo = review.lyDo.length ? review.lyDo : [];

    khung.innerHTML = `
      <div class="card-head" style="padding:0 0 12px;border:0">
        <div>
          <p class="addr-label">Review #${so(review.chiSo)}</p>
          <h2 class="card-title">${thoat(review.sanPham || 'Không rõ sản phẩm')}</h2>
          <p class="card-sub">${so(review.soTu)} từ · ${review.rating === null ? 'không có điểm sao' : `${so(review.rating)} sao`}</p>
        </div>
        <div class="topbar-actions">
          <span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span>
          <span class="badge ${review.dung ? 'badge-ok' : 'badge-danger'}">
            <span class="dot"></span>${review.dung ? 'Đúng' : 'Sai'}
          </span>
        </div>
      </div>

      <p class="detail-text">${thoat(review.text) || '<span class="faint">Không có nội dung.</span>'}</p>

      <div class="detail-flags">
        ${co.length
          ? co.map((ma) => `<span class="chip chip-sm">${thoat(tenCo(ma))}</span>`).join('')
          : '<span class="chip chip-sm">Không có cờ</span>'}
      </div>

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
          <dt>Dòng gốc</dt>
          <dd class="num">${so(review.chiSo)}</dd>
        </div>
      </dl>

      <dl class="kv-4" style="margin-top:8px">
        <div class="kv-cell">
          <dt>Điểm sao</dt>
          <dd class="num">${review.rating === null ? '—' : so(review.rating)}</dd>
        </div>
        <div class="kv-cell">
          <dt>Số từ</dt>
          <dd class="num">${so(review.soTu)}</dd>
        </div>
        <div class="kv-cell">
          <dt>Nhóm theo</dt>
          <dd>${thoat(NHOM_THEO[review.nhomTheo] || review.nhomTheo || '—')}</dd>
        </div>
        <div class="kv-cell">
          <dt>Sản phẩm</dt>
          <dd>${thoat(review.sanPham || '—')}</dd>
        </div>
      </dl>

      <section style="margin-top:16px">
        <div class="section-label"><span>Mã lý do</span><span class="num">${so(lyDo.length)}</span></div>
        ${lyDo.length === 0
          ? `<div class="state state-inline">
               <span class="state-icon">${bieuTuong('trong', 15)}</span>
               <p class="state-text">Review này không có mã lý do nào.</p>
             </div>`
          : `<div class="entry-list">
               ${lyDo.map((muc) => {
                 const [ma, ...thamSo] = Array.isArray(muc) ? muc : [muc];
                 return `
                   <article class="entry">
                     <div class="entry-top">
                       <span class="chip chip-sm">${thoat(tenLyDo(ma))}</span>
                       ${thamSo.length
                         ? `<code class="hash" style="flex:1">tham số: ${thoat(thamSo.map(thamSoHienThi).join(' · '))}</code>`
                         : ''}
                     </div>
                   </article>`;
               }).join('')}
             </div>`}
      </section>

      <section style="margin-top:16px">
        <div class="section-label"><span>Hash nội dung</span><span class="num">SHA-256</span></div>
        <div class="entry-hash">
          <code class="hash">${thoat(hash)}</code>
          <button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(hash)}" title="Sao chép hash">${bieuTuong('sao_chep', 13)}</button>
          <a class="icon-btn" href="${location.pathname.includes('/roles/') ? '../../Xac_Minh.html' : 'Xac_Minh.html'}?hash=${encodeURIComponent(hash)}" title="Xác minh hash" style="text-decoration:none">${bieuTuong('xac_minh', 13)}</a>
        </div>
        <p class="faint" style="margin-top:6px;font-size:11.5px">
          Băm nội dung sau chữ thường hoá và gộp khoảng trắng — cùng quy tắc với <code>normalize_text</code>.
        </p>
      </section>

      <div class="form-actions">
        <a class="btn btn-sm" href="../auditor/verify-proof.html?review=${encodeURIComponent(review.chiSo)}">
          ${bieuTuong('xac_minh', 14)} Đối chiếu proof
        </a>
        <a class="btn btn-sm" href="verify-result.html">
          ${bieuTuong('ket_qua', 14)} Về bảng kết quả
        </a>
      </div>`;
  }

  hienLoiBam(review, thongDiep) {
    const khung = document.getElementById('chiTietEntry');
    if (!khung) return;
    khung.innerHTML = `
      <div class="card-head" style="padding:0 0 12px;border:0">
        <div>
          <p class="addr-label">Review #${so(review.chiSo)}</p>
          <h2 class="card-title">Không băm được nội dung</h2>
        </div>
      </div>
      <div class="state state-error state-inline">
        <span class="state-icon">${bieuTuong('canh_bao', 16)}</span>
        <p class="state-text">${thoat(thongDiep)}</p>
      </div>`;
  }
}
