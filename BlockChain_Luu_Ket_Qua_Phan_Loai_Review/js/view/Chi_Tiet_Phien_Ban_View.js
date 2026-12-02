// View chi tiết Phiên bản dữ liệu (admin): bản ghi định danh mà sổ hash tham chiếu khi ghi root.
// Mọi giá trị lấy nguyên từ data_meta.js, không suy diễn thêm.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem } from '../common/Dinh_Dang.js';
import {
  khungDangTai,
  khungLoi,
  theKv,
  phanTram,
  dauTrangChiTiet,
  mucChiTiet,
} from '../common/Thanh_Phan.js?v=2';

export class ChiTietPhienBanView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được chi tiết phiên bản',
        thongDiep: loi,
        goiY: 'Mở trang qua máy chủ: python -m http.server 8000 tại thư mục gốc dự án.',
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
    const { info } = meta;

    return `
      <div class="stack">
        ${dauTrangChiTiet({
          nhom: 'Owner · Triển khai contract',
          tieuDe: 'Phiên bản dữ liệu',
          moTa: 'Bản ghi định danh mà sổ hash nội bộ dùng để tham chiếu khi ghi Merkle root. Toàn bộ giá trị lấy nguyên từ data_meta.js.',
          the: [
            { nhan: 'Mã phiên bản', giaTri: info.data_version },
            { nhan: 'Model run', giaTri: info.model_run_id, so: true },
            { nhan: 'Ngưỡng quyết định', giaTri: phanTram(info.threshold), so: true },
            { nhan: 'Dòng test', giaTri: so(info.rows_test), so: true },
          ],
          quayVe: { href: 'deploy.html', nhan: 'Về Triển khai' },
        })}

        <div class="ct-layout">
          <div class="ct-main">
            ${mucChiTiet({
              tieuDe: 'Định danh phiên bản',
              moTa: 'Sáu trường buộc phải khớp giữa PostgreSQL và contract.',
              tre: 60,
              noiDung: theKv([
                { nhan: 'Mã phiên bản', giaTri: info.data_version },
                { nhan: 'Model', giaTri: info.model },
                { nhan: 'Model run', giaTri: info.model_run_id, so: true },
                { nhan: 'Ngưỡng quyết định', giaTri: phanTram(info.threshold), so: true },
                { nhan: 'Sinh lúc', giaTri: thoiDiem(info.generated_at) },
                { nhan: 'Nguồn dữ liệu', giaTri: info.source },
              ], 2),
            })}

            ${mucChiTiet({
              tieuDe: 'Tham số vận hành',
              moTa: 'Giới hạn áp dụng khi đọc, dịch và phân loại review trong phiên bản này.',
              tre: 120,
              noiDung: theKv([
                { nhan: 'Dòng test', giaTri: so(info.rows_test), so: true },
                { nhan: 'Dòng validation', giaTri: so(info.rows_val), so: true },
                { nhan: 'Kích thước trang mẫu', giaTri: so(info.sample_page_size), so: true },
                { nhan: 'Tối đa mỗi lần tải', giaTri: so(info.max_upload_rows), so: true },
                { nhan: 'Giới hạn thời gian dịch', giaTri: `${so(info.max_upload_translate_seconds)} giây`, so: true },
                { nhan: 'Tối thiểu số từ', giaTri: `${so(info.min_useful_words)} từ`, so: true },
                { nhan: 'Tối đa từ bot / boost', giaTri: `${so(info.bot_max_words)} từ`, so: true },
                { nhan: 'Tỉ lệ token quen tối thiểu', giaTri: phanTram(info.min_known_token_ratio), so: true },
              ], 2),
            })}

            ${mucChiTiet({
              tieuDe: 'Thứ tự category mẫu',
              moTa: 'Thứ tự ưu tiên dùng khi nhóm kết quả phân loại trước khi ghi root.',
              tre: 180,
              noiDung: `
                <div class="chip-row">
                  ${(info.category_order || []).map((ten, chiSo) => `
                    <span class="chip">
                      <span class="num" style="color:var(--faint)">${chiSo + 1}</span>
                      ${thoat(ten)}
                    </span>`).join('')}
                </div>`,
            })}
          </div>

          <aside class="ct-aside">
            ${mucChiTiet({
              tieuDe: 'Toàn vẹn dữ liệu',
              moTa: 'Thông tin dùng để đối chiếu sau khi ghi vào sổ hash.',
              tre: 100,
              noiDung: `
                <dl class="ct-facts">
                  <div class="ct-fact"><dt>Sinh lúc</dt><dd>${thoat(thoiDiem(info.generated_at))}</dd></div>
                  <div class="ct-fact"><dt>Model</dt><dd>${thoat(info.model)}</dd></div>
                  <div class="ct-fact"><dt>Model run</dt><dd>${thoat(info.model_run_id)}</dd></div>
                  <div class="ct-fact"><dt>Nguồn</dt><dd>${thoat(info.source)}</dd></div>
                </dl>
                <p class="ct-note" style="margin-top:12px">
                  Mã phiên bản sinh từ nội dung review, nên chỉ cần một review thay đổi là mã đổi theo.
                </p>`,
            })}

            ${mucChiTiet({
              tieuDe: 'Đi tiếp',
              moTa: 'Các trang dùng trực tiếp phiên bản này.',
              tre: 160,
              noiDung: `
                <div class="link-list">
                  <a class="link-row" href="deploy.html">
                    <span class="link-icon">${bieuTuong('chu_so_huu', 16)}</span>
                    <span>
                      <span class="link-title">Trình tự triển khai</span>
                      <span class="link-sub">Năm bước ghi root vào sổ hash nội bộ.</span>
                    </span>
                  </a>
                  <a class="link-row" href="../../Tap_Du_Lieu.html">
                    <span class="link-icon">${bieuTuong('tap_du_lieu', 16)}</span>
                    <span>
                      <span class="link-title">Đăng ký dataset</span>
                      <span class="link-sub">Ghi Merkle root của phiên bản ${thoat(info.data_version)}.</span>
                    </span>
                  </a>
                </div>`,
            })}
          </aside>
        </div>
      </div>`;
  }
}
