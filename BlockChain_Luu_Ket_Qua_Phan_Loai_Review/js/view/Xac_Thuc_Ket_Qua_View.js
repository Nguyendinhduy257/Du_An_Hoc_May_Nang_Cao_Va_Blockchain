// View Verifier xác minh kết quả ML: bảng review có nhãn thật, dự đoán, xác suất, nhóm và kết quả đúng/sai.
// Bộ lọc chạy trên dữ liệu thật trong bộ nhớ, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so } from '../common/Dinh_Dang.js';
import { theChiSo, khungDangTai, khungLoi, phanTram } from '../common/Thanh_Phan.js';
import { nhom } from '../common/Nhan_Danh.js';

export class XacThucKetQuaView {
  render({ tongHop, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được kết quả phân loại',
        thongDiep: loi,
        goiY: 'Chạy: python -m http.server 8000 tại thư mục gốc dự án, rồi mở lại trang.',
      });
      return;
    }
    if (!tongHop) {
      app.innerHTML = khungDangTai(4);
      return;
    }

    app.innerHTML = `
      <div class="stack">
        <div class="stat-grid">
          ${theChiSo({ nhan: 'Review đã chấm', giaTri: tongHop.tong, ghiChu: 'Mẫu review thật đang nạp', tre: 40 })}
          ${theChiSo({ nhan: 'Dự đoán đúng', giaTri: tongHop.dung, ghiChu: 'Khớp nhãn ground truth', nhanManh: true, tre: 100 })}
          ${theChiSo({ nhan: 'Dự đoán sai', giaTri: tongHop.sai, ghiChu: 'Cần đối chiếu lại nội dung', tre: 160 })}
          ${theChiSo({ nhan: 'Tỉ lệ đúng', chu: phanTram(tongHop.chinhXac, 1), ghiChu: 'Trên toàn bộ mẫu đang nạp', tre: 220 })}
        </div>

        <div class="toolbar hien-dan" style="--tre:260ms">
          <p class="toolbar-meta">Bấm một dòng để mở chi tiết entry; bộ lọc áp dụng ngay trên mẫu.</p>
          <div class="toolbar-tools">
            <input class="input toolbar-search" data-o-tim type="search" placeholder="Tìm nội dung hoặc sản phẩm" aria-label="Tìm review" />
            <select class="select toolbar-select" data-loc-nhom aria-label="Lọc theo nhóm">
              <option value="">Tất cả nhóm</option>
              ${tongHop.theoNhom.map((muc) => `<option value="${thoat(muc.khoa)}">${thoat(muc.ten)} (${so(muc.so)})</option>`).join('')}
            </select>
            <select class="select toolbar-select" data-loc-ket-qua aria-label="Lọc theo kết quả">
              <option value="">Mọi kết quả</option>
              <option value="dung">Chỉ dự đoán đúng</option>
              <option value="sai">Chỉ dự đoán sai</option>
            </select>
          </div>
        </div>

        <section class="card hien-dan" style="--tre:320ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Review và kết quả</h2>
              <p class="card-sub">Nhãn thật lấy từ dataset; nhóm do model và luật suy luận gán.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Nội dung</th>
                  <th>Nhãn thật</th>
                  <th>Dự đoán</th>
                  <th>P(giả)</th>
                  <th>Nhóm</th>
                  <th>Kết quả</th>
                  <th></th>
                </tr>
              </thead>
              <tbody id="thanBang"></tbody>
            </table>
          </div>
          <div class="card-foot" id="chanBang"></div>
        </section>
      </div>`;
  }

  capNhatBang({ danhSach, tongLoc, hien }) {
    const than = document.getElementById('thanBang');
    const chan = document.getElementById('chanBang');
    if (!than || !chan) return;

    if (danhSach.length === 0) {
      than.innerHTML = `
        <tr>
          <td colspan="8"><span class="faint">Không có review nào khớp bộ lọc.</span></td>
        </tr>`;
      chan.innerHTML = `<span class="toolbar-meta">0 review</span>`;
      return;
    }

    const hienThi = danhSach.slice(0, hien);
    than.innerHTML = hienThi.map((muc) => this.theDong(muc)).join('');

    chan.innerHTML = `
      <span class="toolbar-meta">Hiển thị ${so(hienThi.length)} / ${so(tongLoc)} review</span>
      ${hien < tongLoc
        ? `<button class="btn btn-sm" data-hanh-dong="tai-them">${bieuTuong('them', 14)} Tải thêm ${so(Math.min(40, tongLoc - hien))}</button>`
        : ''}`;
  }

  theDong(muc) {
    const thongTin = nhom(muc.nhom);
    const nhanThat = muc.nhanThat === 'Giả' ? 'badge-danger' : 'badge-idle';
    const nhanDuDoan = muc.nhanDuDoan === 'Giả' ? 'badge-danger' : 'badge-idle';

    return `
      <tr data-hanh-dong="mo-entry" data-chi-so="${muc.chiSo}" tabindex="0">
        <td class="cell-muted cell-num">${so(muc.chiSo)}</td>
        <td>
          <span class="review-text" style="margin-top:0">${thoat(muc.text) || '<span class="faint">Không có nội dung.</span>'}</span>
          <span class="cell-sub">${thoat(muc.sanPham || '—')} · ${so(muc.soTu)} từ</span>
        </td>
        <td><span class="badge ${nhanThat}"><span class="dot"></span>${thoat(muc.nhanThat)}</span></td>
        <td><span class="badge ${nhanDuDoan}"><span class="dot"></span>${thoat(muc.nhanDuDoan)}</span></td>
        <td class="cell-num">${phanTram(muc.xacSuat, 1)}</td>
        <td><span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span></td>
        <td>
          <span class="badge ${muc.dung ? 'badge-ok' : 'badge-danger'}">
            <span class="dot"></span>${muc.dung ? 'Đúng' : 'Sai'}
          </span>
        </td>
        <td>${bieuTuong('mo_lo', 14)}</td>
      </tr>`;
  }

  docBoLoc() {
    return {
      tuKhoa: document.querySelector('[data-o-tim]')?.value || '',
      nhom: document.querySelector('[data-loc-nhom]')?.value || '',
      ketQua: document.querySelector('[data-loc-ket-qua]')?.value || '',
    };
  }
}
