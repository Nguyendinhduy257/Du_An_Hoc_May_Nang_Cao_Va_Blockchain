// Khung giao diện dùng chung cho trang theo vai trò.
// Hỗ trợ sidebar thu gọn giống Khung_Giao_Dien.

import { bieuTuong } from './Bieu_Tuong.js';
import { taoNutQuayLaiSidebar, ganDieuHuongQuayLaiVaCanNutMoRong, khoiTaoCanhBaoTamper } from './Hieu_Ung.js';

export const VAI_TRO = {
  owner: { ten: 'Owner', moTa: 'Chủ sở hữu hệ thống', icon: 'chu_so_huu' },
  auditor: { ten: 'Auditor', moTa: 'Kiểm toán dữ liệu', icon: 'kiem_toan' },
  verifier: { ten: 'Verifier', moTa: 'Xác thực kết quả', icon: 'xac_minh' },
  admin: { ten: 'Quản trị sàn', moTa: 'Quét ML, duyệt tag & truy vấn nguồn gốc', icon: 'cau_hinh' },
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
    { khoa: 'admin-dashboard', nhan: 'Tổng quan & Thông báo', href: '#overview', icon: 'tong_quan' },
    { khoa: 'admin-reviews', nhan: 'Quét sàn & Duyệt ML', href: '#reviews', icon: 'ket_qua' },
    { khoa: 'admin-complaints', nhan: 'Phê duyệt Report KH', href: '#complaints', icon: 'canh_bao' },
    { khoa: 'admin-provenance', nhan: 'Truy vấn Nguồn gốc & KH', href: '#provenance', icon: 'nguon_goc' },
  ],
  shopper: [
    { khoa: 'shopper-store', nhan: 'Cửa hàng', href: '#store-view', icon: 'tong_quan' },
    { khoa: 'shopper-orders', nhan: 'Đơn hàng & review', href: '#orders-view', icon: 'bo_suu_tap' },
  ],
};

function damBaoFlaticon() {
  if (document.querySelector('link[data-uicons-br]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://cdn-uicons.flaticon.com/2.6.0/uicons-bold-rounded/css/uicons-bold-rounded.css';
  l.dataset.uiconsBr = '1';
  document.head.appendChild(l);
}

function thanhDieuHuong(vaiTro, active) {
  return MUC[vaiTro].map((muc) => {
    const dangMo = muc.khoa === active;
    return `
      <a class="nav-link${dangMo ? ' is-active' : ''}" href="${muc.href}"${dangMo ? ' aria-current="page"' : ''} data-tip="${muc.nhan}">
        ${bieuTuong(muc.icon, 18, 'nav-icon')}
        <span class="nav-text">${muc.nhan}</span>
      </a>`;
  }).join('');
}

function boChuyenVaiTro(vaiTroHienTai) {
  return Object.entries(VAI_TRO).map(([khoa, thongTin]) => `
    <a class="chip${khoa === vaiTroHienTai ? ' chip-accent' : ''}" href="../${khoa}/index.html"
       title="${thongTin.moTa}">${thongTin.ten}</a>`).join('');
}

function capNhatNutThuGon(body) {
  const nut = body.querySelector('[data-thu-gon-sidebar]');
  const icon = nut?.querySelector('.sidebar-toggle-icon');
  if (!icon) return;
  const collapsed = body.classList.contains('sidebar-collapsed');
  const label = collapsed ? 'Mở rộng menu' : 'Thu gọn menu';
  icon.className = 'fi fi-br-angle-left sidebar-toggle-icon' + (collapsed ? ' is-rotated' : '');
  nut.setAttribute('aria-label', label);
  nut.setAttribute('data-toggle-tip', label);
  nut.removeAttribute('title');
}

function ganSidebar() {
  const body = document.body;
  const nut = body.querySelector('[data-thu-gon-sidebar]');
  const key = 'trustreview_sidebar_collapsed';
  if (localStorage.getItem(key) === '1') body.classList.add('sidebar-collapsed');
  capNhatNutThuGon(body);
  nut?.addEventListener('click', () => {
    body.classList.toggle('sidebar-collapsed');
    localStorage.setItem(key, body.classList.contains('sidebar-collapsed') ? '1' : '0');
    capNhatNutThuGon(body);
  });
}

export function dungKhungVaiTro({ vaiTro, active, tieuDe, moTa }) {
  damBaoFlaticon();
  const thongTin = VAI_TRO[vaiTro];

  document.body.innerHTML = `
    <aside class="sidebar">
      <div class="brand-row">
        <a class="brand" href="../../Trang_Chinh.html">
          <span class="brand-mark">TR</span>
          <span class="brand-text">
            <span class="brand-name">TrustReview</span>
            <span class="brand-sub">Integrity console</span>
          </span>
        </a>
      </div>
      ${taoNutQuayLaiSidebar({
        isRoot: false,
        backHref: '../../Trang_Chinh.html',
        backLabel: 'Quay lại bước trước (về tới Tổng quan)',
      })}
      <button type="button" class="sidebar-edge-toggle" data-thu-gon-sidebar aria-label="Thu gọn menu" title="Thu gọn menu">
        <i class="fi fi-br-angle-left sidebar-toggle-icon"></i>
      </button>
      <nav class="nav" aria-label="Điều hướng vai trò">
        <p class="nav-label">Khu vực ${thongTin.ten}</p>
        ${thanhDieuHuong(vaiTro, active)}
      </nav>
      <div class="sidebar-foot">
        <a class="role-back" href="../../Trang_Chinh.html" data-tip="Ứng dụng chính">${bieuTuong('lien_ket', 12)} <span class="nav-text">Ứng dụng chính</span></a>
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
      <div class="tamper-alert-banner" data-tamper-banner hidden role="alert" aria-live="assertive">
        <div class="tamper-alert-banner__main">
          <span class="tamper-alert-banner__dot" aria-hidden="true"></span>
          <span class="tamper-alert-banner__text" data-tamper-banner-text></span>
        </div>
        <a class="btn btn-sm tamper-alert-banner__link" data-tamper-banner-link href="../../Xac_Minh.html?tamper=1">Đi tới điểm đứt gãy →</a>
      </div>
      <main class="page" id="app"><div class="stack">${khungCho()}</div></main>
    </div>
  `;

  document.title = `${tieuDe} · ${thongTin.ten} · TrustReview`;
  ganSidebar();
  ganDieuHuongQuayLaiVaCanNutMoRong('.nav > .nav-link:last-of-type', '../../Trang_Chinh.html');
  khoiTaoCanhBaoTamper('../../Xac_Minh.html');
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
