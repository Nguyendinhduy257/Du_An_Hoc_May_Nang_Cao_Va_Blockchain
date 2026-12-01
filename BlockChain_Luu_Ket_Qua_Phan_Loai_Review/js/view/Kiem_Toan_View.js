// View Auditor tổng quan: chỉ số trên tập test, ma trận nhầm lẫn và hiệu chuẩn xác suất.
// Toàn bộ số liệu lấy từ technical.metrics trong data_meta.js.

import { thoat, so } from '../common/Dinh_Dang.js';
import { theChiSo, khungDangTai, khungLoi, theKv, phanTram, soLe } from '../common/Thanh_Phan.js';

function lechDiem(quanSat, duDoan) {
  const n = (Number(quanSat) - Number(duDoan)) * 100;
  if (!Number.isFinite(n)) return '—';
  const dau = n > 0 ? '+' : '';
  return `${dau}${n.toLocaleString('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} điểm`;
}

export class KiemToanView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được chỉ số kiểm toán',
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
    const metrics = meta.kyThuat.metrics || {};
    const test = metrics.test || {};
    const hieuChuan = metrics.calibration || {};
    const ngan = hieuChuan.reliability_bins || [];
    const tong = Number(test.confusion_matrix ? Number(test.confusion_matrix.tn) + Number(test.confusion_matrix.fp) + Number(test.confusion_matrix.fn) + Number(test.confusion_matrix.tp) : 0);

    return `
      <div class="stack">
        <div class="stat-grid">
          ${theChiSo({ nhan: 'Accuracy', chu: phanTram(test.accuracy), ghiChu: 'Tỉ lệ dự đoán đúng trên test', nhanManh: true, tre: 40 })}
          ${theChiSo({ nhan: 'Precision', chu: phanTram(test.precision), ghiChu: 'Trong số kết luận Giả, bao nhiêu đúng', tre: 100 })}
          ${theChiSo({ nhan: 'Recall', chu: phanTram(test.recall), ghiChu: 'Bao nhiêu review Giả được bắt', tre: 160 })}
          ${theChiSo({ nhan: 'F1', chu: phanTram(test.f1), ghiChu: 'Cân bằng precision và recall', tre: 220 })}
        </div>

        <div class="split">
          <section class="card hien-dan" style="--tre:280ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Ma trận nhầm lẫn</h2>
                <p class="card-sub">${so(tong)} dòng test · ngưỡng ${phanTram(test.threshold)}.</p>
              </div>
            </div>
            <div class="card-body">
              ${this.maTran(test.confusion_matrix || {}, tong)}
              <p class="faint" style="margin-top:12px;font-size:11.5px">
                Ô nền teal là dự đoán đúng, ô nền đỏ là dự đoán sai. Số dưới mỗi ô là tỉ lệ trên toàn bộ dòng test.
              </p>
            </div>
          </section>

          <section class="card hien-dan" style="--tre:340ms">
            <div class="card-head">
              <div>
                <h2 class="card-title">Chất lượng xác suất</h2>
                <p class="card-sub">Hiệu chuẩn Platt, đo bằng ECE và Brier.</p>
              </div>
              <span class="badge badge-idle"><span class="dot"></span>${thoat(hieuChuan.method || '—')}</span>
            </div>
            <div class="card-body">
              ${theKv([
                { nhan: 'ROC AUC', giaTri: soLe(test.roc_auc, 3), so: true },
                { nhan: 'PR AUC', giaTri: soLe(test.pr_auc, 3), so: true },
                { nhan: 'Brier sau hiệu chuẩn', giaTri: soLe(hieuChuan.brier_after, 4), so: true },
                { nhan: 'ECE trước hiệu chuẩn', giaTri: soLe(hieuChuan.ece_before, 4), so: true },
                { nhan: 'ECE sau hiệu chuẩn', giaTri: soLe(hieuChuan.ece_after, 4), so: true },
                { nhan: 'Platt slope', giaTri: soLe(hieuChuan.platt_slope, 3), so: true },
              ])}
              <p class="faint" style="margin-top:12px;font-size:11.5px">
                ECE giảm từ ${soLe(hieuChuan.ece_before, 4)} xuống ${soLe(hieuChuan.ece_after, 4)} sau hiệu chuẩn.
              </p>
            </div>
          </section>
        </div>

        <section class="card hien-dan" style="--tre:400ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Hiệu chuẩn theo khoảng xác suất</h2>
              <p class="card-sub">Lệch = tỉ lệ giả thực tế − xác suất model dự đoán, tính theo điểm phần trăm.</p>
            </div>
          </div>
          <div class="table-wrap">
            <table class="table">
              <thead>
                <tr>
                  <th>Khoảng xác suất</th>
                  <th>Số review</th>
                  <th>Xác suất TB</th>
                  <th>Tỉ lệ giả thực tế</th>
                  <th>Lệch</th>
                </tr>
              </thead>
              <tbody>
                ${ngan.map((muc) => `
                  <tr>
                    <td class="cell-num">${soLe(muc.low, 2)} – ${soLe(muc.high, 2)}</td>
                    <td class="cell-num">${so(muc.count)}</td>
                    <td class="cell-num">${soLe(Number(muc.mean_predicted) * 100, 2)}%</td>
                    <td class="cell-num">${soLe(Number(muc.observed_fake_rate) * 100, 2)}%</td>
                    <td class="cell-num cell-muted">${lechDiem(muc.observed_fake_rate, muc.mean_predicted)}</td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        </section>
      </div>`;
  }

  maTran(cm, tong) {
    const tiLe = (giaTri) => (tong ? `${((Number(giaTri) / tong) * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%` : '—');
    const o = (giaTri, lop, nhan) => `
      <div class="confusion-cell ${lop}">
        <strong>${so(giaTri)}</strong>
        <span>${nhan} · ${tiLe(giaTri)}</span>
      </div>`;

    return `
      <div class="confusion" role="table" aria-label="Ma trận nhầm lẫn">
        <span></span>
        <span class="confusion-head">Dự đoán Thật</span>
        <span class="confusion-head">Dự đoán Giả</span>

        <span class="confusion-label">Thực tế Thật</span>
        ${o(cm.tn, 'is-hit', 'đúng')}
        ${o(cm.fp, 'is-miss', 'nhầm')}

        <span class="confusion-label">Thực tế Giả</span>
        ${o(cm.fn, 'is-miss', 'nhầm')}
        ${o(cm.tp, 'is-hit', 'đúng')}
      </div>`;
  }
}
