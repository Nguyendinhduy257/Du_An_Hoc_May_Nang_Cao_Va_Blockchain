// Khung giao diện dùng chung: dựng sidebar + topbar + vùng #app cho mọi trang.
// Sidebar hỗ trợ thu gọn, droplist vai trò, và flyout khi thu gọn.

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

const VAI_TRO_NHOM = [
  {
    khoa: 'owner', nhan: 'Owner', icon: 'chu_so_huu',
    muc: [
      { nhan: 'Tổng quan', href: 'roles/owner/index.html' },
      { nhan: 'Cấu hình hệ thống', href: 'roles/owner/config.html' },
      { nhan: 'Triển khai contract', href: 'roles/owner/deploy.html' },
    ],
  },
  {
    khoa: 'auditor', nhan: 'Auditor', icon: 'kiem_toan',
    muc: [
      { nhan: 'Tổng quan kiểm toán', href: 'roles/auditor/index.html' },
      { nhan: 'Kiểm toán chuỗi dữ liệu', href: 'roles/auditor/audit-chain.html' },
      { nhan: 'Đối chiếu proof', href: 'roles/auditor/verify-proof.html' },
    ],
  },
  {
    khoa: 'verifier', nhan: 'Verifier', icon: 'xac_minh',
    muc: [
      { nhan: 'Tổng quan', href: 'roles/verifier/index.html' },
      { nhan: 'Xác minh kết quả ML', href: 'roles/verifier/verify-result.html' },
      { nhan: 'Chi tiết entry', href: 'roles/verifier/prove-entry.html' },
    ],
  },
];

const VAI_TRO_LINK = [
  { nhan: 'Quản trị sàn', href: 'roles/admin/index.html', icon: 'cau_hinh' },
  { nhan: 'Sàn mua hàng', href: 'roles/shopper/index.html', icon: 'nguon_goc' },
];

function damBaoFlaticon() {
  if (document.querySelector('link[data-uicons-br]')) return;
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://cdn-uicons.flaticon.com/2.6.0/uicons-bold-rounded/css/uicons-bold-rounded.css';
  l.dataset.uiconsBr = '1';
  document.head.appendChild(l);
}

function navChinh(active) {
  return DIEU_HUONG.map((muc) => {
    const dangMo = muc.khoa === active;
    return `
      <a class="nav-link${dangMo ? ' is-active' : ''}" href="${muc.href}"${dangMo ? ' aria-current="page"' : ''} data-tip="${muc.nhan}">
        ${bieuTuong(muc.icon, 18, 'nav-icon')}
        <span class="nav-text">${muc.nhan}</span>
      </a>`;
  }).join('');
}

function navVaiTro() {
  const nhom = VAI_TRO_NHOM.map((g) => `
    <div class="nav-group" data-group="${g.khoa}">
      <button type="button" class="nav-link nav-group-toggle" data-toggle-group="${g.khoa}" data-tip="${g.nhan}" aria-expanded="false">
        ${bieuTuong(g.icon, 18, 'nav-icon')}
        <span class="nav-text">${g.nhan}</span>
        <span class="nav-caret">${bieuTuong('chevron_phai', 14)}</span>
      </button>
      <div class="nav-sub" data-sub="${g.khoa}">
        ${g.muc.map((m) => `<a class="nav-sub-link" href="${m.href}"><span>${m.nhan}</span></a>`).join('')}
      </div>
      <div class="nav-flyout" data-flyout="${g.khoa}">
        <div class="nav-flyout-head">
          <span class="nav-flyout-title">${g.nhan}</span>
        </div>
        <div class="nav-flyout-body">
          ${g.muc.map((m) => `<a class="nav-flyout-link" href="${m.href}" data-tip="${m.nhan}"><span class="nav-flyout-link-text">${m.nhan}</span></a>`).join('')}
        </div>
      </div>
    </div>`).join('');

  const sau = VAI_TRO_LINK.map((muc) => `
    <a class="nav-link" href="${muc.href}" data-tip="${muc.nhan}">
      ${bieuTuong(muc.icon, 18, 'nav-icon')}
      <span class="nav-text">${muc.nhan}</span>
    </a>`).join('');

  return nhom + sau;
}

function capNhatNutThuGon(body) {
  const nut = body.querySelector('[data-thu-gon-sidebar]');
  const icon = nut?.querySelector('.sidebar-toggle-icon');
  if (!icon) return;
  const collapsed = body.classList.contains('sidebar-collapsed');
  icon.className = 'fi fi-br-angle-left sidebar-toggle-icon' + (collapsed ? ' is-rotated' : '');
  nut.setAttribute('aria-label', collapsed ? 'Mở rộng menu' : 'Thu gọn menu');
  nut.setAttribute('title', collapsed ? 'Mở rộng menu' : 'Thu gọn menu');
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
    body.querySelectorAll('.nav-group.is-open').forEach((g) => {
      g.classList.remove('is-open');
      g.querySelector('.nav-group-toggle')?.setAttribute('aria-expanded', 'false');
    });
    body.querySelectorAll('.nav-group.flyout-open').forEach((g) => g.classList.remove('flyout-open'));
  });

  body.querySelectorAll('[data-toggle-group]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const group = btn.closest('.nav-group');
      if (!group) return;
      if (body.classList.contains('sidebar-collapsed')) {
        e.preventDefault();
        body.querySelectorAll('.nav-group.flyout-open').forEach((g) => { if (g !== group) g.classList.remove('flyout-open'); });
        group.classList.toggle('flyout-open');
        return;
      }
      const open = group.classList.toggle('is-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.nav-group')) {
      body.querySelectorAll('.nav-group.flyout-open').forEach((g) => g.classList.remove('flyout-open'));
    }
  });
}

export function dungKhung({ active, tieuDe, moTa }) {
  damBaoFlaticon();
  const mayChuApi = API_BASE.replace(/^https?:\/\//, '');

  document.body.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <div class="brand-row">
        <a class="brand" href="Trang_Chinh.html">
          <span class="brand-mark">TR</span>
          <span class="brand-text">
            <span class="brand-name">TrustReview</span>
            <span class="brand-sub">Integrity console</span>
          </span>
        </a>
      </div>
      <button type="button" class="sidebar-edge-toggle" data-thu-gon-sidebar aria-label="Thu gọn menu" title="Thu gọn menu">
        <i class="fi fi-br-angle-left sidebar-toggle-icon"></i>
      </button>
      <nav class="nav" aria-label="Điều hướng chính">
        <p class="nav-label">Không gian làm việc</p>
        ${navChinh(active)}
        <p class="nav-label nav-label-divider">Theo vai trò</p>
        ${navVaiTro()}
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
          <div class="conn-status-wrap" data-conn-wrap>
            <button type="button" class="btn btn-sm conn-status-btn" data-conn-toggle aria-expanded="false" title="Trạng thái kết nối">
              <span class="conn-status-icon" data-conn-icon>
                <i class="fi fi-br-wifi"></i>
                <span class="conn-status-pulse"></span>
              </span>
              <span class="conn-status-label" data-conn-label>Kết nối</span>
              <span class="nav-caret conn-caret">${bieuTuong('chevron_phai', 12)}</span>
            </button>
            <div class="conn-dropdown" data-conn-dropdown>
              <div class="conn-dropdown-head">Trạng thái hệ thống</div>
              <div class="conn-row">
                <span class="conn-row-name">CSDL</span>
                <span class="conn-row-state" data-conn-db><span class="conn-dot is-checking"></span><span>Đang kiểm tra</span></span>
              </div>
              <div class="conn-row">
                <span class="conn-row-name">Sàn Blockchain</span>
                <span class="conn-row-state" data-conn-bc><span class="conn-dot is-checking"></span><span>Đang kiểm tra</span></span>
              </div>
            </div>
          </div>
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
  ganSidebar();
  khoiTaoTrangThaiKetNoi();
}

function khoiTaoTrangThaiKetNoi() {
  const wrap = document.querySelector('[data-conn-wrap]');
  const btn = document.querySelector('[data-conn-toggle]');
  const dropdown = document.querySelector('[data-conn-dropdown]');
  if (!wrap || !btn || !dropdown) return;

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const open = wrap.classList.toggle('is-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-conn-wrap]')) {
      wrap.classList.remove('is-open');
      btn.setAttribute('aria-expanded', 'false');
    }
  });

  const renderState = (el, ok, text) => {
    if (!el) return;
    el.innerHTML = `<span class="conn-dot ${ok ? 'is-ok' : 'is-down'}"></span><span>${text}</span>`;
  };

  const capNhat = async () => {
    const icon = document.querySelector('[data-conn-icon]');
    const label = document.querySelector('[data-conn-label]');
    const dbEl = document.querySelector('[data-conn-db]');
    const bcEl = document.querySelector('[data-conn-bc]');

    let dbOk = false;
    let bcOk = false;

    try {
      const r = await fetch('/api/health', { cache: 'no-store' });
      const d = await r.json();
      dbOk = !!d.database;
      renderState(dbEl, dbOk, dbOk ? `Hoạt động${d.latency_ms != null ? ` · ${d.latency_ms}ms` : ''}` : 'Mất kết nối');
    } catch {
      renderState(dbEl, false, 'Mất kết nối');
    }

    try {
      const r = await fetch('/api/blockchain/overview', { cache: 'no-store' });
      bcOk = r.ok;
      renderState(bcEl, bcOk, bcOk ? 'Hoạt động' : `Lỗi ${r.status}`);
    } catch {
      renderState(bcEl, false, 'Mất kết nối');
    }

    const allOk = dbOk && bcOk;
    const someOk = dbOk || bcOk;
    icon?.classList.toggle('is-ok', allOk);
    icon?.classList.toggle('is-warn', someOk && !allOk);
    icon?.classList.toggle('is-down', !someOk);
    if (label) label.textContent = allOk ? 'Đã kết nối' : (someOk ? 'Chập chờn' : 'Mất kết nối');
  };

  capNhat();
  if (window.__connStatusTimer) clearInterval(window.__connStatusTimer);
  window.__connStatusTimer = setInterval(capNhat, 10000);
}
