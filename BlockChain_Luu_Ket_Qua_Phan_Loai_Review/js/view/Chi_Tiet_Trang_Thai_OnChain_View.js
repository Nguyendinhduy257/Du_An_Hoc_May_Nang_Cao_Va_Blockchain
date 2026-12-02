// View chi tiết Trạng thái sổ hash (admin).
// Dữ liệu demo không có contract address / transaction hash / Merkle root nên trang
// hiển thị đúng trạng thái trống và giải thích điều kiện để có dữ liệu thật.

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

const DIEU_KIEN = [
  {
    ten: 'Máy chủ API đang chạy',
    mo: 'MaNguon/BlockChain/api_server.py phục vụ /api/blockchain và kết nối PostgreSQL.',
    ghiChu: 'Thiếu bước này thì mọi trường đối chiếu sổ hash đều trống.',
  },
  {
    ten: 'Sổ hash nội bộ đã được khởi tạo',
    mo: 'Contract nhận Merkle root cùng ngưỡng quyết định và mã model run.',
    ghiChu: 'Địa chỉ contract chỉ hiển thị khi lấy được từ back-end, không nhập tay.',
  },
  {
    ten: 'Root đã được đối chiếu',
    mo: 'Root đọc lại từ contract phải trùng root tính từ PostgreSQL của phiên bản đang xem.',
    ghiChu: 'Lệch nhau nghĩa là dữ liệu đã bị sửa sau khi ghi.',
  },
];

export class ChiTietTrangThaiOnChainView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được chi tiết trạng thái sổ hash',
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
          nhom: 'Owner · Trạng thái sổ hash',
          tieuDe: 'Trạng thái sổ hash',
          moTa: 'Merkle root, transaction hash và địa chỉ contract của phiên bản đang xem. Ba giá trị này chỉ có khi back-end đã ghi giao dịch thật.',
          the: [
            { nhan: 'Trạng thái', giaTri: 'Chưa ghi', mo: true },
            { nhan: 'Merkle root', giaTri: '—', mo: true },
            { nhan: 'Transaction hash', giaTri: '—', mo: true },
            { nhan: 'Địa chỉ contract', giaTri: '—', mo: true },
          ],
          quayVe: { href: 'deploy.html', nhan: 'Về Triển khai' },
        })}

        <div class="ct-layout">
          <div class="ct-main">
            ${mucChiTiet({
              tieuDe: 'Chưa có giao dịch trong dữ liệu demo',
              moTa: 'Trang không điền giá trị thay thế vào chỗ trống.',
              tre: 60,
              noiDung: `
                <div class="state state-inline state-error">
                  <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
                  <p class="state-title">data_meta.js không chứa thông tin sổ hash</p>
                  <p class="state-text">
                    Tệp dữ liệu demo chỉ có thông tin phiên bản, model và tham số phân loại. Không có
                    contract address, transaction hash hay Merkle root, nên ba ô phía trên để trống
                    thay vì hiển thị hash giả.
                  </p>
                </div>`,
            })}

            ${mucChiTiet({
              tieuDe: 'Ba điều kiện để hiển thị dữ liệu thật',
              moTa: 'Cần đồng thời cả ba, thiếu một điều kiện là chưa kết luận được.',
              tre: 120,
              noiDung: `
                <div class="ct-flow">
                  ${DIEU_KIEN.map((dieuKien, chiSo) => `
                    <div class="ct-step">
                      <span class="ct-step-mark">${chiSo + 1}</span>
                      <div>
                        <p class="ct-step-title">${thoat(dieuKien.ten)}</p>
                        <p class="ct-step-text">${thoat(dieuKien.mo)}</p>
                        <p class="ct-step-note">${thoat(dieuKien.ghiChu)}</p>
                      </div>
                    </div>`).join('')}
                </div>`,
            })}

            ${mucChiTiet({
              tieuDe: 'Phiên bản tham chiếu',
              moTa: 'Khi có root trong sổ hash, root sẽ được đối chiếu với phiên bản này.',
              tre: 180,
              noiDung: theKv([
                { nhan: 'Mã phiên bản', giaTri: info.data_version },
                { nhan: 'Model', giaTri: info.model },
                { nhan: 'Model run', giaTri: info.model_run_id, so: true },
                { nhan: 'Ngưỡng quyết định', giaTri: phanTram(info.threshold), so: true },
                { nhan: 'Dòng test', giaTri: so(info.rows_test), so: true },
                { nhan: 'Sinh lúc', giaTri: thoiDiem(info.generated_at) },
              ], 2),
            })}
          </div>

          <aside class="ct-aside">
            ${mucChiTiet({
              tieuDe: 'Nguyên tắc hiển thị',
              moTa: 'Vì sao không có số liệu giả.',
              tre: 100,
              noiDung: `
                <p class="ct-note is-warn">
                  Địa chỉ contract và transaction hash là bằng chứng công khai. Hiển thị giá trị tự sinh
                  sẽ khiến người kiểm toán xác minh sai, nên trang để trống đến khi có dữ liệu thật.
                </p>`,
            })}

            ${mucChiTiet({
              tieuDe: 'Khác biệt với bản ghi PostgreSQL',
              moTa: 'Hai nơi lưu hai loại thông tin khác nhau.',
              tre: 160,
              noiDung: `
                <dl class="ct-facts">
                  <div class="ct-fact"><dt>PostgreSQL</dt><dd>Sinh root, giữ lịch sử</dd></div>
                  <div class="ct-fact"><dt>Sổ hash nội bộ</dt><dd>Giữ root, event và tham số mô phỏng</dd></div>
                  <div class="ct-fact"><dt>Đối chiếu</dt><dd>So root hai bên</dd></div>
                </dl>`,
            })}
          </aside>
        </div>
      </div>`;
  }
}
