// View Owner cấu hình: tham số huấn luyện, ngưỡng quyết định và giới hạn khi nhập tay.

import { so, thoat } from '../common/Dinh_Dang.js';
import { khungDangTai, khungLoi, theKv, phanTram, soLe } from '../common/Thanh_Phan.js';

export class CauHinhView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được cấu hình',
        thongDiep: loi,
        goiY: 'Chạy: python -m http.server 8000 tại thư mục gốc dự án, rồi mở lại trang.',
      });
      return;
    }
    if (!duLieu) {
      app.innerHTML = khungDangTai(3);
      return;
    }
    app.innerHTML = this.khungChinh(duLieu.meta);
  }

  khungChinh(meta) {
    const { info, kyThuat } = meta;
    const metrics = kyThuat.metrics || {};
    const cauHinh = metrics.config || {};
    const tfidf = cauHinh.tfidf || {};
    const sgd = cauHinh.sgd_classifier || {};
    const tap = metrics.dataset || {};
    const kiemDinh = metrics.validation || {};
    const hieuChuan = metrics.calibration || {};

    return `
      <div class="stack">
        <section class="card hien-dan" style="--tre:0ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Vector hoá và huấn luyện</h2>
              <p class="card-sub">Giá trị lấy từ data_meta.js — mô tả ${thoat(info.model)}.</p>
            </div>
          </div>
          <div class="card-body">
            ${theKv([
              { nhan: 'TF-IDF min_df', giaTri: tfidf.min_df, so: true },
              { nhan: 'n-gram', giaTri: Array.isArray(tfidf.ngram_range) ? tfidf.ngram_range.join(' – ') : '—', so: true },
              { nhan: 'max_features', giaTri: so(tfidf.max_features), so: true },
              { nhan: 'sublinear_tf', giaTri: tfidf.sublinear_tf ? 'Bật' : 'Tắt' },
              { nhan: 'lowercase', giaTri: tfidf.lowercase ? 'Bật' : 'Tắt' },
              { nhan: 'strip_accents', giaTri: tfidf.strip_accents || '—' },
              { nhan: 'SGD loss', giaTri: sgd.loss || '—' },
              { nhan: 'SGD alpha', giaTri: soLe(sgd.alpha, 4), so: true },
              { nhan: 'SGD max_iter', giaTri: so(sgd.max_iter), so: true },
              { nhan: 'SGD tol', giaTri: soLe(sgd.tol, 3), so: true },
              { nhan: 'random_state', giaTri: sgd.random_state ?? '—', so: true },
              { nhan: 'Tỉ lệ train / val / test', giaTri: `${phanTram(cauHinh.train_ratio)} / ${phanTram(cauHinh.val_ratio)} / ${phanTram(cauHinh.test_ratio)}`, so: true },
            ])}
          </div>
        </section>

        <section class="card hien-dan" style="--tre:80ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Ngưỡng và hiệu chuẩn</h2>
              <p class="card-sub">Ngưỡng đang dùng khi kết luận review là giả, kèm hiệu chuẩn Platt.</p>
            </div>
          </div>
          <div class="card-body">
            ${theKv([
              { nhan: 'Ngưỡng đang dùng', giaTri: phanTram(info.threshold), so: true },
              { nhan: 'Ngưỡng tốt nhất trên val', giaTri: phanTram(kiemDinh.best_threshold), so: true },
              { nhan: 'F1 tốt nhất trên val', giaTri: phanTram(kiemDinh.best_f1), so: true },
              { nhan: 'Phương pháp hiệu chuẩn', giaTri: hieuChuan.method || '—' },
              { nhan: 'platt_slope', giaTri: soLe(hieuChuan.platt_slope, 3), so: true },
              { nhan: 'platt_intercept', giaTri: soLe(hieuChuan.platt_intercept, 3), so: true },
              { nhan: 'ECE trước hiệu chuẩn', giaTri: soLe(hieuChuan.ece_before, 4), so: true },
              { nhan: 'ECE sau hiệu chuẩn', giaTri: soLe(hieuChuan.ece_after, 4), so: true },
              { nhan: 'Brier sau hiệu chuẩn', giaTri: soLe(hieuChuan.brier_after, 4), so: true },
            ])}
          </div>
        </section>

        <section class="card hien-dan" style="--tre:160ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Quy mô dữ liệu và giới hạn nhập tay</h2>
              <p class="card-sub">Các con số này quyết định trang nhập tay nhận tối đa bao nhiêu dòng.</p>
            </div>
          </div>
          <div class="card-body">
            ${theKv([
              { nhan: 'Dòng train', giaTri: so(tap.rows_train), so: true },
              { nhan: 'Dòng validation', giaTri: so(tap.rows_val), so: true },
              { nhan: 'Dòng test', giaTri: so(tap.rows_test), so: true },
              { nhan: 'Số đặc trưng', giaTri: so(tap.n_features), so: true },
              { nhan: 'Trang mẫu', giaTri: `${so(info.sample_page_size)} dòng`, so: true },
              { nhan: 'Tối đa mỗi lần tải', giaTri: `${so(info.max_upload_rows)} dòng`, so: true },
              { nhan: 'Giới hạn thời gian dịch', giaTri: `${so(info.max_upload_translate_seconds)} giây`, so: true },
              { nhan: 'Tối thiểu số từ', giaTri: `${so(info.min_useful_words)} từ`, so: true },
              { nhan: 'Ngưỡng từ cho bot/boost', giaTri: `${so(info.bot_max_words)} từ`, so: true },
              { nhan: 'Tỉ lệ token quen tối thiểu', giaTri: phanTram(info.min_known_token_ratio), so: true },
            ])}
          </div>
        </section>
      </div>`;
  }
}
