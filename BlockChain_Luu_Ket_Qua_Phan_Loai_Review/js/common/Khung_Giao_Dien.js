// Khung giao diện dùng chung: dựng sidebar + topbar + vùng #app cho mọi trang.
// View của từng trang chỉ render nội dung vào #app, không lặp lại khung.

import { bieuTuong } from './Bieu_Tuong.js';
import { API_BASE } from './Goi_API.js';

const DIEU_HUONG = [
  { khoa: 'trang-chinh', nhan: 'Tổng quan', href: 'Trang_Chinh.html', icon: 'tong_quan' },
  { khoa: 'bo-suu-tap', nhan: 'Hash Collections', href: 'Bo_Suu_Tap_Hash.html', icon: 'bo_suu_tap' },
  { khoa: 'tap-du-lieu', nhan: 'Dataset', href: 'Tap_Du_Lieu.html', icon: 'tap_du_lieu' },
  { khoa: 'ket-qua', nhan: 'ML Results', href: 'Ket_Qua_ML.html', icon: 'ket_qua' },
  { khoa: 'nguon-goc', nhan: 'Provenance', href: 'Nguon_Goc.html', icon: 'nguon_goc' },
  { khoa: 'xac-minh', nhan: 'Xác minh', href: 'Xac_Minh.html', icon: 'xac_minh' },
];

const DIEU_HUONG_VAI_TRO = [
  { nhan: 'Owner', href: 'roles/owner/index.html', icon: 'chu_so_huu' },
  { nhan: 'Auditor', href: 'roles/auditor/index.html', icon: 'kiem_toan' },
  { nhan: 'Verifier', href: 'roles/verifier/index.html', icon: 'xac_minh' },
  { nhan: 'Quản trị sàn', href: 'roles/admin/index.html', icon: 'cau_hinh' },
  { nhan: 'Sàn mua hàng', href: 'roles/shopper/index.html', icon: 'nguon_goc' },
];

function thanhDieuHuong(active) {
  return DIEU_HUONG.map((muc) => {
    const dangMo = muc.khoa === active;
    return `
      <a class="nav-link${dangMo ? ' is-active' : ''}" href="${muc.href}"${dangMo ? ' aria-current="page"' : ''}>
        ${bieuTuong(muc.icon, 18, 'nav-icon')}
        <span>${muc.nhan}</span>
      </a>`;
  }).join('');
}

function thanhDieuHuongVaiTro() {
  return DIEU_HUONG_VAI_TRO.map((muc) => `
    <a class="nav-link" href="${muc.href}"${muc.external ? ' target="_blank" rel="noopener"' : ''}>
      ${bieuTuong(muc.icon, 18, 'nav-icon')}
      <span>${muc.nhan}</span>
    </a>`).join('');
}

export function dungKhung({ active, tieuDe, moTa }) {
  const mayChuApi = API_BASE.replace(/^https?:\/\//, '');

  document.body.innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="Trang_Chinh.html">
        <span class="brand-mark">TR</span>
        <span>
          <span class="brand-name">TrustReview</span>
          <span class="brand-sub">Integrity console</span>
        </span>
      </a>
      <nav class="nav" aria-label="Điều hướng chính">
        <p class="nav-label">Không gian làm việc</p>
        ${thanhDieuHuong(active)}
        <p class="nav-label">Theo vai trò</p>
        ${thanhDieuHuongVaiTro()}
      </nav>
      <div class="sidebar-foot">
        <span class="api-note">${bieuTuong('lien_ket', 12)} <code>${mayChuApi}</code></span>
        <p>Mô phỏng blockchain · PostgreSQL</p>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-title">
          <h1>${tieuDe}</h1>
          <p class="topbar-sub">${moTa}</p>
        </div>
        <div class="topbar-actions">
          <button class="btn btn-sm" data-tai-lai>
            ${bieuTuong('lam_moi', 14)}
            <span>Làm mới</span>
          </button>
        </div>
      </header>
      <main class="page" id="app"></main>
    </div>
  `;

  document.title = `${tieuDe} · TrustReview`;
  document.body.querySelector('[data-tai-lai]').addEventListener('click', () => location.reload());
}
