// View Auditor kiểm toán chuỗi: phân bố nhóm review, histogram xác suất giả và bảng ngưỡng quyết định.
// Số liệu lấy từ summary, histogram và threshold_curve trong data_meta.js.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so } from '../common/Dinh_Dang.js';
import { theChiSo, khungDangTai, khungLoi, theKv, phanTram, soLe, thanhTiLe } from '../common/Thanh_Phan.js';
import { nhom, THU_TU_NHOM } from '../common/Nhan_Danh.js';

export class KiemToanChuoiView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được dữ liệu kiểm toán chuỗi',
        thongDiep: loi,
        goiY: 'Chạy: python -m http.server 8000 tại thư mục gốc dự án, rồi mở lại trang.',
      });
      return;
    }
    if (!duLieu) {
      app.innerHTML = khungDangTai(4);
      return;
    }
    app.innerHTML = this.khungChinh(duLieu.meta);
  }

  khungChinh(meta) {
    const { tongHop, histogram, duongNguong, info } = meta;
    const nhomDem = tongHop.categories || {};
    const coNhom = nhomDem.suspected_fake || 0;
    const coBot = nhomDem.suspected_bot_boost || 0;
    const tongSao = (tongHop.star_all || []).reduce((tong, dem, chiSo) => tong + dem * (chiSo + 1), 0);
    const saoTrungBinh = tongHop.total ? tongSao / tongHop.total : 0;

    return `
      <div class="stack">
        <div class="stat-grid">
          ${theChiSo({ nhan: 'Review trong mẫu', giaTri: tongHop.total, ghiChu: 'Số dòng model đã chấm', nhanManh: true, tre: 40 })}
          ${theChiSo({ nhan: 'Nhóm thật', giaTri: nhomDem.genuine, ghiChu: 'Model kết luận không phải review giả', tre: 100 })}
          ${theChiSo({ nhan: 'Nghi giả', giaTri: coNhom, ghiChu: 'Xác suất giả vượt ngưỡng', tre: 160 })}
          ${theChiSo({ nhan: 'Nghi bot/boost', giaTri: coBot, ghiChu: 'Luật 5 sao + nội dung ngắn', tre: 220 })}
        </div>

        <div class="split">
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

          <section class="card hien-dan" style="--tre:340ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Quy mô và độ tin cậy</h2>
                <p class="card-sub">Các bộ đếm đi kèm phân bố nhóm.</p>
              </div>
            </div>
            <div class="card-body">
              ${theKv([
                { nhan: 'Review dùng được', giaTri: so(tongHop.useful_count), so: true },
                { nhan: 'Review bị loại', giaTri: so(tongHop.removed_count), so: true },
                { nhan: 'Không đáng tin', giaTri: so(tongHop.unreliable_count), so: true },
                { nhan: 'Điểm sao trung bình', giaTri: saoTrungBinh.toLocaleString('vi-VN', { maximumFractionDigits: 2 }), so: true },
                { nhan: 'Review 5 sao', giaTri: `${so((tongHop.star_all || [])[4])} · ${phanTram((tongHop.star_all || [])[4] / tongHop.total, 1)}`, so: false },
                { nhan: 'Ngưỡng đang dùng', giaTri: phanTram(info.threshold), so: true },
              ])}
            </div>
          </section>
        </div>

        <section class="card hien-dan" style="--tre:400ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Phân bố xác suất giả</h2>
              <p class="card-sub">Mỗi biểu đồ chuẩn theo đỉnh riêng; cột cuối của nhóm giả cao vì model dồn xác suất về gần 1.</p>
            </div>
          </div>
          <div class="card-body">
            <div class="hist-grid">
              ${this.bieuDo(histogram, 'real_counts', '', 'Review thật')}
              ${this.bieuDo(histogram, 'fake_counts', 'is-fake', 'Review giả')}
            </div>
          </div>
        </section>

        <section class="card hien-dan" style="--tre:460ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Ngưỡng quyết định</h2>
              <p class="card-sub">${so(duongNguong.length)} mốc ngưỡng; dòng tô là mốc đang dùng (${phanTram(info.threshold)}).</p>
            </div>
          </div>
          <div class="table-wrap is-scroll">
            <table class="table">
              <thead>
                <tr>
                  <th>Ngưỡng</th>
                  <th>Precision</th>
                  <th>Recall</th>
                  <th>F1</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${duongNguong.map((muc) => {
                  const dangDung = Math.abs(Number(muc.threshold) - Number(info.threshold)) < 1e-9;
                  return `
                    <tr${dangDung ? ' class="is-current"' : ''}>
                      <td class="cell-num">${soLe(muc.threshold, 2)}</td>
                      <td class="cell-num">${phanTram(muc.precision, 2)}</td>
                      <td class="cell-num">${phanTram(muc.recall, 2)}</td>
                      <td class="cell-num">${phanTram(muc.f1, 2)}</td>
                      <td>${dangDung ? '<span class="badge badge-ok"><span class="dot"></span>đang dùng</span>' : ''}</td>
                    </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>`;
  }

  thanhNhom(nhomDem, tong) {
    return thanhTiLe(THU_TU_NHOM.map((khoa) => {
      const giaTri = Number(nhomDem[khoa]) || 0;
      const tiLe = tong ? ((giaTri / tong) * 100).toFixed(1) : '0.0';
      return { nhan: nhom(khoa).ten, giaTri, nhanPhai: `${so(giaTri)} · ${tiLe}%` };
    }));
  }

  bieuDo(histogram, khoa, lop, tieuDe) {
    const bien = histogram.bin_edges || [];
    const dem = histogram[khoa] || [];
    if (!dem.length || !bien.length) {
      return `
        <div class="state state-inline">
          <span class="state-icon">${bieuTuong('trong', 15)}</span>
          <p class="state-text">Không có dữ liệu histogram cho ${thoat(tieuDe.toLowerCase())}.</p>
        </div>`;
    }

    const lonNhat = Math.max(...dem, 1);
    const tong = dem.reduce((tong, giaTri) => tong + giaTri, 0);

    return `
      <div>
        <div class="hist" role="img" aria-label="${thoat(tieuDe)}: ${so(tong)} review">
          ${dem.map((giaTri, chiSo) => {
            const trai = Number(bien[chiSo]);
            const phai = Number(bien[chiSo + 1]);
            const nhan = `Xác suất ${soLe(trai, 2)} – ${soLe(phai, 2)}: ${so(giaTri)} review`;
            const cao = Math.max(0, Math.min(100, (giaTri / lonNhat) * 100));
            return `<div class="hist-col" title="${thoat(nhan)}">
              <div class="hist-bar ${lop}" style="height:${cao.toFixed(2)}%"></div>
            </div>`;
          }).join('')}
        </div>
        <div class="hist-axis"><span>0</span><span>0,5</span><span>1,0</span></div>
        <p class="hist-total">${thoat(tieuDe)} · tổng <strong>${so(tong)}</strong> review</p>
      </div>`;
  }
}
