// Khung giao diện dùng chung cho 9 trang theo vai trò.
// Cấu trúc giống hệt Khung_Giao_Dien.js (sidebar + topbar + main),
// chỉ khác nội dung điều hướng theo vai trò và nút quay lại ứng dụng chính.

import { bieuTuong } from './Bieu_Tuong.js';

export const VAI_TRO = {
  owner: { ten: 'Owner', moTa: 'Chủ sở hữu hệ thống', icon: 'chu_so_huu' },
  auditor: { ten: 'Auditor', moTa: 'Kiểm toán dữ liệu', icon: 'kiem_toan' },
  verifier: { ten: 'Verifier', moTa: 'Xác thực kết quả', icon: 'xac_minh' },
  admin: { ten: 'Quản trị sàn', moTa: 'Điều hành sàn thương mại', icon: 'cau_hinh' },
  shopper: { ten: 'Sàn mua hàng', moTa: 'Khách mua và gửi review', icon: 'nguon_goc' },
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
    { khoa: 'admin-dashboard', nhan: 'Bảng điều hành', href: '#overview', icon: 'tong_quan' },
    { khoa: 'admin-reviews', nhan: 'Kiểm duyệt review', href: '#reviews', icon: 'kiem_toan' },
    { khoa: 'admin-catalog', nhan: 'Sản phẩm', href: '#catalog', icon: 'tap_du_lieu' },
    { khoa: 'admin-orders', nhan: 'Đơn hàng', href: '#orders', icon: 'bo_suu_tap' },
    { khoa: 'admin-provenance', nhan: 'Nguồn gốc & kiểm toán', href: '#provenance', icon: 'nguon_goc' },
  ],
  shopper: [
    { khoa: 'shopper-store', nhan: 'Cửa hàng', href: '#store-view', icon: 'tong_quan' },
    { khoa: 'shopper-orders', nhan: 'Đơn hàng & review', href: '#orders-view', icon: 'bo_suu_tap' },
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

function boChuyenVaiTro(vaiTroHienTai) {
  return Object.entries(VAI_TRO).map(([khoa, thongTin]) => `
    <a class="chip${khoa === vaiTroHienTai ? ' chip-accent' : ''}" href="../${khoa}/index.html"
       title="${thongTin.moTa}">${thongTin.ten}</a>`).join('');
}

export function dungKhungVaiTro({ vaiTro, active, tieuDe, moTa }) {
  const thongTin = VAI_TRO[vaiTro];

  document.body.innerHTML = `
    <aside class="sidebar">
      <a class="brand" href="../../Trang_Chinh.html">
        <span class="brand-mark">TR</span>
        <span>
          <span class="brand-name">TrustReview</span>
          <span class="brand-sub">Integrity console</span>
        </span>
      </a>
      <nav class="nav" aria-label="Điều hướng vai trò">
        <p class="nav-label">Khu vực ${thongTin.ten}</p>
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
