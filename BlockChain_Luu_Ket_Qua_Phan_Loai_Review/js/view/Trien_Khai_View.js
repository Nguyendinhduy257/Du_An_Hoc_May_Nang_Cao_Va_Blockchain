// View Owner triển khai: dữ liệu nào sẽ ghi kèm Merkle root, trình tự 5 bước và trạng thái sổ hash mô phỏng.
// Không bịa địa chỉ contract hay transaction hash vì data_meta.js không chứa hai trường đó.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem } from '../common/Dinh_Dang.js';
import { theChiSo, khungDangTai, khungLoi, theKv, phanTram } from '../common/Thanh_Phan.js';

const CAC_BUOC = [
  {
    ten: 'Chốt phiên bản dữ liệu',
    mo: 'Ghi lại mã phiên bản và thời điểm sinh để mọi bên tham chiếu cùng một bản.',
  },
  {
    ten: 'Tính Merkle root',
    mo: 'Băm từng review sau chuẩn hoá, ghép cặp dần đến khi còn đúng một root.',
  },
  {
    ten: 'Ghi root vào sổ hash',
    mo: 'Ghi root, ngưỡng quyết định và mã model run vào sổ hash nội bộ (mô phỏng blockchain).',
  },
  {
    ten: 'Đối chiếu sau khi ghi',
    mo: 'Đọc lại root từ contract rồi so với root tính trong PostgreSQL.',
  },
  {
    ten: 'Công bố cho auditor và verifier',
    mo: 'Hai vai trò dùng root này để kiểm toán chuỗi và xác thực từng review.',
  },
];

export class TrienKhaiView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = khungLoi({
        tieuDe: 'Không đọc được dữ liệu triển khai',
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
    const { info } = meta;

    return `
      <div class="stack">
        <div class="stat-grid cols-3">
          ${theChiSo({ nhan: 'Phiên bản dữ liệu', chu: info.data_version, ghiChu: 'Mã 12 ký tự sinh từ nội dung review', nhanManh: true, tre: 40 })}
          ${theChiSo({ nhan: 'Dòng test', giaTri: info.rows_test, ghiChu: 'Số review dùng để đánh giá model', tre: 100 })}
          ${theChiSo({ nhan: 'Ngưỡng quyết định', chu: phanTram(info.threshold), ghiChu: 'Xác suất giả tối thiểu để kết luận Giả', tre: 160 })}
        </div>

        <div class="split">
          <a class="card hien-dan the-bam" style="--tre:220ms" href="chi-tiet-phien-ban.html">
            <div class="card-head">
              <div>
                <h2 class="card-title">Dữ liệu ghi kèm root</h2>
                <p class="card-sub">Các trường định danh phiên bản, lấy nguyên từ data_meta.js.</p>
              </div>
            </div>
            <div class="card-body">
              ${theKv([
                { nhan: 'Model', giaTri: info.model },
                { nhan: 'Model run', giaTri: info.model_run_id, so: true },
                { nhan: 'Mã phiên bản', giaTri: info.data_version },
                { nhan: 'Ngưỡng', giaTri: phanTram(info.threshold), so: true },
                { nhan: 'Sinh lúc', giaTri: thoiDiem(info.generated_at) },
                { nhan: 'Nguồn', giaTri: info.source },
              ])}
            </div>
            <div class="the-bam-foot">
              <span>Xem chi tiết phiên bản</span>
              <span class="the-bam-icon">${bieuTuong('mo_lo', 15)}</span>
            </div>
          </a>

          <a class="card hien-dan the-bam" style="--tre:280ms" href="chi-tiet-trang-thai-onchain.html">
            <div class="card-head">
              <div>
                <h2 class="card-title">Trạng thái sổ hash</h2>
                <p class="card-sub">Chỉ báo những gì dữ liệu demo thực sự có.</p>
              </div>
            </div>
            <div class="card-body">
              <div class="state state-inline">
                <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
                <p class="state-title">Chưa có giao dịch trong dữ liệu demo</p>
                <p class="state-text">
                  data_meta.js không chứa địa chỉ contract hay transaction hash, nên trang không hiển thị
                  giá trị thay thế. Khi back-end chạy, root và giao dịch sẽ do API trả về.
                </p>
              </div>
            </div>
            <div class="the-bam-foot">
              <span>Xem chi tiết trạng thái</span>
              <span class="the-bam-icon">${bieuTuong('mo_lo', 15)}</span>
            </div>
          </a>
        </div>

        <a class="card hien-dan the-bam" style="--tre:340ms" href="chi-tiet-trinh-tu-trienn-khai.html">
          <div class="card-head">
            <div>
              <h2 class="card-title">Trình tự triển khai</h2>
              <p class="card-sub">Năm bước cố định, làm đúng thứ tự để root trên contract khớp dữ liệu.</p>
            </div>
          </div>
          <div class="card-body">
            <ol class="checklist">
              ${CAC_BUOC.map((buoc, chiSo) => `
                <li class="checklist-item">
                  <span class="checklist-mark">${chiSo + 1}</span>
                  <span>
                    <span class="checklist-title">${thoat(buoc.ten)}</span>
                    <span class="checklist-sub">${thoat(buoc.mo)}</span>
                  </span>
                </li>`).join('')}
            </ol>
          </div>
          <div class="the-bam-foot">
            <span>Xem chi tiết trình tự</span>
            <span class="the-bam-icon">${bieuTuong('mo_lo', 15)}</span>
          </div>
        </a>

        <section class="card hien-dan" style="--tre:400ms">
          <div class="card-head">
            <div>
              <h2 class="card-title">Bước tiếp theo</h2>
              <p class="card-sub">Hai trang dùng trực tiếp root sau khi ghi.</p>
            </div>
          </div>
          <div class="card-body">
            <div class="link-list">
              <a class="link-row" href="../../Tap_Du_Lieu.html">
                <span class="link-icon">${bieuTuong('tap_du_lieu', 16)}</span>
                <span>
                  <span class="link-title">Đăng ký phiên bản dataset</span>
                  <span class="link-sub">Ghi Merkle root của phiên bản ${thoat(info.data_version)}.</span>
                </span>
              </a>
              <a class="link-row" href="../../Xac_Minh.html">
                <span class="link-icon">${bieuTuong('xac_minh', 16)}</span>
                <span>
                  <span class="link-title">Đối chiếu Merkle proof</span>
                  <span class="link-sub">Kiểm tra một review có nằm trong lô đã ghi sổ hash.</span>
                </span>
              </a>
            </div>
          </div>
        </section>

        <p class="faint" style="font-size:11.5px">
          ${so(info.rows_test)} dòng test · ${thoat(info.source)}
        </p>
      </div>`;
  }
}
