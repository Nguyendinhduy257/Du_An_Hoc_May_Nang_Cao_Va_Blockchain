// Khung giao diện dùng chung: dựng sidebar + topbar + vùng #app cho mọi trang.
// Sidebar hỗ trợ thu gọn, droplist vai trò, và flyout khi thu gọn.

import { bieuTuong } from './Bieu_Tuong.js';
import { API_BASE, api } from './Goi_API.js';

const DIEU_HUONG = [
  { khoa: 'trang-chinh', nhan: 'Tổng quan', href: 'Trang_Chinh.html', icon: 'tong_quan' },
  { khoa: 'bo-suu-tap', nhan: 'Hash Collections', href: 'Bo_Suu_Tap_Hash.html', icon: 'bo_suu_tap' },
  { khoa: 'tap-du-lieu', nhan: 'Dataset', href: 'Tap_Du_Lieu.html', icon: 'tap_du_lieu' },
  { khoa: 'ket-qua', nhan: 'ML Results', href: 'Ket_Qua_ML.html', icon: 'ket_qua' },
  { khoa: 'nguon-goc', nhan: 'Provenance', href: 'Nguon_Goc.html', icon: 'nguon_goc' },
  { khoa: 'xac-minh', nhan: 'Xác minh', href: 'Xac_Minh.html', icon: 'xac_minh' },
  { khoa: 'thong-bao', nhan: 'Thông báo', href: 'Thong_Bao.html', icon: 'chuong' },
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
          <div class="notification-center" data-notification-center>
            <button type="button" class="btn btn-sm notification-trigger" data-notification-toggle
                    aria-expanded="false" aria-controls="notification-preview" aria-label="Thông báo"
                    title="Mở bản xem trước thông báo">
              <span class="notification-bell" data-notification-bell aria-hidden="true">${bieuTuong('chuong', 14)}</span>
              <span>Thông báo</span>
              <span class="notification-count" data-thong-bao-badge hidden>0</span>
            </button>
            <section class="notification-preview" id="notification-preview" data-notification-preview
                     aria-label="Thông báo mới nhất" hidden>
              <div class="notification-preview__head">
                <div>
                  <h2>Thông báo mới</h2>
                  <p data-notification-preview-count>Chưa có thông báo chưa đọc</p>
                </div>
                <button type="button" class="notification-preview__close" data-notification-close
                        aria-label="Đóng bản xem trước">&times;</button>
              </div>
              <div class="notification-preview__list" data-notification-preview-list></div>
              <a class="notification-preview__all" href="Thong_Bao.html">Xem tất cả thông báo</a>
            </section>
          </div>
          <button class="btn btn-sm" data-tai-lai>
            ${bieuTuong('lam_moi', 14)}
            <span>Làm mới</span>
          </button>
        </div>
      </header>
      <div class="notification-toast-region" data-notification-toast-region></div>
      <div class="offline-banner" data-offline-banner hidden role="status" aria-live="polite">
        <span class="offline-banner__text" data-offline-banner-text></span>
        <button type="button" class="btn btn-sm" data-offline-retry>Thử kết nối lại</button>
      </div>
      <main class="page" id="app"></main>
    </div>
  `;

  document.title = `${tieuDe} · TrustReview`;
  document.body.querySelector('[data-tai-lai]').addEventListener('click', () => location.reload());
  dangKyServiceWorker();
  ganSidebar();
  khoiTaoBannerNgoaiTuyen();
  khoiTaoTrangThaiKetNoi();
  khoiTaoThongBao();
}

function dangKyServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (!window.location.protocol.startsWith('http')) return;
  navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {});
}

function khoiTaoBannerNgoaiTuyen() {
  const banner = document.querySelector('[data-offline-banner]');
  const textEl = document.querySelector('[data-offline-banner-text]');
  const retryBtn = document.querySelector('[data-offline-retry]');
  if (!banner || !textEl) return;

  const capNhatBanner = (offline, savedAt) => {
    if (!offline) {
      banner.hidden = true;
      return;
    }
    const luc = savedAt ? dinhDangLucThongBao(savedAt) : '';
    textEl.textContent = luc
      ? `Chế độ ngoại tuyến · Mất kết nối máy chủ, đang hiển thị bản lưu trên máy (lưu lúc ${luc}). Chỉ xem, chưa thể cập nhật lên server.`
      : 'Chế độ ngoại tuyến · Mất kết nối máy chủ. Chỉ xem được dữ liệu đã lưu trên máy, chưa thể cập nhật lên server.';
    banner.hidden = false;
  };

  window.addEventListener('ket-noi-trang-thai', (event) => {
    capNhatBanner(Boolean(event.detail?.offline), event.detail?.savedAt || null);
  });

  retryBtn?.addEventListener('click', async () => {
    retryBtn.disabled = true;
    try {
      const r = await fetch('/api/blockchain/overview', { cache: 'no-store' });
      if (r.ok) {
        location.reload();
        return;
      }
    } catch (_e) {}
    retryBtn.disabled = false;
    capNhatBanner(true, null);
  });
}

function dinhDangLucThongBao(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function taoMucXemTruoc(thongBao) {
  const item = document.createElement('a');
  const level = String(thongBao.level || 'info').toLowerCase();
  const urgent = ['urgent', 'critical', 'error'].includes(level);
  item.className = `notification-preview__item${thongBao.is_read ? '' : ' is-unread'}${urgent ? ' is-urgent' : ''}`;
  item.href = 'Thong_Bao.html';

  const meta = document.createElement('span');
  meta.className = 'notification-preview__meta';
  meta.textContent = urgent ? 'Khẩn cấp' : level === 'warning' ? 'Cảnh báo' : 'Thông tin';
  const time = document.createElement('time');
  time.className = 'notification-preview__time';
  time.textContent = dinhDangLucThongBao(thongBao.created_at);

  const title = document.createElement('strong');
  title.className = 'notification-preview__title';
  title.textContent = thongBao.title || 'Thông báo';
  const message = document.createElement('span');
  message.className = 'notification-preview__message';
  message.textContent = thongBao.message || '';

  const heading = document.createElement('span');
  heading.className = 'notification-preview__item-head';
  heading.append(meta, time);
  item.append(heading, title, message);
  return item;
}

function khoiTaoThongBao() {
  const center = document.querySelector('[data-notification-center]');
  const trigger = center?.querySelector('[data-notification-toggle]');
  const badge = center?.querySelector('[data-thong-bao-badge]');
  const bell = center?.querySelector('[data-notification-bell]');
  const preview = center?.querySelector('[data-notification-preview]');
  const previewCount = center?.querySelector('[data-notification-preview-count]');
  const previewList = center?.querySelector('[data-notification-preview-list]');
  const toastRegion = document.querySelector('[data-notification-toast-region]');
  if (!center || !trigger || !badge || !bell || !preview || !previewList || !toastRegion) return;

  let hasSnapshot = false;
  let isLoading = false;
  let pendingRefresh = false;
  let prevUnread = null;
  let knownIds = new Set();
  let toastTimer = null;

  const setPreviewOpen = (open) => {
    preview.hidden = !open;
    trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  const pulseBell = () => {
    bell.classList.remove('is-pulsing');
    requestAnimationFrame(() => bell.classList.add('is-pulsing'));
    bell.addEventListener('animationend', () => bell.classList.remove('is-pulsing'), { once: true });
  };
  const bumpBadge = () => {
    badge.classList.remove('is-bumping');
    void badge.offsetWidth;
    badge.classList.add('is-bumping');
    badge.addEventListener('animationend', () => badge.classList.remove('is-bumping'), { once: true });
  };
  const showToast = (thongBao, total) => {
    if (toastTimer) clearTimeout(toastTimer);
    toastRegion.replaceChildren();

    const toast = document.createElement('section');
    toast.className = 'notification-toast';
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-atomic', 'true');

    const header = document.createElement('div');
    header.className = 'notification-toast__head';
    const title = document.createElement('strong');
    title.textContent = total > 1 ? `${total} cảnh báo quan trọng mới` : (thongBao.title || 'Cảnh báo hệ thống');
    const time = document.createElement('time');
    time.textContent = dinhDangLucThongBao(thongBao.created_at);
    header.append(title, time);

    const message = document.createElement('p');
    message.textContent = thongBao.message || 'Có sự kiện quan trọng cần kiểm tra.';
    const actions = document.createElement('div');
    actions.className = 'notification-toast__actions';
    const link = document.createElement('a');
    link.href = 'Thong_Bao.html';
    link.textContent = 'Xem thông báo';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'notification-toast__close';
    close.setAttribute('aria-label', 'Đóng thông báo nổi');
    close.textContent = 'Đóng';
    actions.append(link, close);
    toast.append(header, message, actions);
    toastRegion.append(toast);

    const dismiss = () => {
      toast.classList.add('is-leaving');
      window.setTimeout(() => toast.remove(), 180);
    };
    const startTimer = () => {
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = window.setTimeout(dismiss, 8000);
    };
    close.addEventListener('click', () => {
      if (toastTimer) clearTimeout(toastTimer);
      toast.remove();
    });
    toast.addEventListener('pointerenter', () => {
      if (toastTimer) clearTimeout(toastTimer);
    });
    toast.addEventListener('pointerleave', startTimer);
    toast.addEventListener('focusin', () => {
      if (toastTimer) clearTimeout(toastTimer);
    });
    toast.addEventListener('focusout', (event) => {
      if (!toast.contains(event.relatedTarget)) startTimer();
    });
    startTimer();
  };
  const renderPreview = (items, unread) => {
    previewCount.textContent = unread
      ? `${new Intl.NumberFormat('vi-VN').format(unread)} chưa đọc`
      : 'Tất cả đã đọc';
    previewList.replaceChildren();
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'notification-preview__empty';
      empty.textContent = 'Chưa có thông báo.';
      previewList.append(empty);
      return;
    }
    items.slice(0, 3).forEach((item) => previewList.append(taoMucXemTruoc(item)));
  };
  const capNhat = async () => {
    if (isLoading) {
      pendingRefresh = true;
      return;
    }
    isLoading = true;
    try {
      const data = await api.thongBao();
      const items = Array.isArray(data?.items) ? data.items : [];
      const unread = Math.max(0, Number(data?.unread) || 0);
      const formattedCount = new Intl.NumberFormat('vi-VN').format(unread);
      badge.hidden = unread === 0;
      badge.textContent = formattedCount;
      badge.setAttribute('aria-label', `${formattedCount} thông báo chưa đọc`);
      trigger.setAttribute('aria-label', unread
        ? `Thông báo, ${formattedCount} chưa đọc`
        : 'Thông báo');
      renderPreview(items, unread);

      const newItems = hasSnapshot
        ? items.filter((item) => !item.is_read && !knownIds.has(String(item.id)))
        : [];
      const countIncreased = prevUnread !== null && unread > prevUnread;
      if (newItems.length || countIncreased) {
        pulseBell();
        if (unread > 0) bumpBadge();
        const important = newItems.filter((item) =>
          ['urgent', 'critical', 'error'].includes(String(item.level || '').toLowerCase()));
        if (important.length) showToast(important[0], important.length);
      }

      prevUnread = unread;
      knownIds = new Set(items.map((item) => String(item.id)));
      hasSnapshot = true;
    } catch (error) {
      console.error('Không thể cập nhật thông báo:', error);
      if (!preview.hidden) {
        previewList.replaceChildren();
        const message = document.createElement('p');
        message.className = 'notification-preview__empty is-error';
        message.textContent = 'Không tải được thông báo. Hãy thử lại sau.';
        previewList.append(message);
      }
    } finally {
      isLoading = false;
      if (pendingRefresh) {
        pendingRefresh = false;
        capNhat();
      }
    }
  };

  trigger.addEventListener('click', () => setPreviewOpen(preview.hidden));
  center.querySelector('[data-notification-close]')?.addEventListener('click', () => {
    setPreviewOpen(false);
    trigger.focus();
  });
  document.addEventListener('click', (event) => {
    if (!center.contains(event.target)) setPreviewOpen(false);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !preview.hidden) {
      setPreviewOpen(false);
      trigger.focus();
    }
  });

  capNhat();
  window.addEventListener('thong-bao-cap-nhat', capNhat);
  window.addEventListener('focus', capNhat);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) capNhat();
  });
  window.setInterval(capNhat, 5000);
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
    if (allOk) {
      window.dispatchEvent(new CustomEvent('ket-noi-trang-thai', { detail: { offline: false } }));
    }
  };

  capNhat();
  if (window.__connStatusTimer) clearInterval(window.__connStatusTimer);
  window.__connStatusTimer = setInterval(capNhat, 10000);
}
