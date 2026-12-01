// Khung giao diện cho 9 trang theo vai trò: sidebar của vai trò, bộ chuyển vai trò ở topbar,
// và đường quay lại ứng dụng chính. Dùng lại token và component trong Giao_Dien.css.

import { bieuTuong } from './Bieu_Tuong.js';

export const VAI_TRO = {
  owner: { ten: 'Owner', moTa: 'Chủ sở hữu hệ thống', icon: 'chu_so_huu' },
  auditor: { ten: 'Auditor', moTa: 'Kiểm toán dữ liệu', icon: 'kiem_toan' },
  verifier: { ten: 'Verifier', moTa: 'Xác thực kết quả', icon: 'xac_minh' },
  admin: { ten: 'Admin sàn', moTa: 'Quản trị sàn thương mại', icon: 'cau_hinh' },
  shopper: { ten: 'Sàn mua hàng', moTa: 'Trải nghiệm mua sắm và review', icon: 'nguon_goc' },
};

const MUC = {
  owner: [
    { khoa: 'owner-tong-quan', nhan: 'Tổng quan', href: 'index.html', icon: 'tong_quan' },
    { khoa: 'owner-cau-hinh', nhan: 'Cấu hình hệ thống', href: 'config.html', icon: 'cau_hinh' },
    { khoa: 'owner-trien-khai', nhan: 'Triển khai contract', href: 'deploy.html', icon: 'chu_so_huu' },
  ],
  auditor: [
    { khoa: 'auditor-tong-quan', nhan: 'Tổng quan kiểm toán', href: 'index.html', icon: 'tong_quan' },
    { khoa: 'auditor-chuoi', nhan: 'Kiểm toán chuỗi dữ liệu', href: 'audit-chain.html', icon: 'kiem_toan' },
    { khoa: 'auditor-proof', nhan: 'Đối chiếu proof', href: 'verify-proof.html', icon: 'xac_minh' },
  ],
  verifier: [
    { khoa: 'verifier-tong-quan', nhan: 'Tổng quan', href: 'index.html', icon: 'tong_quan' },
    { khoa: 'verifier-ket-qua', nhan: 'Xác minh kết quả ML', href: 'verify-result.html', icon: 'ket_qua' },
    { khoa: 'verifier-entry', nhan: 'Chi tiết entry', href: 'prove-entry.html', icon: 'bo_suu_tap' },
  ],
  admin: [
    { khoa: 'admin-dashboard', nhan: 'Tổng quan', href: '#overview', icon: 'tong_quan' },
    { khoa: 'admin-reviews', nhan: 'Kiểm duyệt review', href: '#reviews', icon: 'ket_qua' },
    { khoa: 'admin-products', nhan: 'Sản phẩm & đơn hàng', href: '#catalog', icon: 'tap_du_lieu' },
    { khoa: 'admin-notifications', nhan: 'Thông báo', href: '#notifications', icon: 'canh_bao' },
    { khoa: 'admin-complaints', nhan: 'Khiếu nại', href: '#complaints', icon: 'kiem_toan' },
    { khoa: 'admin-provenance', nhan: 'Nguồn gốc & kiểm toán', href: '#provenance', icon: 'nguon_goc' },
  ],
  shopper: [
    { khoa: 'shopper-store', nhan: 'Cửa hàng', href: '#store-view', icon: 'tap_du_lieu' },
    { khoa: 'shopper-orders', nhan: 'Đơn hàng & review', href: '#orders-view', icon: 'ket_qua' },
  ],
};

function thanhDieuHuong(vaiTro, active) {
  return MUC[vaiTro].map((muc) => {
    const dangMo = muc.khoa === active;
    return `
      <a class="nav-link${dangMo ? ' is-active' : ''}" href="${muc.href}"${dangMo ? ' aria-current="page"' : ''}>
        ${bieuTuong(muc.icon, 18, 'nav-icon')}
        <span>${muc.nhan}</span>
      </a>`;
  }).join('');
}

function boChuyenVaiTro(vaiTro) {
  return Object.entries(VAI_TRO).map(([khoa, thongTin]) => `
    <a class="chip${khoa === vaiTro ? ' chip-accent' : ''}" href="../${khoa}/index.html"
       title="${thongTin.moTa}">${thongTin.ten}</a>`).join('');
}

export function dungKhungVaiTro({ vaiTro, active, tieuDe, moTa }) {
  const thongTin = VAI_TRO[vaiTro];

  document.body.innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="index.html">
        <span class="brand-mark">TR</span>
        <span>
          <span class="brand-name">TrustReview</span>
          <span class="brand-sub">${thongTin.ten} · ${thongTin.moTa}</span>
        </span>
      </a>
      <nav class="nav" aria-label="Điều hướng vai trò">
        <p class="nav-label">Vai trò ${thongTin.ten}</p>
        ${thanhDieuHuong(vaiTro, active)}
      </nav>
      <div class="sidebar-foot">
        <a class="role-back" href="../../Trang_Chinh.html">${bieuTuong('lien_ket', 12)} Ứng dụng chính</a>
        <p>Dữ liệu: DuLieuDemo · mô hình thật</p>
      </div>
    </aside>

    <div class="main">
      <header class="topbar">
        <div class="topbar-title">
          <h1>${tieuDe}</h1>
          <p class="topbar-sub">${moTa}</p>
        </div>
        <div class="topbar-actions role-switch" aria-label="Chuyển vai trò">
          ${boChuyenVaiTro(vaiTro)}
        </div>
      </header>
      <main class="page" id="app"><div class="stack">${khungCho()}</div></main>
    </div>
  `;

  document.title = `${tieuDe} · ${thongTin.ten} · TrustReview`;
}

function khungCho() {
  return `
    <div class="stat-grid cols-3">
      ${Array.from({ length: 3 }).map(() => `
        <div class="stat">
          <div class="skeleton skeleton-line w-40"></div>
          <div class="skeleton skeleton-line w-70" style="height:26px"></div>
        </div>`).join('')}
    </div>`;
}
