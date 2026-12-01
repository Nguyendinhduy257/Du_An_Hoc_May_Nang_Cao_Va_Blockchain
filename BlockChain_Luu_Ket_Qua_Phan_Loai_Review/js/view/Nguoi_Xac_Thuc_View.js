// View Verifier tổng quan: tình trạng kết quả phân loại trên mẫu review thật, độ chính xác theo nhóm
// và danh sách review bị đánh dấu không đáng tin.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so } from '../common/Dinh_Dang.js';
import { theChiSo, khungDangTai, khungLoi, theKv, phanTram } from '../common/Thanh_Phan.js';
import { nhom, THU_TU_NHOM } from '../common/Nhan_Danh.js';

export class NguoiXacThucView {
  render({ duLieu, loi }) {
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
    if (!duLieu) {
      app.innerHTML = khungDangTai(4);
      return;
    }
    app.innerHTML = this.khungChinh(duLieu);
  }

  khungChinh({ meta, review }) {
    const { info } = meta;
    const dung = review.filter((muc) => muc.dung).length;
    const sai = review.length - dung;
    const khongTinCay = review.filter((muc) => !muc.tinCay);
    const chinhXac = review.length ? dung / review.length : 0;

    return `
      <div class="stack">
        <div class="stat-grid">
          ${theChiSo({ nhan: 'Review đã chấm', giaTri: review.length, ghiChu: 'Mẫu review đang nạp từ dữ liệu thật', tre: 40 })}
          ${theChiSo({ nhan: 'Dự đoán đúng', giaTri: dung, ghiChu: 'Khớp nhãn ground truth của dataset', nhanManh: true, tre: 100 })}
          ${theChiSo({ nhan: 'Dự đoán sai', giaTri: sai, ghiChu: 'Cần đối chiếu lại nội dung', tre: 160 })}
          ${theChiSo({ nhan: 'Không đáng tin', giaTri: khongTinCay.length, ghiChu: 'Ít token quen hoặc nội dung yếu', tre: 220 })}
        </div>

        <div class="split">
          <section class="card hien-dan" style="--tre:280ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Độ chính xác theo nhóm</h2>
                <p class="card-sub">Nhóm do model và luật suy luận gán; nhãn thật lấy từ dataset.</p>
              </div>
            </div>
            <div class="table-wrap">
              <table class="table">
                <thead>
                  <tr>
                    <th>Nhóm</th>
                    <th>Số review</th>
                    <th>Đúng</th>
                    <th>Sai</th>
                    <th>Tỉ lệ đúng</th>
                  </tr>
                </thead>
                <tbody>
                  ${THU_TU_NHOM.map((khoa) => this.theDongNhom(khoa, review)).join('')}
                  <tr>
                    <td class="cell-strong">Tổng</td>
                    <td class="cell-num">${so(review.length)}</td>
                    <td class="cell-num">${so(dung)}</td>
                    <td class="cell-num">${so(sai)}</td>
                    <td class="cell-num">${phanTram(chinhXac, 1)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          <section class="card hien-dan" style="--tre:340ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Tóm tắt xác thực</h2>
                <p class="card-sub">Bối cảnh của mẫu đang hiển thị.</p>
              </div>
            </div>
            <div class="card-body">
              ${theKv([
                { nhan: 'Độ chính xác mẫu', giaTri: phanTram(chinhXac, 1), so: true },
                { nhan: 'Ngưỡng quyết định', giaTri: phanTram(info.threshold), so: true },
                { nhan: 'Model', giaTri: info.model },
                { nhan: 'Phiên bản dữ liệu', giaTri: info.data_version },
                { nhan: 'Review không đáng tin', giaTri: so(khongTinCay.length), so: true },
                { nhan: 'Review 5 sao', giaTri: so((meta.tongHop.star_all || [])[4]), so: true },
              ])}
              <div class="link-list" style="margin-top:14px">
                <a class="link-row" href="verify-result.html">
                  <span class="link-icon">${bieuTuong('ket_qua', 16)}</span>
                  <span>
                    <span class="link-title">Xác minh kết quả ML</span>
                    <span class="link-sub">Bảng đầy đủ, lọc theo nhóm và kết quả đúng/sai.</span>
                  </span>
                </a>
                <a class="link-row" href="prove-entry.html">
                  <span class="link-icon">${bieuTuong('bo_suu_tap', 16)}</span>
                  <span>
                    <span class="link-title">Chi tiết entry</span>
                    <span class="link-sub">Xem toàn bộ trường và hash nội dung của một review.</span>
                  </span>
                </a>
              </div>
            </div>
          </section>
        </div>

        <section class="card hien-dan" style="--tre:400ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Review cần xem lại</h2>
              <p class="card-sub">Các dòng bị đánh dấu không đáng tin trong lần chấm này.</p>
            </div>
            <span class="chip chip-sm">${so(khongTinCay.length)} dòng</span>
          </div>
          <div class="card-body">
            ${khongTinCay.length === 0
              ? `<div class="state state-inline">
                   <span class="state-icon">${bieuTuong('trong', 15)}</span>
                   <p class="state-text">Không có review nào bị đánh dấu không đáng tin.</p>
                 </div>`
              : `<div class="entry-list">${khongTinCay.map((muc) => this.theReview(muc)).join('')}</div>`}
          </div>
        </section>
      </div>`;
  }

  theDongNhom(khoa, review) {
    const thongTin = nhom(khoa);
    const muc = review.filter((dong) => dong.nhom === khoa);
    const dung = muc.filter((dong) => dong.dung).length;
    const tiLe = muc.length ? dung / muc.length : 0;

    return `
      <tr>
        <td>
          <span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span>
        </td>
        <td class="cell-num">${so(muc.length)}</td>
        <td class="cell-num">${so(dung)}</td>
        <td class="cell-num">${so(muc.length - dung)}</td>
        <td class="cell-num">${muc.length ? phanTram(tiLe, 1) : '—'}</td>
      </tr>`;
  }

  theReview(muc) {
    const thongTin = nhom(muc.nhom);

    return `
      <article class="entry">
        <div class="entry-top">
          <span class="badge badge-${thongTin.loai}"><span class="dot"></span>${thoat(thongTin.ten)}</span>
          <span class="entry-title">Dòng ${so(muc.chiSo)}</span>
          <span class="chip chip-sm num">${phanTram(muc.xacSuat, 1)}</span>
        </div>
        <p class="review-text">${thoat(muc.text) || '<span class="faint">Không có nội dung.</span>'}</p>
        <div class="review-foot">
          <span class="faint" style="font-size:11.5px">Nhãn thật: ${thoat(muc.nhanThat)} · dự đoán: ${thoat(muc.nhanDuDoan)}</span>
          <a class="link" href="prove-entry.html?review=${encodeURIComponent(muc.chiSo)}">Xem entry</a>
        </div>
      </article>`;
  }
}
