// View Owner tổng quan: quy mô dữ liệu, thông tin phiên bản và phân bố nhóm review.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem } from '../common/Dinh_Dang.js';
import { theChiSo, khungDangTai, khungLoi, theKv, thanhTiLe } from '../common/Thanh_Phan.js';
import { nhom, THU_TU_NHOM } from '../common/Nhan_Danh.js';

export class ChuSoHuuView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được dữ liệu demo',
        thongDiep: loi,
        goiY: 'Chạy: python -m http.server 8000 tại thư mục gốc dự án, rồi mở lại trang.',
      });
      return;
    }
    if (!duLieu) {
      app.innerHTML = khungDangTai(3);
      return;
    }
    app.innerHTML = this.khungChinh(duLieu);
  }

  khungChinh({ meta, review }) {
    const { info, tongHop } = meta;
    const nhomDem = tongHop.categories || {};

    return `
      <div class="stack">
        <div class="stat-grid cols-3">
          ${theChiSo({ nhan: 'Review trong mẫu', giaTri: tongHop.total, ghiChu: 'Số dòng model đã chấm', nhanManh: true, tre: 40 })}
          ${theChiSo({ nhan: 'Review dùng được', giaTri: tongHop.useful_count, ghiChu: 'Đủ nội dung để kết luận', tre: 100 })}
          ${theChiSo({ nhan: 'Review bị loại', giaTri: tongHop.removed_count, ghiChu: 'Trùng lặp hoặc nội dung yếu', tre: 160 })}
        </div>

        <div class="split">
          <section class="card hien-dan" style="--tre:220ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Phiên bản dữ liệu</h2>
                <p class="card-sub">Thông tin model và bản dữ liệu đang phục vụ giao diện.</p>
              </div>
            </div>
            <div class="card-body">
              ${theKv([
                { nhan: 'Mã phiên bản', giaTri: info.data_version },
                { nhan: 'Model', giaTri: info.model },
                { nhan: 'Model run', giaTri: info.model_run_id, so: true },
                { nhan: 'Ngưỡng quyết định', giaTri: `${(Number(info.threshold) * 100).toFixed(1)}%`, so: true },
                { nhan: 'Sinh lúc', giaTri: thoiDiem(info.generated_at) },
                { nhan: 'Nguồn dữ liệu', giaTri: info.source },
              ])}
            </div>
          </section>

          <section class="card hien-dan" style="--tre:280ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Phân bố nhóm review</h2>
                <p class="card-sub">Nhóm do model và luật suy luận gán, không phải nhãn ground truth.</p>
              </div>
            </div>
            <div class="card-body">
              ${this.thanhNhom(nhomDem, tongHop.total)}
            </div>
          </section>
        </div>

        <section class="card hien-dan" style="--tre:340ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Việc của chủ sở hữu</h2>
              <p class="card-sub">Ba bước giữ dữ liệu và contract khớp nhau.</p>
            </div>
          </div>
          <div class="card-body">
            <div class="link-list">
              <a class="link-row" href="config.html">
                <span class="link-icon">${bieuTuong('cau_hinh', 16)}</span>
                <span>
                  <span class="link-title">Xem cấu hình hệ thống</span>
                  <span class="link-sub">Tham số TF-IDF, SGD, ngưỡng và hiệu chuẩn.</span>
                </span>
              </a>
              <a class="link-row" href="deploy.html">
                <span class="link-icon">${bieuTuong('chu_so_huu', 16)}</span>
                <span>
                  <span class="link-title">Chuẩn bị triển khai contract</span>
                  <span class="link-sub">Giá trị nào sẽ được ghi vào sổ hash ở bước này.</span>
                </span>
              </a>
              <a class="link-row" href="../../Tap_Du_Lieu.html">
                <span class="link-icon">${bieuTuong('tap_du_lieu', 16)}</span>
                <span>
                  <span class="link-title">Đăng ký phiên bản dataset</span>
                  <span class="link-sub">Ghi Merkle root của phiên bản ${thoat(info.data_version)}.</span>
                </span>
              </a>
            </div>
          </div>
        </section>

        <p class="faint" style="font-size:11.5px">
          ${so(review.length)} review mẫu đang nạp từ DuLieuDemo/data_reviews.js.
        </p>
      </div>`;
  }

  thanhNhom(nhomDem, tong) {
    return thanhTiLe(THU_TU_NHOM.map((khoa) => {
      const thongTin = nhom(khoa);
      const giaTri = Number(nhomDem[khoa]) || 0;
      const tiLe = tong ? ((giaTri / tong) * 100).toFixed(1) : '0.0';
      return { nhan: thongTin.ten, giaTri, nhanPhai: `${so(giaTri)} · ${tiLe}%` };
    }));
  }
}
