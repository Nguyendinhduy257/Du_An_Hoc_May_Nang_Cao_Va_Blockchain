// View chi tiết Trình tự triển khai (admin): năm bước đưa Merkle root lên contract.
// Nội dung mô tả quy trình của dự án; không sinh hash hay địa chỉ.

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

const CAC_BUOC = [
  {
    ten: 'Chốt phiên bản dữ liệu',
    mo: 'Ghi lại mã phiên bản và thời điểm sinh để mọi bên tham chiếu cùng một bản.',
    chiTiet: 'Mã phiên bản sinh từ toàn bộ nội dung review qua SHA-256. Mã này là khóa tham chiếu chung giữa PostgreSQL và contract.',
  },
  {
    ten: 'Tính Merkle root',
    mo: 'Băm từng review sau chuẩn hoá, ghép cặp dần đến khi còn đúng một root.',
    chiTiet: 'Mỗi review được chuẩn hoá (chữ thường, gộp khoảng trắng) rồi băm SHA-256. Các hash lá ghép cặp lên cây Merkle cho đến khi chỉ còn một root.',
  },
  {
    ten: 'Ghi root vào sổ hash',
    mo: 'Ghi root, ngưỡng quyết định và mã model run vào sổ hash nội bộ.',
    chiTiet: 'Hàm ghi nhận ba giá trị: Merkle root, ngưỡng quyết định và model_run_id. Sau khi giao dịch được xác nhận, ba giá trị này không sửa được.',
  },
  {
    ten: 'Đối chiếu sau khi ghi',
    mo: 'Đọc lại root từ contract rồi so với root tính trong PostgreSQL.',
    chiTiet: 'Back-end đọc root từ contract, tính lại root từ dữ liệu trong PostgreSQL rồi so sánh. Chỉ khi khớp, phiên bản mới được coi là hợp lệ.',
  },
  {
    ten: 'Công bố cho auditor và verifier',
    mo: 'Hai vai trò dùng root này để kiểm toán chuỗi và xác thực từng review.',
    chiTiet: 'Auditor kiểm tra toàn bộ chuỗi bằng root; verifier xác thực một review bằng Merkle proof đi kèm.',
  },
];

export class ChiTietTrinhTuView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được chi tiết trình tự triển khai',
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
          tieuDe: 'Trình tự triển khai',
          moTa: 'Năm bước cố định để ghi Merkle root của phiên bản dữ liệu vào sổ hash nội bộ. Làm sai thứ tự thì root lưu trữ không khớp PostgreSQL.',
          the: [
            { nhan: 'Số bước', giaTri: '5' },
            { nhan: 'Mã phiên bản', giaTri: info.data_version },
            { nhan: 'Model run', giaTri: info.model_run_id, so: true },
            { nhan: 'Ngưỡng quyết định', giaTri: phanTram(info.threshold), so: true },
          ],
          quayVe: { href: 'deploy.html', nhan: 'Về Triển khai' },
        })}

        <div class="ct-layout">
          <div class="ct-main">
            ${mucChiTiet({
              tieuDe: 'Năm bước triển khai',
              moTa: 'Mỗi bước chỉ bắt đầu khi bước trước đã xong.',
              tre: 60,
              noiDung: `
                <div class="ct-flow">
                  ${CAC_BUOC.map((buoc, chiSo) => `
                    <div class="ct-step">
                      <span class="ct-step-mark">${chiSo + 1}</span>
                      <div>
                        <p class="ct-step-title">${thoat(buoc.ten)}</p>
                        <p class="ct-step-text">${thoat(buoc.mo)}</p>
                        <p class="ct-step-note">${thoat(buoc.chiTiet)}</p>
                      </div>
                    </div>`).join('')}
                </div>`,
            })}

            ${mucChiTiet({
              tieuDe: 'Tham chiếu phiên bản',
              moTa: 'Cả năm bước dùng chung một phiên bản dữ liệu.',
              tre: 120,
              noiDung: theKv([
                { nhan: 'Mã phiên bản', giaTri: info.data_version },
                { nhan: 'Model', giaTri: info.model },
                { nhan: 'Model run', giaTri: info.model_run_id, so: true },
                { nhan: 'Ngưỡng quyết định', giaTri: phanTram(info.threshold), so: true },
                { nhan: 'Sinh lúc', giaTri: thoiDiem(info.generated_at) },
                { nhan: 'Nguồn', giaTri: info.source },
              ], 2),
            })}
          </div>

          <aside class="ct-aside">
            ${mucChiTiet({
              tieuDe: 'Ai dùng kết quả',
              moTa: 'Hai vai trò đọc root sau khi ghi.',
              tre: 100,
              noiDung: `
                <div class="link-list">
                  <a class="link-row" href="../auditor/audit-chain.html">
                    <span class="link-icon">${bieuTuong('kiem_toan', 16)}</span>
                    <span>
                      <span class="link-title">Auditor · Kiểm toán chuỗi</span>
                      <span class="link-sub">Đối chiếu toàn bộ chuỗi với root.</span>
                    </span>
                  </a>
                  <a class="link-row" href="../verifier/verify-result.html">
                    <span class="link-icon">${bieuTuong('xac_minh', 16)}</span>
                    <span>
                      <span class="link-title">Verifier · Xác thực kết quả</span>
                      <span class="link-sub">Kiểm tra một review bằng Merkle proof.</span>
                    </span>
                  </a>
                </div>`,
            })}

            ${mucChiTiet({
              tieuDe: 'Nếu sai thứ tự',
              moTa: 'Hậu quả cụ thể, không phải cảnh báo chung.',
              tre: 160,
              noiDung: `
                <p class="ct-note is-warn">
                  Ghi root trước khi chốt phiên bản sẽ khiến sổ hash giữ root của bản cũ. Mọi lần
                  đối chiếu sau đó đều thất bại và phải ghi lại từ bước một.
                </p>`,
            })}
          </aside>
        </div>
      </div>`;
  }
}
