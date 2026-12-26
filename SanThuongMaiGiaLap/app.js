(() => {
  'use strict';

  const TOKEN_KEY = 'marketplace_token';
  const FALLBACK_IMG = '/marketplace/assets/no-image.png';

  const TAG_INFO = {
    genuine: { label: 'Review thật · Hữu ích', cls: 'tag-genuine' },
    suspected_fake: { label: 'Nghi review giả', cls: 'tag-fake' },
    suspected_bot_boost: { label: 'Nghi bot · Nâng sao', cls: 'tag-bot' },
    spam_duplicate: { label: 'Spam · Trùng lặp', cls: 'tag-spam' },
    low_content: { label: 'Ít nội dung', cls: 'tag-low' },
  };

  const pillMemory = new Map();

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || '',
    user: null,
    authMode: 'login',
    activeView: 'store',
    orderTab: 'orders',
    products: [],
    categories: [],
    shops: [],
    ratingBasis: 'useful',

    // Phân trang Lưới sản phẩm (MVC style)
    productPager: { page: 1, size: 12, direction: 'next' },

    // Phân trang Đơn hàng / Yêu thích (MVC style)
    ordersRaw: [],
    favoritesRaw: [],
    orderPager: { page: 1, size: 6, direction: 'next' },

    // Trạng thái xem chi tiết sản phẩm (Mặc định: Review hữu ích đã được Admin duyệt, thu gọn 10 bài)
    currentProductId: null,
    detailFilterMode: 'useful',
    detailStar: 'all',
    currentDetail: null,

    // Phân trang server cho hộp thoại Xem toàn bộ review gắn cho sản phẩm
    allReviewsPager: { page: 1, size: 10, direction: 'next' },
    allReviewsMeta: null,

    // Phân trang server cho hộp thoại Hồ sơ Blockchain & Lịch sử review khách hàng
    currentCustomerId: null,
    customerPager: { page: 1, size: 10, direction: 'next' },
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function esc(val) {
    return String(val ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[ch]));
  }

  function shortHex(val, head = 8, tail = 6) {
    const s = String(val || '').trim();
    if (!s) return '—';
    if (s.length <= head + tail + 3) return s;
    return `${s.slice(0, head)}…${s.slice(-tail)}`;
  }

  function money(v) {
    return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(v || 0)))} ₫`;
  }

  function stars(n) {
    const r = Math.max(0, Math.min(5, Math.round(Number(n || 0))));
    return '★'.repeat(r) + '☆'.repeat(5 - r);
  }

  function fmtDate(v) {
    if (!v) return '';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
  }

  /* ---------- Bộ phân trang MVC thống nhất (đồng bộ với Phan_Trang.js) ---------- */
  function taoThanhPhanTrang({
    trang = 1,
    tongTrang = 1,
    batDau = 0,
    tongKetQua = 0,
    kichThuoc = 10,
    nhan = 'kết quả',
    khoa = 'default',
    chonKichThuoc = true,
    cacKichThuoc = [10, 20, 50],
  }) {
    const safeTotalPages = Math.max(1, Number(tongTrang) || 1);
    const safePage = Math.min(safeTotalPages, Math.max(1, Number(trang) || 1));
    const safeTotalItems = Math.max(0, Number(tongKetQua) || 0);
    const safeSize = Math.max(1, Number(kichThuoc) || 10);

    const hienThi = new Set(
      [1, safeTotalPages, safePage - 1, safePage, safePage + 1].filter((p) => p >= 1 && p <= safeTotalPages)
    );
    if (safePage <= 2 && safeTotalPages >= 4) hienThi.add(3);
    if (safePage >= safeTotalPages - 1 && safeTotalPages >= 4) hienThi.add(safeTotalPages - 2);

    const pages = [...hienThi].filter((p) => p >= 1 && p <= safeTotalPages).sort((a, b) => a - b);
    const buttons = [];
    let truoc = 0;
    for (const p of pages) {
      if (p - truoc > 1) {
        buttons.push('<span class="pg-ellipsis" aria-hidden="true">•••</span>');
      }
      const isAct = p === safePage;
      buttons.push(
        `<button type="button" class="pg-number${isAct ? ' is-active' : ''}" data-trang="${p}" data-pg-owner="${khoa}" aria-label="Trang ${p}" aria-current="${isAct ? 'page' : 'false'}">${p}</button>`
      );
      truoc = p;
    }

    const dau = safeTotalItems > 0 ? Math.min(batDau + 1, safeTotalItems) : 0;
    const cuoi = safeTotalItems > 0 ? Math.min(batDau + safeSize, safeTotalItems) : 0;
    const sizeOptions = [...new Set([...cacKichThuoc, safeSize])].sort((a, b) => a - b);

    const sizeSelectorHtml = chonKichThuoc
      ? `
        <label class="pg-size-box" title="Số mục hiển thị trên mỗi trang">
          <span>Hiển thị</span>
          <select class="pg-size-select" data-pg-size data-pg-owner="${khoa}" aria-label="Số ${esc(nhan)} mỗi trang">
            ${sizeOptions.map((sz) => `<option value="${sz}" ${sz === safeSize ? 'selected' : ''}>${sz} / trang</option>`).join('')}
          </select>
        </label>`
      : '';

    const showEdgeButtons = safeTotalPages > 3;
    const jumpFormHtml = safeTotalPages > 1
      ? `
        <form class="pg-jump-form" data-page-jump-form data-pg-owner="${khoa}">
          <label for="pg-jump-${khoa}">Đến trang</label>
          <input id="pg-jump-${khoa}" type="text" inputmode="numeric" pattern="[0-9]*"
                 data-max="${safeTotalPages}" value="${safePage}" data-page-jump aria-label="Nhập số trang">
          <span class="pg-jump-total">/ ${safeTotalPages}</span>
          <button class="pg-go" type="submit">Đi</button>
        </form>`
      : '<span class="pg-single-tag">Trang 1 / 1</span>';

    return `
      <nav class="pagination-unified" data-pg-key="${khoa}" data-pg-page="${safePage}" aria-label="Phân trang ${esc(nhan)}">
        <div class="pg-cluster pg-cluster--meta">
          <span class="pg-summary">
            Đang xem <b>${dau}–${cuoi}</b> trên <b>${new Intl.NumberFormat('vi-VN').format(safeTotalItems)}</b> ${esc(nhan)}
          </span>
          ${sizeSelectorHtml}
        </div>

        <div class="pg-cluster pg-cluster--nav">
          ${showEdgeButtons ? `
            <button class="pg-step pg-step--edge" type="button" data-trang="1" data-pg-owner="${khoa}" ${safePage <= 1 ? 'disabled' : ''} aria-label="Trang đầu">«</button>
          ` : ''}
          <button class="pg-step" type="button" data-trang="${safePage - 1}" data-pg-owner="${khoa}" ${safePage <= 1 ? 'disabled' : ''} aria-label="Trang trước">‹</button>
          <div class="pg-window">
            <span class="pg-active-pill" aria-hidden="true"></span>
            ${buttons.join('')}
          </div>
          <button class="pg-step" type="button" data-trang="${safePage + 1}" data-pg-owner="${khoa}" ${safePage >= safeTotalPages ? 'disabled' : ''} aria-label="Trang sau">›</button>
          ${showEdgeButtons ? `
            <button class="pg-step pg-step--edge" type="button" data-trang="${safeTotalPages}" data-pg-owner="${khoa}" ${safePage >= safeTotalPages ? 'disabled' : ''} aria-label="Trang cuối">»</button>
          ` : ''}
        </div>

        <div class="pg-cluster pg-cluster--jump">
          ${jumpFormHtml}
        </div>

        <span class="pg-processing" aria-hidden="true"></span>
      </nav>
    `;
  }

  function ganVienThuoc(goc = document) {
    if (!goc) return;
    goc.querySelectorAll('.pagination-unified').forEach((nav) => {
      const windowEl = nav.querySelector('.pg-window');
      const pill = nav.querySelector('.pg-active-pill');
      const active = nav.querySelector('.pg-number.is-active');
      if (!windowEl || !pill || !active) return;

      const key = nav.dataset.pgKey || 'default';
      const x = active.offsetLeft;
      const w = active.offsetWidth;
      const old = pillMemory.get(key);

      windowEl.style.position = 'relative';
      pill.classList.remove('is-glow');

      if (old && (old.x !== x || old.w !== w) && w > 0) {
        pill.classList.remove('is-ready');
        pill.style.width = `${old.w}px`;
        pill.style.transform = `translateX(${old.x}px)`;
        pill.getBoundingClientRect();
        requestAnimationFrame(() => {
          pill.classList.add('is-ready');
          pill.style.width = `${w}px`;
          pill.style.transform = `translateX(${x}px)`;
        });
        pill.addEventListener(
          'transitionend',
          (ev) => {
            if (ev.propertyName === 'transform') pill.classList.add('is-glow');
          },
          { once: true }
        );
      } else if (w > 0) {
        pill.style.width = `${w}px`;
        pill.style.transform = `translateX(${x}px)`;
        requestAnimationFrame(() => pill.classList.add('is-ready'));
      }

      if (w > 0) {
        pillMemory.set(key, { x, w });
      }
    });
  }

  function kichHoatChuyenTrang(vungChua, huong = 'next', scrollMode = 'none') {
    if (!vungChua) return;
    const dir = huong === 'prev' ? 'prev' : 'next';
    vungChua.removeAttribute('data-page-transition');
    void vungChua.offsetWidth;
    vungChua.dataset.direction = dir;
    vungChua.dataset.pageTransition = 'true';

    vungChua.querySelectorAll('.product-card, .review-card, .order-card').forEach((el, idx) => {
      el.style.setProperty('--row-delay', `${Math.min(idx, 11) * 24}ms`);
    });

    if (scrollMode === 'window') {
      const target = $('#catalog') || vungChua;
      const rect = target.getBoundingClientRect();
      if (rect.top < 0) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    } else if (scrollMode === 'container') {
      vungChua.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function setPagerLoading(key, loading) {
    $$(`.pagination-unified[data-pg-key="${key}"]`).forEach((nav) => {
      nav.classList.toggle('is-processing', Boolean(loading));
    });
  }

  /* ---------- Highlight & vạch trượt cho thanh menu cửa hàng ---------- */
  function syncTopNavIndicator() {
    const nav = $('.top-nav');
    if (!nav) return;
    const active = nav.querySelector('.store-nav-link.active');
    let bar = nav.querySelector('.top-nav-indicator');
    if (!active) {
      if (bar) bar.style.opacity = '0';
      return;
    }
    if (!bar) {
      bar = document.createElement('span');
      bar.className = 'top-nav-indicator';
      bar.setAttribute('aria-hidden', 'true');
      nav.appendChild(bar);
    }
    bar.style.opacity = '1';
    bar.style.width = `${active.offsetWidth}px`;
    bar.style.transform = `translateX(${active.offsetLeft}px)`;
  }

  function openModal(dlg) {
    if (!dlg) return;
    if (window.UiModal) {
      window.UiModal.show(dlg);
    } else if (!dlg.open) {
      dlg.showModal();
    }
  }

  function closeModal(dlg) {
    if (!dlg) return;
    if (window.UiModal) {
      window.UiModal.hide(dlg);
    } else if (dlg.open) {
      dlg.close();
    }
  }

  function toast(msg, opts = {}) {
    if (window.UiModal) {
      window.UiModal.toast(msg, { variant: opts.variant || 'success', ...opts });
      return;
    }
    console.info('[toast]', msg);
  }

  function alertError(err, title = 'Không thực hiện được thao tác') {
    const message = err?.message || String(err || 'Đã xảy ra lỗi không xác định.');
    if (window.UiModal) {
      window.UiModal.alert({ title, message, variant: 'danger' });
      return;
    }
    toast(message, { variant: 'danger' });
  }

  async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (state.token) headers.Authorization = `Bearer ${state.token}`;
    const res = await fetch(`/api/marketplace${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi kết nối (${res.status})`);
    }
    return data;
  }

  function renderMlBadge(review) {
    if (review.moderation_status === 'approved' && review.ml_category) {
      const info = TAG_INFO[review.ml_category] || { label: review.ml_category, cls: 'tag-low' };
      return `<span class="ml-tag ${info.cls}">✓ Tag ML: ${esc(info.label)}</span>`;
    }
    if (review.moderation_status === 'rejected') {
      return '<span class="ml-tag tag-rejected">Admin từ chối gắn tag ML</span>';
    }
    return '<span class="ml-tag tag-pending">Chưa gắn tag ML (Chờ Admin duyệt)</span>';
  }

  function renderBlockchainVerifyBadge(review) {
    const hash = String(review.normalized_hash || '').trim();
    const batchKey = String(review.batch_key || '').trim();
    const sealed = Boolean(review.merkle_sealed || (batchKey && review.merkle_root));
    const href = batchKey
      ? `/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Xac_Minh.html?lo=${encodeURIComponent(batchKey)}&review=${encodeURIComponent(review.id)}`
      : hash
        ? `/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Xac_Minh.html?hash=${encodeURIComponent(hash)}`
        : '/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Xac_Minh.html';
    const stateCls = sealed ? 'is-sealed' : (batchKey ? 'is-batched' : 'is-pending');
    const stateTitle = sealed
      ? 'Đã niêm phong Merkle Root'
      : batchKey
        ? 'Đã vào lô ML (chờ niêm phong Root)'
        : 'Đã ghi nhận Hash SHA-256';
    const batchLine = batchKey ? ` · Lô ${esc(batchKey)}` : ' · Chưa gộp lô Merkle';
    const shortHash = hash ? esc(shortHex(hash, 10, 6)) : '—';
    return `
      <span class="bc-verify-wrap">
        <a class="bc-verify-badge ${stateCls}" href="${href}" target="_blank" rel="noopener noreferrer">
          <span class="bc-verify-badge__dot" aria-hidden="true"></span>
          <span>Xác minh Blockchain ↗</span>
        </a>
        <span class="bc-verify-popover" role="tooltip">
          <span class="bc-verify-popover__icon" aria-hidden="true">i</span>
          <span class="bc-verify-popover__text">
            <strong>${stateTitle}</strong>
            <span>SHA-256: <code>${shortHash}</code>${batchLine}. Bấm để mở sơ đồ Merkle Proof &amp; kiểm tra tính toàn vẹn.</span>
          </span>
        </span>
      </span>
    `;
  }

  function updateAccountUi() {
    const btn = $('#account-button');
    const menu = $('#account-menu');
    const adminLink = $('#admin-console-link');
    if (!btn || !menu) return;

    if (state.user) {
      btn.textContent = state.user.display_name;
      if (adminLink) {
        adminLink.classList.toggle('hidden', state.user.role !== 'admin');
      }
      menu.innerHTML = `
        <strong>${esc(state.user.display_name)}</strong>
        <span>${esc(state.user.email)}</span>
        <div class="account-chain-box">
          <small>Ví Blockchain: <code>${esc(shortHex(state.user.wallet_address, 8, 6))}</code></small>
          <small>Identity Hash: <code>${esc(shortHex(state.user.identity_hash, 8, 6))}</code></small>
        </div>
        <button type="button" data-menu-action="my-profile">Hồ sơ &amp; lịch sử review của tôi</button>
        <button type="button" data-menu-action="my-orders">Đơn hàng &amp; viết review</button>
        ${state.user.role === 'admin'
          ? '<button type="button" data-menu-action="open-admin">Mở Bảng Quản trị ML &amp; Provenance ↗</button>'
          : ''}
        <button type="button" data-menu-action="logout">Đăng xuất</button>
      `;
    } else {
      btn.textContent = 'Đăng nhập';
      if (adminLink) adminLink.classList.add('hidden');
      menu.classList.add('hidden');
      menu.innerHTML = '';
    }
    requestAnimationFrame(syncTopNavIndicator);
  }

  function switchView(view) {
    state.activeView = view;
    $('#store-view')?.classList.toggle('hidden', view !== 'store');
    $('#orders-view')?.classList.toggle('hidden', view !== 'orders');
    $$('.store-nav-link[data-view]').forEach((b) => {
      const isAct = b.dataset.view === view;
      b.classList.toggle('active', isAct);
      if (isAct) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });

    // Đồng bộ luôn với Sidebar trái nếu đang nhúng trong trang vai trò Sàn mua hàng
    const targetHref = view === 'orders' ? '#orders-view' : '#store-view';
    $$('.sidebar .nav-link[href^="#"]').forEach((link) => {
      const isAct = link.getAttribute('href') === targetHref;
      link.classList.toggle('is-active', isAct);
      if (isAct) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });

    requestAnimationFrame(syncTopNavIndicator);
    if (view === 'orders') {
      state.orderPager.page = 1;
      loadOrdersOrFavorites();
    }
  }

  async function loadProducts() {
    const q = $('#q')?.value.trim() || '';
    const shopCode = $('#shop-filter')?.value || '';
    const category = $('#category')?.value || '';
    const ratingBasis = $('#rating-basis')?.value || 'useful';
    const sort = $('#sort')?.value || 'newest';
    const minPrice = $('#min-price')?.value || '';
    const maxPrice = $('#max-price')?.value || '';
    const minRating = $('#min-rating')?.value || '0';

    state.ratingBasis = ratingBasis;
    state.productPager.page = 1;
    state.productPager.direction = 'next';
    setPagerLoading('store-products', true);

    const qs = new URLSearchParams({ rating_basis: ratingBasis, sort });
    if (q) qs.set('q', q);
    if (shopCode) qs.set('shop_code', shopCode);
    if (category) qs.set('category', category);
    if (minPrice) qs.set('min_price', minPrice);
    if (maxPrice) qs.set('max_price', maxPrice);
    if (Number(minRating) > 0) qs.set('min_rating', minRating);

    const data = await api(`/products?${qs.toString()}`);
    state.products = data.products || [];
    state.categories = data.categories || [];
    state.shops = data.shops || [];

    const statusDot = $('#db-status');
    if (statusDot) statusDot.innerHTML = '<i></i> Đã kết nối ML &amp; Sổ Hash';

    const catSelect = $('#category');
    if (catSelect && catSelect.options.length <= 1) {
      state.categories.forEach((c) => {
        const opt = document.createElement('option');
        opt.value = c;
        opt.textContent = c;
        catSelect.append(opt);
      });
      catSelect.value = category;
    }

    const shopSelect = $('#shop-filter');
    if (shopSelect && shopSelect.options.length <= 1) {
      state.shops.forEach((s) => {
        const opt = document.createElement('option');
        opt.value = s.code;
        opt.textContent = s.name;
        shopSelect.append(opt);
      });
      shopSelect.value = shopCode;
    }

    const totalUseful = state.products.reduce((acc, p) => acc + (p.useful_review_count || 0), 0);
    const totalAll = state.products.reduce((acc, p) => acc + (p.all_review_count || 0), 0);
    const heroCount = $('#hero-count');
    if (heroCount) {
      heroCount.textContent = totalUseful > 0
        ? `${new Intl.NumberFormat('vi-VN').format(totalUseful)} bài hữu ích / ${new Intl.NumberFormat('vi-VN').format(totalAll)} tổng review`
        : `${new Intl.NumberFormat('vi-VN').format(totalAll)} bài review gốc (Đang chờ Admin quét & duyệt ML)`;
    }

    const label = $('#results-label');
    if (label) {
      const modeLabel = ratingBasis === 'all' ? 'Hiển thị tất cả review' : 'Chỉ tính Review hữu ích đã được Admin duyệt';
      label.textContent = `Tìm thấy ${state.products.length} sản phẩm · Chế độ sao: ${modeLabel}`;
    }

    renderProductGrid(false);
  }

  function renderProductGrid(animatePage = false) {
    const grid = $('#product-grid');
    const pagerSlot = $('#product-pagination');
    if (!grid) return;

    if (state.products.length === 0) {
      grid.innerHTML = '<div class="empty-state">Không tìm thấy sản phẩm nào khớp bộ lọc. Hãy bấm "Đặt lại bộ lọc".</div>';
      if (pagerSlot) pagerSlot.innerHTML = '';
      return;
    }

    const size = Math.max(1, Number(state.productPager.size) || 12);
    const totalPages = Math.max(1, Math.ceil(state.products.length / size));
    const page = Math.min(totalPages, Math.max(1, Number(state.productPager.page) || 1));
    state.productPager.page = page;
    const start = (page - 1) * size;
    const visibleProducts = state.products.slice(start, start + size);

    grid.innerHTML = visibleProducts.map((p) => {
      let ratingHtml = '';
      if (state.ratingBasis === 'all') {
        ratingHtml = `<span class="rating">★ ${p.all_rating.toFixed(1)}</span><span>Tất cả: ${p.all_review_count} review</span>`;
      } else if (p.useful_review_count > 0) {
        ratingHtml = `<span class="rating">★ ${p.useful_rating.toFixed(1)}</span><span>${p.useful_review_count} hữu ích (Tổng ${p.all_review_count})</span>`;
      } else {
        ratingHtml = `<span class="rating is-waiting">☆ Chờ duyệt ML</span><span>${p.all_review_count} review gốc</span>`;
      }

      return `
        <article class="product-card">
          <div class="product-image-wrap" data-open-product="${p.id}">
            <img src="${esc(p.image_url || FALLBACK_IMG)}" alt="${esc(p.name)}" loading="lazy"
                 onerror="this.onerror=null;this.src='${FALLBACK_IMG}'">
            <button class="favorite-button ${p.is_favorite ? 'saved' : ''}" type="button"
                    data-toggle-fav="${p.id}" aria-label="Lưu yêu thích">♥</button>
          </div>
          <div class="product-info">
            <div class="product-shop-badge" title="Gian hàng định danh Blockchain: ${esc(p.shop_wallet || '')}">
              🏪 ${esc(p.shop_name)}
            </div>
            <p class="product-category">${esc(p.category)}</p>
            <h3 class="product-title" data-open-product="${p.id}" data-full-title="${esc(p.name)}" aria-label="${esc(p.name)}" style="cursor:pointer">${esc(p.name)}</h3>
            <div class="product-meta">${ratingHtml}</div>
            <div class="product-price">${money(p.price)}</div>
            <div class="product-actions">
              <button class="button button-dark" type="button" data-buy-product="${p.id}">Mua ngay</button>
              <button class="outline-action" type="button" data-open-product="${p.id}">Xem Review ML</button>
            </div>
          </div>
        </article>
      `;
    }).join('');

    if (pagerSlot) {
      pagerSlot.innerHTML = taoThanhPhanTrang({
        trang: page,
        tongTrang: totalPages,
        batDau: start,
        tongKetQua: state.products.length,
        kichThuoc: size,
        nhan: 'sản phẩm',
        khoa: 'store-products',
        cacKichThuoc: [8, 12, 24, 50],
      });
      ganVienThuoc(pagerSlot);
    }

    if (animatePage) {
      kichHoatChuyenTrang(grid, state.productPager.direction, 'window');
    }
  }

  async function openProductModal(productId, filterMode = 'useful', star = 'all') {
    state.currentProductId = Number(productId);
    state.detailFilterMode = filterMode;
    state.detailStar = star;

    const dlg = $('#product-dialog');
    const box = $('#product-detail');
    if (!dlg || !box) return;
    openModal(dlg);
    box.innerHTML = '<div class="no-data" style="margin:24px">Đang tải thông tin Shop, sản phẩm và bộ lọc Học máy…</div>';

    const qs = new URLSearchParams({
      id: String(state.currentProductId),
      filter_mode: state.detailFilterMode,
      star: String(state.detailStar),
      review_limit: '10',
      review_offset: '0',
    });
    const d = await api(`/product?${qs.toString()}`);
    state.currentDetail = d;
    renderProductDetailDom(d);
  }

  function renderStarBars(stats, selectedStar, actionAttr) {
    const total = Math.max(1, stats.total || 0);
    return [5, 4, 3, 2, 1].map((s) => {
      const cnt = (stats.stars && stats.stars[String(s)]) || 0;
      const pct = stats.total > 0 ? Math.round((cnt / total) * 100) : 0;
      const isSelected = String(selectedStar) === String(s);
      return `
        <button type="button" class="star-bar-row ${isSelected ? 'is-selected' : ''}" ${actionAttr}="${s}">
          <span class="star-bar-label">${s} sao</span>
          <span class="star-bar-track"><i style="width:${pct}%"></i></span>
          <span class="star-bar-count">${cnt}</span>
        </button>
      `;
    }).join('');
  }

  function renderSingleReviewCard(r, shopName, productName) {
    return `
      <article class="review-card">
        <div class="review-card__top">
          <div class="reviewer-identity">
            <button type="button" class="reviewer-name-btn" data-open-customer="${r.user_id || ''}"
                    title="Bấm để xem định danh Blockchain & toàn bộ lịch sử review mang tên ${esc(r.author)}">
              👤 ${esc(r.author)}
            </button>
            <code class="wallet-chip" title="Địa chỉ ví Blockchain của người dùng">${esc(shortHex(r.author_wallet, 8, 5))}</code>
            ${r.verification_status === 'verified_purchase'
              ? '<span class="verified-buy-chip">✓ Đã mua từ Shop</span>'
              : '<span class="dataset-chip">Dữ liệu sàn</span>'}
          </div>
          <div class="review-card__badges">
            ${renderMlBadge(r)}
          </div>
        </div>

        <div class="review-card__rating-line">
          <span class="rating">${stars(r.rating)}</span>
          <b>${r.rating}/5 sao</b>
          <span class="review-shop-ref">tại <b>${esc(shopName)}</b> · ${esc(productName)}</span>
        </div>

        <p class="review-card__content${r.content && r.content.trim() ? '' : ' is-empty'}">${r.content && r.content.trim() ? esc(r.content) : 'Chỉ đánh giá số sao (không để lại nội dung).'}</p>

        ${(r.ml_reasons || []).length ? `
          <div class="review-ml-reasons">🤖 Phân tích ML: ${esc(r.ml_reasons.join(' · '))}</div>
        ` : ''}

        <div class="review-card__foot">
          <small class="review-card__meta-chain">
            <span>Review #${r.id} · ${esc(fmtDate(r.registered_at))}</span>
            ${renderBlockchainVerifyBadge(r)}
          </small>
          <div class="review-card__actions">
            ${r.user_id ? `
              <button type="button" class="text-button mini-link" data-open-customer="${r.user_id}">
                Lịch sử review của ${esc(r.author)}
              </button>
            ` : ''}
            <button type="button" class="text-button mini-link danger-link" data-report-review="${r.id}">
              Báo cáo review
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function renderProductDetailDom(d) {
    const box = $('#product-detail');
    if (!box) return;

    const isAllMode = d.filter_mode === 'all';
    const activeStats = d.active_stats || (isAllMode ? d.all_stats : d.useful_stats);
    const tc = d.tag_counts || {};
    const canReviewItem = (d.eligible_review_items || [])[0];

    box.innerHTML = `
      <div class="product-detail-layout">
        <div class="detail-photo">
          <img src="${esc(d.image_url || FALLBACK_IMG)}" alt="${esc(d.name)}"
               onerror="this.onerror=null;this.src='${FALLBACK_IMG}'">
        </div>
        <div class="detail-body">
          <div class="shop-identity-card">
            <div>
              <span class="shop-eyebrow">GIAN HÀNG ĐỊNH DANH BLOCKCHAIN</span>
              <strong>🏪 ${esc(d.shop_name)}</strong>
            </div>
            <div class="shop-chain-codes">
              <small>Ví Shop: <code>${esc(shortHex(d.shop_wallet, 10, 6))}</code></small>
              <small>Shop Hash: <code>${esc(shortHex(d.shop_hash, 10, 6))}</code></small>
            </div>
          </div>

          <p class="eyebrow" style="margin-top:14px">${esc(d.category)}</p>
          <h2>${esc(d.name)}</h2>
          <p class="muted" style="font-size:13px;line-height:1.6">${esc(d.description)}</p>

          <div class="ml-rating-compare">
            <div class="ml-score-card ${!isAllMode ? 'is-active' : ''}">
              <span>★ Rating Hữu ích (ML đã duyệt)</span>
              <strong>${d.useful_stats.total > 0 ? `${d.useful_stats.avg_rating.toFixed(2)} / 5` : 'Chưa duyệt'}</strong>
              <small>${d.useful_stats.total} review thật hữu ích</small>
            </div>
            <div class="ml-score-card ${isAllMode ? 'is-active' : ''}">
              <span>☆ Rating Hiển thị tất cả</span>
              <strong>${d.all_stats.total > 0 ? `${d.all_stats.avg_rating.toFixed(2)} / 5` : '0.0 / 5'}</strong>
              <small>Toàn bộ ${d.all_stats.total} review (gồm giả/bot/spam/chưa duyệt)</small>
            </div>
          </div>

          <div class="detail-price">${money(d.price)}</div>
          <div class="detail-actions">
            <button class="button button-dark" type="button" data-buy-product="${d.id}">Mua ngay sản phẩm</button>
            ${canReviewItem ? `
              <button class="button button-light" type="button" data-write-review="${canReviewItem.order_item_id}">
                Viết review đơn #${canReviewItem.order_id}
              </button>
            ` : ''}
          </div>
        </div>

        <div class="detail-reviews">
          <div class="detail-reviews__head">
            <div>
              <p class="eyebrow">HỖ TRỢ MUA SẮM BỞI MÔ HÌNH HỌC MÁY</p>
              <h3>Đánh giá sản phẩm &amp; Phân bổ 1–5 sao</h3>
            </div>
            <button type="button" class="view-all-reviews-link" data-open-all-reviews="${d.id}">
              Xem toàn bộ ${d.filtered_review_total} bài review theo bộ lọc (Tổng SP: ${d.all_stats.total}) →
            </button>
          </div>

          <div class="ml-filter-tabs" role="tablist" aria-label="Bộ lọc phân loại Học máy">
            <button type="button" class="ml-filter-pill ${d.filter_mode === 'useful' ? 'is-active' : ''}" data-detail-mode="useful">
              ✓ Mặc định: Review hữu ích (${tc.genuine || 0})
            </button>
            <button type="button" class="ml-filter-pill ${d.filter_mode === 'all' ? 'is-active' : ''}" data-detail-mode="all">
              Hiển thị tất cả (${d.all_stats.total || 0})
            </button>
            <button type="button" class="ml-filter-pill ${d.filter_mode === 'suspected_fake' ? 'is-active' : ''}" data-detail-mode="suspected_fake">
              Nghi giả (${tc.suspected_fake || 0})
            </button>
            <button type="button" class="ml-filter-pill ${d.filter_mode === 'suspected_bot_boost' ? 'is-active' : ''}" data-detail-mode="suspected_bot_boost">
              Nghi bot/boost (${tc.suspected_bot_boost || 0})
            </button>
            <button type="button" class="ml-filter-pill ${d.filter_mode === 'spam_duplicate' ? 'is-active' : ''}" data-detail-mode="spam_duplicate">
              Spam/Trùng lặp (${tc.spam_duplicate || 0})
            </button>
            <button type="button" class="ml-filter-pill ${d.filter_mode === 'low_content' ? 'is-active' : ''}" data-detail-mode="low_content">
              Ít nội dung (${tc.low_content || 0})
            </button>
          </div>

          <div class="star-filter-panel">
            <div class="star-filter-summary">
              <span class="star-big-score">${activeStats.total > 0 ? activeStats.avg_rating.toFixed(1) : '—'}</span>
              <div class="rating">${stars(activeStats.avg_rating)}</div>
              <small>
                ${d.filter_mode === 'all'
                  ? `Tính trên TẤT CẢ ${activeStats.total} bài review`
                  : (d.filter_mode === 'useful'
                    ? `Tính trên ${activeStats.total} Review hữu ích đã duyệt`
                    : `Tính trên ${activeStats.total} bài thuộc nhóm đang chọn`)}
              </small>
              ${d.selected_star ? `
                <button type="button" class="clear-star-btn" data-detail-star="all">Bỏ lọc ${d.selected_star} sao ×</button>
              ` : ''}
            </div>
            <div class="star-bars-list">
              ${renderStarBars(activeStats, d.selected_star || 'all', 'data-detail-star')}
            </div>
          </div>

          ${d.reviews.length === 0 ? `
            <div class="no-data" style="margin-top:14px">
              ${d.filter_mode === 'useful' && (d.all_stats.total || 0) > 0 && (tc.approved_total || 0) === 0
                ? `Sản phẩm đang có <b>${d.all_stats.total}</b> bài review gốc chưa được Admin quét/phê duyệt tag ML. Bạn có thể bấm <b>“Hiển thị tất cả (${d.all_stats.total})”</b> ở trên để xem toàn bộ trước khi duyệt, hoặc đăng nhập Admin để Quét sàn &amp; Phê duyệt.`
                : 'Không có bài review nào khớp mức sao / bộ lọc hiện tại.'}
            </div>
          ` : `
            <div class="collapsed-reviews-note">
              Đang thu gọn hiển thị <b>${d.reviews.length}</b> bài đầu trên tổng <b>${d.filtered_review_total}</b> bài review khớp bộ lọc.
            </div>
            <div class="review-list-wrap">
              ${d.reviews.map((r) => renderSingleReviewCard(r, d.shop_name, d.name)).join('')}
            </div>
            ${d.filtered_review_total > d.reviews.length ? `
              <div class="expand-all-reviews-box">
                <button type="button" class="button button-light full-button" data-open-all-reviews="${d.id}">
                  Hiển thị toàn bộ ${d.filtered_review_total} bài review gắn cho sản phẩm “${esc(d.name)}” (có phân trang) →
                </button>
              </div>
            ` : ''}
          `}
        </div>
      </div>
    `;
  }

  async function openAllReviewsDialog(productId, resetPage = true, animate = false) {
    state.currentProductId = Number(productId);
    const dlg = $('#all-reviews-dialog');
    const body = $('#all-reviews-body');
    if (!dlg || !body) return;
    openModal(dlg);

    if (resetPage) {
      state.allReviewsPager.page = 1;
      state.allReviewsPager.direction = 'next';
      if (!body.children.length) {
        body.innerHTML = '<div class="no-data">Đang tải toàn bộ danh sách review gắn cho sản phẩm…</div>';
      }
    }

    setPagerLoading('store-all-reviews', true);
    const size = Math.max(1, Number(state.allReviewsPager.size) || 10);
    const offset = (Math.max(1, Number(state.allReviewsPager.page) || 1) - 1) * size;

    const qs = new URLSearchParams({
      id: String(productId),
      filter_mode: state.detailFilterMode,
      star: String(state.detailStar),
      review_limit: String(size),
      review_offset: String(offset),
    });
    const d = await api(`/product?${qs.toString()}`);
    state.allReviewsMeta = d;

    const totalPages = Math.max(1, Math.ceil((d.filtered_review_total || 0) / size));
    const safePage = Math.min(totalPages, Math.max(1, Number(state.allReviewsPager.page) || 1));
    state.allReviewsPager.page = safePage;

    const activeStats = d.active_stats || d.useful_stats;
    const tc = d.tag_counts || {};
    const list = d.reviews || [];

    const pagerHtml = (d.filtered_review_total || 0) > 0
      ? taoThanhPhanTrang({
          trang: safePage,
          tongTrang: totalPages,
          batDau: offset,
          tongKetQua: d.filtered_review_total || 0,
          kichThuoc: size,
          nhan: 'review',
          khoa: 'store-all-reviews',
          cacKichThuoc: [10, 20, 50],
        })
      : '';

    body.innerHTML = `
      <div class="all-reviews-head">
        <div>
          <p class="eyebrow">🏪 ${esc(d.shop_name)} · TOÀN BỘ REVIEW GẮN CHO SẢN PHẨM</p>
          <h2>${esc(d.name)}</h2>
          <p class="muted">
            Tổng khớp bộ lọc: <b>${d.filtered_review_total}</b> bài review
            · Điểm trung bình nhóm này: <b>${activeStats.avg_rating.toFixed(2)}★</b>
          </p>
        </div>
      </div>

      <div class="ml-filter-tabs" style="margin-bottom:12px">
        <button type="button" class="ml-filter-pill ${d.filter_mode === 'useful' ? 'is-active' : ''}" data-allmodal-mode="useful">
          ✓ Review hữu ích (${tc.genuine || 0})
        </button>
        <button type="button" class="ml-filter-pill ${d.filter_mode === 'all' ? 'is-active' : ''}" data-allmodal-mode="all">
          Hiển thị tất cả (${d.all_stats.total || 0})
        </button>
        <button type="button" class="ml-filter-pill ${d.filter_mode === 'suspected_fake' ? 'is-active' : ''}" data-allmodal-mode="suspected_fake">
          Nghi giả (${tc.suspected_fake || 0})
        </button>
        <button type="button" class="ml-filter-pill ${d.filter_mode === 'suspected_bot_boost' ? 'is-active' : ''}" data-allmodal-mode="suspected_bot_boost">
          Nghi bot/boost (${tc.suspected_bot_boost || 0})
        </button>
        <button type="button" class="ml-filter-pill ${d.filter_mode === 'spam_duplicate' ? 'is-active' : ''}" data-allmodal-mode="spam_duplicate">
          Spam/Trùng (${tc.spam_duplicate || 0})
        </button>
        <button type="button" class="ml-filter-pill ${d.filter_mode === 'low_content' ? 'is-active' : ''}" data-allmodal-mode="low_content">
          Ít nội dung (${tc.low_content || 0})
        </button>
      </div>

      <div class="star-pills-inline">
        <button type="button" class="star-pill ${!d.selected_star ? 'is-active' : ''}" data-allmodal-star="all">
          Mọi mức sao (${activeStats.total})
        </button>
        ${[5, 4, 3, 2, 1].map((s) => `
          <button type="button" class="star-pill ${d.selected_star === s ? 'is-active' : ''}" data-allmodal-star="${s}">
            ${s} sao (${(activeStats.stars && activeStats.stars[String(s)]) || 0})
          </button>
        `).join('')}
      </div>

      <div class="all-reviews-list" data-all-reviews-scroll>
        ${list.length === 0
          ? '<div class="no-data">Không có bài review nào trong mục lọc này.</div>'
          : list.map((r) => renderSingleReviewCard(r, d.shop_name, d.name)).join('')}
      </div>

      ${pagerHtml}

      <div class="all-reviews-foot">
        <button class="button button-dark" type="button" data-close="all-reviews-dialog">Đóng hộp thoại</button>
      </div>
    `;

    ganVienThuoc(body);
    if (animate) {
      kichHoatChuyenTrang(body.querySelector('[data-all-reviews-scroll]'), state.allReviewsPager.direction, 'container');
    }
  }

  async function openCustomerHistoryDialog(userId, resetPage = true, animate = false) {
    if (!userId) return;
    state.currentCustomerId = Number(userId);
    const dlg = $('#customer-history-dialog');
    const body = $('#customer-history-body');
    if (!dlg || !body) return;
    openModal(dlg);

    if (resetPage) {
      state.customerPager.page = 1;
      state.customerPager.direction = 'next';
      body.innerHTML = '<div class="no-data">Đang truy xuất định danh Blockchain và lịch sử review của khách hàng…</div>';
    }

    setPagerLoading('store-customer', true);
    const size = Math.max(1, Number(state.customerPager.size) || 10);
    const offset = (Math.max(1, Number(state.customerPager.page) || 1) - 1) * size;

    const profile = await api(`/provenance/user?id=${encodeURIComponent(userId)}&limit=${size}&offset=${offset}`);
    const u = profile.user;
    const st = profile.stats;
    const list = profile.reviews || [];
    const totalPages = Math.max(1, Math.ceil((profile.total || 0) / size));
    const safePage = Math.min(totalPages, Math.max(1, Number(state.customerPager.page) || 1));
    state.customerPager.page = safePage;

    const pagerHtml = (profile.total || 0) > 0
      ? taoThanhPhanTrang({
          trang: safePage,
          tongTrang: totalPages,
          batDau: offset,
          tongKetQua: profile.total || 0,
          kichThuoc: size,
          nhan: 'review',
          khoa: 'store-customer',
          cacKichThuoc: [10, 20, 50],
        })
      : '';

    body.innerHTML = `
      <div class="customer-chain-header">
        <div>
          <p class="eyebrow">ĐỊNH DANH NGƯỜI DÙNG BLOCKCHAIN &amp; LỊCH SỬ REVIEW</p>
          <h2>👤 ${esc(u.display_name)}</h2>
          <p class="muted">Email: ${esc(u.email)} · Tham gia: ${esc(fmtDate(u.created_at))}</p>
        </div>
        <div class="customer-chain-stats">
          <div><span>Tổng Review</span><b>${st.total_reviews}</b></div>
          <div><span>Review hữu ích</span><b>${st.approved_useful_count}</b></div>
          <div><span>Sao TB</span><b>${st.avg_rating}★</b></div>
        </div>
      </div>

      <div class="customer-chain-hashes">
        <div><span>Địa chỉ Ví (Blockchain Wallet):</span><code>${esc(u.wallet_address)}</code></div>
        <div><span>Mã định danh (Identity SHA-256):</span><code>${esc(u.identity_hash)}</code></div>
      </div>

      <h3 style="margin:16px 0 8px;font:700 15px Manrope">
        Các bài review mang tên khách hàng ${esc(u.display_name)} (Tổng ${profile.total} bài)
      </h3>

      <div class="all-reviews-list" data-customer-reviews-scroll>
        ${list.length === 0 ? '<div class="no-data">Khách hàng này chưa đăng bài đánh giá nào.</div>' : list.map((rv) => `
          <article class="review-card">
            <div class="review-card__top">
              <div>
                <strong>👤 ${esc(rv.customer_name)}</strong>
                <code class="wallet-chip">${esc(shortHex(rv.customer_wallet, 8, 5))}</code>
              </div>
              ${renderMlBadge(rv)}
            </div>
            <div class="review-card__rating-line">
              <span class="rating">${stars(rv.rating)}</span>
              <b>${rv.rating}/5 sao</b>
              <span class="review-shop-ref">
                tại <b>🏪 ${esc(rv.shop_name)}</b> ·
                ${rv.product_id
                  ? `<button type="button" class="text-button mini-link" data-jump-product="${rv.product_id}">${esc(rv.product_name)} ↗</button>`
                  : esc(rv.product_name)}
              </span>
            </div>
            <p class="review-card__content${rv.content && rv.content.trim() ? '' : ' is-empty'}">${rv.content && rv.content.trim() ? esc(rv.content) : 'Chỉ đánh giá số sao (không để lại nội dung).'}</p>
            <div class="review-card__foot">
              <small class="review-card__meta-chain">
                <span>Review #${rv.id} · ${esc(fmtDate(rv.registered_at))}</span>
                ${renderBlockchainVerifyBadge(rv)}
              </small>
            </div>
          </article>
        `).join('')}
      </div>

      ${pagerHtml}

      <div class="all-reviews-foot">
        <button class="button button-dark" type="button" data-close="customer-history-dialog">Đóng hồ sơ</button>
      </div>
    `;

    ganVienThuoc(body);
    if (animate) {
      kichHoatChuyenTrang(body.querySelector('[data-customer-reviews-scroll]'), state.customerPager.direction, 'container');
    }
  }

  async function loadOrdersOrFavorites() {
    const list = $('#orders-list');
    const pagerSlot = $('#orders-pagination');
    const hint = $('#orders-hint');
    if (!list) return;

    if (!state.user) {
      if (hint) hint.textContent = 'Chưa đăng nhập';
      if (pagerSlot) pagerSlot.innerHTML = '';
      list.innerHTML = `
        <div class="empty-state">
          <p>Hãy đăng nhập tài khoản khách hàng để xem đơn hàng đã mua và gửi bài review mới.</p>
          <button class="button button-dark" type="button" data-open-auth="login">Đăng nhập ngay</button>
        </div>
      `;
      return;
    }

    if (state.orderTab === 'favorites') {
      const data = await api('/favorites');
      state.favoritesRaw = data.favorites || [];
    } else {
      const data = await api('/orders/my');
      state.ordersRaw = data.orders || [];
    }
    renderOrdersPage(false);
  }

  function renderOrdersPage(animate = false) {
    const list = $('#orders-list');
    const pagerSlot = $('#orders-pagination');
    const hint = $('#orders-hint');
    if (!list) return;

    if (state.orderTab === 'favorites') {
      const favs = state.favoritesRaw || [];
      if (hint) hint.textContent = `${favs.length} sản phẩm đã lưu`;
      if (!favs.length) {
        list.innerHTML = '<div class="empty-state">Bạn chưa lưu sản phẩm yêu thích nào.</div>';
        if (pagerSlot) pagerSlot.innerHTML = '';
        return;
      }
      const size = Math.max(1, Number(state.orderPager.size) || 6);
      const totalPages = Math.max(1, Math.ceil(favs.length / size));
      const page = Math.min(totalPages, Math.max(1, Number(state.orderPager.page) || 1));
      state.orderPager.page = page;
      const start = (page - 1) * size;
      const slice = favs.slice(start, start + size);

      list.innerHTML = slice.map((f) => `
        <article class="order-card">
          <div>
            <span class="product-shop-badge">🏪 ${esc(f.shop_name || 'Shop chính hãng')}</span>
            <h3>${esc(f.name)}</h3>
            <p>${esc(f.category)} · <b>${money(f.price)}</b></p>
          </div>
          <div class="order-actions">
            <button class="button button-dark" type="button" data-open-product="${f.id}">Xem sản phẩm</button>
            <button class="outline-action" type="button" data-toggle-fav="${f.id}">Bỏ lưu</button>
          </div>
        </article>
      `).join('');

      if (pagerSlot) {
        pagerSlot.innerHTML = taoThanhPhanTrang({
          trang: page,
          tongTrang: totalPages,
          batDau: start,
          tongKetQua: favs.length,
          kichThuoc: size,
          nhan: 'sản phẩm yêu thích',
          khoa: 'store-orders',
          cacKichThuoc: [6, 12, 24],
        });
        ganVienThuoc(pagerSlot);
      }
      if (animate) kichHoatChuyenTrang(list, state.orderPager.direction, 'none');
      return;
    }

    const orders = state.ordersRaw || [];
    if (hint && state.user) {
      hint.textContent = `Ví của bạn: ${shortHex(state.user.wallet_address, 8, 6)} · ${orders.length} đơn hàng`;
    }
    if (!orders.length) {
      list.innerHTML = '<div class="empty-state">Bạn chưa có đơn hàng nào. Hãy chọn một sản phẩm tại Cửa hàng để mua thử!</div>';
      if (pagerSlot) pagerSlot.innerHTML = '';
      return;
    }

    const size = Math.max(1, Number(state.orderPager.size) || 6);
    const totalPages = Math.max(1, Math.ceil(orders.length / size));
    const page = Math.min(totalPages, Math.max(1, Number(state.orderPager.page) || 1));
    state.orderPager.page = page;
    const start = (page - 1) * size;
    const slice = orders.slice(start, start + size);

    list.innerHTML = slice.map((o) => `
      <article class="order-card">
        <div>
          <h3>Đơn hàng #${o.id} · ${money(o.total_amount)}</h3>
          <p>Đặt lúc ${esc(fmtDate(o.placed_at))}${o.delivered_at ? ` · Đã nhận lúc ${esc(fmtDate(o.delivered_at))}` : ''}</p>
          <span class="status-tag">${o.status === 'delivered' ? '✓ Đã nhận hàng (Có thể viết review)' : `Trạng thái: ${esc(o.status)}`}</span>
          <div class="order-items-sublist">
            ${(o.items || []).map((it) => `
              <div class="order-item-line">
                <span>🏪 <b>${esc(it.shop_name)}</b> · ${esc(it.product_name)} × ${it.quantity}</span>
                ${it.review_id
                  ? `<span class="ml-tag ${it.review_ml_category ? (TAG_INFO[it.review_ml_category]?.cls || 'tag-genuine') : 'tag-pending'}">
                       Đã gửi Review #${it.review_id} (${esc(it.review_ml_label || 'Chờ Admin quét & duyệt ML')})
                     </span>`
                  : (o.status === 'delivered' && it.product_id
                    ? `<button class="button button-dark" type="button" data-write-review="${it.order_item_id}">Viết review</button>`
                    : '')}
              </div>
            `).join('')}
          </div>
        </div>
        <div class="order-actions">
          ${o.status !== 'delivered' && o.status !== 'cancelled' ? `
            <button class="button button-dark" type="button" data-confirm-delivery="${o.id}">
              Xác nhận đã nhận hàng
            </button>
          ` : ''}
        </div>
      </article>
    `).join('');

    if (pagerSlot) {
      pagerSlot.innerHTML = taoThanhPhanTrang({
        trang: page,
        tongTrang: totalPages,
        batDau: start,
        tongKetQua: orders.length,
        kichThuoc: size,
        nhan: 'đơn hàng',
        khoa: 'store-orders',
        cacKichThuoc: [6, 12, 24],
      });
      ganVienThuoc(pagerSlot);
    }
    if (animate) kichHoatChuyenTrang(list, state.orderPager.direction, 'none');
  }

  async function handlePagerNavigate(owner, targetPage) {
    const page = Math.max(1, Number(targetPage) || 1);
    if (owner === 'store-products') {
      state.productPager.direction = page >= state.productPager.page ? 'next' : 'prev';
      state.productPager.page = page;
      renderProductGrid(true);
      return;
    }
    if (owner === 'store-orders') {
      state.orderPager.direction = page >= state.orderPager.page ? 'next' : 'prev';
      state.orderPager.page = page;
      renderOrdersPage(true);
      return;
    }
    if (owner === 'store-all-reviews' && state.currentProductId) {
      state.allReviewsPager.direction = page >= state.allReviewsPager.page ? 'next' : 'prev';
      state.allReviewsPager.page = page;
      await openAllReviewsDialog(state.currentProductId, false, true);
      return;
    }
    if (owner === 'store-customer' && state.currentCustomerId) {
      state.customerPager.direction = page >= state.customerPager.page ? 'next' : 'prev';
      state.customerPager.page = page;
      await openCustomerHistoryDialog(state.currentCustomerId, false, true);
    }
  }

  function openAuthDialog(mode = 'login') {
    state.authMode = mode;
    const dlg = $('#auth-dialog');
    if (!dlg) return;
    $('#auth-title').textContent = mode === 'register' ? 'Tạo tài khoản mới' : 'Đăng nhập';
    $('#register-name-wrap')?.classList.toggle('hidden', mode !== 'register');
    $('#auth-mode').textContent = mode === 'register' ? 'Đã có tài khoản? Đăng nhập' : 'Tạo tài khoản khách hàng mới';
    openModal(dlg);
  }

  function bindEvents() {
    window.addEventListener('resize', syncTopNavIndicator);

    $('#search-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      loadProducts().catch((err) => alertError(err, 'Không tìm được sản phẩm'));
    });

    ['#rating-basis', '#shop-filter', '#category', '#sort'].forEach((sel) => {
      $(sel)?.addEventListener('change', () => {
        loadProducts().catch((err) => alertError(err, 'Không lọc được sản phẩm'));
      });
    });

    $('#clear-filters')?.addEventListener('click', () => {
      if ($('#q')) $('#q').value = '';
      if ($('#shop-filter')) $('#shop-filter').value = '';
      if ($('#category')) $('#category').value = '';
      if ($('#rating-basis')) $('#rating-basis').value = 'useful';
      if ($('#sort')) $('#sort').value = 'newest';
      if ($('#min-price')) $('#min-price').value = '';
      if ($('#max-price')) $('#max-price').value = '';
      if ($('#min-rating')) $('#min-rating').value = '0';
      loadProducts().catch((err) => alertError(err, 'Không tải lại được danh sách'));
    });

    $('#account-button')?.addEventListener('click', (e) => {
      if (e.detail > 0) e.currentTarget.blur();
      if (!state.user) {
        openAuthDialog('login');
        return;
      }
      $('#account-menu')?.classList.toggle('hidden');
    });

    $('#auth-mode')?.addEventListener('click', () => {
      openAuthDialog(state.authMode === 'login' ? 'register' : 'login');
    });

    $('#auth-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const payload = {
          email: $('#auth-email').value.trim(),
          password: $('#auth-password').value,
        };
        if (state.authMode === 'register') {
          payload.display_name = $('#auth-name').value.trim();
        }
        const endpoint = state.authMode === 'register' ? '/auth/register' : '/auth/login';
        const res = await api(endpoint, { method: 'POST', body: JSON.stringify(payload) });
        state.token = res.token;
        localStorage.setItem(TOKEN_KEY, res.token);
        state.user = res.user;
        closeModal($('#auth-dialog'));
        updateAccountUi();
        toast(`Xin chào ${res.user.display_name}! Đã kết nối ví ${shortHex(res.user.wallet_address, 8, 4)}.`);
        await loadProducts();
        if (state.activeView === 'orders') await loadOrdersOrFavorites();
      } catch (err) {
        alertError(err, state.authMode === 'register' ? 'Đăng ký không thành công' : 'Đăng nhập không thành công');
      }
    });

    $('#review-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api('/reviews/create', {
          method: 'POST',
          body: JSON.stringify({
            order_item_id: Number($('#review-order-item').value),
            rating: Number($('#review-rating').value),
            content: $('#review-content').value.trim(),
          }),
        });
        closeModal($('#review-dialog'));
        $('#review-content').value = '';
        toast(res.message || 'Đã gửi review thành công!');
        if (state.activeView === 'orders') await loadOrdersOrFavorites();
        if ($('#product-dialog')?.open && state.currentProductId) {
          await openProductModal(state.currentProductId, state.detailFilterMode, state.detailStar);
        }
        await loadProducts();
      } catch (err) {
        alertError(err, 'Không gửi được bài đánh giá');
      }
    });

    $('#complaint-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api('/complaints/create', {
          method: 'POST',
          body: JSON.stringify({
            review_id: Number($('#complaint-review-id').value),
            reason: $('#complaint-reason').value.trim(),
          }),
        });
        closeModal($('#complaint-dialog'));
        $('#complaint-reason').value = '';
        toast('Đã gửi Report tới Admin kèm bằng chứng Hash để phê duyệt!');
      } catch (err) {
        alertError(err, 'Không gửi được Report');
      }
    });

    document.addEventListener('submit', (e) => {
      const jumpForm = e.target.closest('[data-page-jump-form]');
      if (!jumpForm) return;
      e.preventDefault();
      const owner = jumpForm.dataset.pgOwner || '';
      const input = jumpForm.querySelector('[data-page-jump]');
      const max = Math.max(1, Number(input?.dataset.max) || 1);
      const target = Math.min(max, Math.max(1, Number(input?.value) || 1));
      handlePagerNavigate(owner, target).catch((err) => alertError(err));
    });

    document.addEventListener('change', (e) => {
      const sizeSel = e.target.closest('[data-pg-size]');
      if (!sizeSel) return;
      const owner = sizeSel.dataset.pgOwner || '';
      const newSize = Math.max(1, Number(sizeSel.value) || 10);
      if (owner === 'store-products') {
        state.productPager.size = newSize;
        state.productPager.page = 1;
        state.productPager.direction = 'next';
        renderProductGrid(true);
      } else if (owner === 'store-orders') {
        state.orderPager.size = newSize;
        state.orderPager.page = 1;
        state.orderPager.direction = 'next';
        renderOrdersPage(true);
      } else if (owner === 'store-all-reviews' && state.currentProductId) {
        state.allReviewsPager.size = newSize;
        state.allReviewsPager.page = 1;
        state.allReviewsPager.direction = 'next';
        openAllReviewsDialog(state.currentProductId, false, true).catch((err) => alertError(err));
      } else if (owner === 'store-customer' && state.currentCustomerId) {
        state.customerPager.size = newSize;
        state.customerPager.page = 1;
        state.customerPager.direction = 'next';
        openCustomerHistoryDialog(state.currentCustomerId, false, true).catch((err) => alertError(err));
      }
    });

    document.addEventListener('click', async (e) => {
      const menuEl = $('#account-menu');
      if (menuEl && !menuEl.classList.contains('hidden') && !e.target.closest('.account-actions')) {
        menuEl.classList.add('hidden');
      }

      // Xử lý chuyển trang trên bất kỳ thanh phân trang MVC nào của Sàn
      const pgBtn = e.target.closest('[data-trang]');
      if (pgBtn && !pgBtn.disabled) {
        if (e.detail > 0) pgBtn.blur();
        const owner = pgBtn.dataset.pgOwner || pgBtn.closest('.pagination-unified')?.dataset.pgKey || '';
        await handlePagerNavigate(owner, Number(pgBtn.dataset.trang) || 1).catch((err) => alertError(err));
        return;
      }

      const closeBtn = e.target.closest('[data-close]');
      if (closeBtn) {
        closeModal($(`#${closeBtn.dataset.close}`));
        return;
      }

      const fillCred = e.target.closest('[data-fill-email]');
      if (fillCred) {
        openAuthDialog('login');
        $('#auth-email').value = fillCred.dataset.fillEmail;
        $('#auth-password').value = fillCred.dataset.fillPass;
        return;
      }

      const viewBtn = e.target.closest('.store-nav-link[data-view]');
      if (viewBtn) {
        if (e.detail > 0) viewBtn.blur();
        switchView(viewBtn.dataset.view);
        return;
      }

      const orderTabBtn = e.target.closest('[data-order-tab]');
      if (orderTabBtn) {
        if (e.detail > 0) orderTabBtn.blur();
        state.orderTab = orderTabBtn.dataset.orderTab;
        state.orderPager.page = 1;
        state.orderPager.direction = 'next';
        $$('[data-order-tab]').forEach((b) => b.classList.toggle('selected', b === orderTabBtn));
        loadOrdersOrFavorites().catch((err) => alertError(err));
        return;
      }

      const menuAct = e.target.closest('[data-menu-action]');
      if (menuAct) {
        $('#account-menu')?.classList.add('hidden');
        const act = menuAct.dataset.menuAction;
        if (act === 'logout') {
          await api('/auth/logout', { method: 'POST' }).catch(() => {});
          localStorage.removeItem(TOKEN_KEY);
          state.token = '';
          state.user = null;
          updateAccountUi();
          toast('Đã đăng xuất tài khoản.', { variant: 'info' });
          loadProducts().catch(() => {});
          if (state.activeView === 'orders') loadOrdersOrFavorites().catch(() => {});
        } else if (act === 'my-orders') {
          switchView('orders');
        } else if (act === 'my-profile' && state.user) {
          openCustomerHistoryDialog(state.user.id, true, false).catch((err) => alertError(err));
        } else if (act === 'open-admin') {
          const adminUrl = '/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/roles/admin/index.html';
          if (window.UiModal) {
            window.UiModal.confirmNavigate(adminUrl, { title: 'Mở Bảng Quản trị ML' });
          } else {
            window.location.href = adminUrl;
          }
        }
        return;
      }

      const openAuthBtn = e.target.closest('[data-open-auth]');
      if (openAuthBtn) {
        openAuthDialog(openAuthBtn.dataset.openAuth || 'login');
        return;
      }

      const favBtn = e.target.closest('[data-toggle-fav]');
      if (favBtn) {
        e.stopPropagation();
        if (!state.user) {
          openAuthDialog('login');
          return;
        }
        try {
          const res = await api('/favorites/toggle', {
            method: 'POST',
            body: JSON.stringify({ product_id: Number(favBtn.dataset.toggleFav) }),
          });
          favBtn.classList.toggle('saved', Boolean(res.saved));
          favBtn.classList.add('is-pulsing');
          window.setTimeout(() => favBtn.classList.remove('is-pulsing'), 580);
          toast(res.saved ? 'Đã lưu sản phẩm yêu thích.' : 'Đã bỏ lưu sản phẩm.');
          if (state.activeView === 'orders' && state.orderTab === 'favorites') {
            await loadOrdersOrFavorites();
          }
        } catch (err) {
          alertError(err, 'Không cập nhật được danh sách yêu thích');
        }
        return;
      }

      const openProd = e.target.closest('[data-open-product]');
      if (openProd) {
        openProductModal(Number(openProd.dataset.openProduct), 'useful', 'all').catch((err) => alertError(err, 'Không mở được chi tiết sản phẩm'));
        return;
      }

      const jumpProd = e.target.closest('[data-jump-product]');
      if (jumpProd) {
        closeModal($('#customer-history-dialog'));
        closeModal($('#all-reviews-dialog'));
        openProductModal(Number(jumpProd.dataset.jumpProduct), 'useful', 'all').catch((err) => alertError(err, 'Không mở được chi tiết sản phẩm'));
        return;
      }

      const buyBtn = e.target.closest('[data-buy-product]');
      if (buyBtn) {
        if (!state.user) {
          toast('Vui lòng đăng nhập để đặt mua sản phẩm.', { variant: 'info' });
          openAuthDialog('login');
          return;
        }
        try {
          const res = await api('/orders/place', {
            method: 'POST',
            body: JSON.stringify({ product_id: Number(buyBtn.dataset.buyProduct), quantity: 1 }),
          });
          closeModal($('#product-dialog'));
          toast(`Đã đặt đơn #${res.order_id}! Bấm "Xác nhận đã nhận hàng" để trải nghiệm viết review.`);
          switchView('orders');
        } catch (err) {
          alertError(err, 'Không đặt được đơn hàng');
        }
        return;
      }

      const confirmDeliv = e.target.closest('[data-confirm-delivery]');
      if (confirmDeliv) {
        try {
          await api('/orders/confirm-delivery', {
            method: 'POST',
            body: JSON.stringify({ order_id: Number(confirmDeliv.dataset.confirmDelivery) }),
          });
          toast('Đã xác nhận nhận hàng! Bây giờ bạn có thể viết bài đánh giá cho sản phẩm.');
          await loadOrdersOrFavorites();
        } catch (err) {
          alertError(err, 'Không xác nhận được đơn hàng');
        }
        return;
      }

      const writeRev = e.target.closest('[data-write-review]');
      if (writeRev) {
        if (!state.user) {
          openAuthDialog('login');
          return;
        }
        $('#review-order-item').value = writeRev.dataset.writeReview;
        openModal($('#review-dialog'));
        return;
      }

      const reportBtn = e.target.closest('[data-report-review]');
      if (reportBtn) {
        if (!state.user) {
          toast('Vui lòng đăng nhập để gửi Report tới Admin.', { variant: 'info' });
          openAuthDialog('login');
          return;
        }
        $('#complaint-review-id').value = reportBtn.dataset.reportReview;
        openModal($('#complaint-dialog'));
        return;
      }

      const detailModeBtn = e.target.closest('[data-detail-mode]');
      if (detailModeBtn && state.currentProductId) {
        if (e.detail > 0) detailModeBtn.blur();
        openProductModal(state.currentProductId, detailModeBtn.dataset.detailMode, 'all').catch((err) => alertError(err));
        return;
      }

      const detailStarBtn = e.target.closest('[data-detail-star]');
      if (detailStarBtn && state.currentProductId) {
        if (e.detail > 0) detailStarBtn.blur();
        const clicked = detailStarBtn.dataset.detailStar;
        const nextStar = String(state.detailStar) === String(clicked) ? 'all' : clicked;
        openProductModal(state.currentProductId, state.detailFilterMode, nextStar).catch((err) => alertError(err));
        return;
      }

      const openAllBtn = e.target.closest('[data-open-all-reviews]');
      if (openAllBtn) {
        openAllReviewsDialog(Number(openAllBtn.dataset.openAllReviews), true, false).catch((err) => alertError(err));
        return;
      }

      const allModalMode = e.target.closest('[data-allmodal-mode]');
      if (allModalMode && state.currentProductId) {
        if (e.detail > 0) allModalMode.blur();
        state.detailFilterMode = allModalMode.dataset.allmodalMode;
        state.detailStar = 'all';
        openAllReviewsDialog(state.currentProductId, true, true).catch((err) => alertError(err));
        if ($('#product-dialog')?.open) {
          openProductModal(state.currentProductId, state.detailFilterMode, state.detailStar).catch(() => {});
        }
        return;
      }

      const allModalStar = e.target.closest('[data-allmodal-star]');
      if (allModalStar && state.currentProductId) {
        if (e.detail > 0) allModalStar.blur();
        state.detailStar = allModalStar.dataset.allmodalStar;
        openAllReviewsDialog(state.currentProductId, true, true).catch((err) => alertError(err));
        return;
      }

      const openCust = e.target.closest('[data-open-customer]');
      if (openCust && openCust.dataset.openCustomer) {
        openCustomerHistoryDialog(Number(openCust.dataset.openCustomer), true, false).catch((err) => alertError(err));
      }
    });
  }

  async function refreshStoreTamperBanner() {
    const banner = $('#bc-tamper-banner');
    const textEl = $('#bc-tamper-banner-text');
    const linkEl = $('#bc-tamper-banner-link');
    if (!banner || !textEl || !linkEl) return;
    try {
      const res = await fetch('/api/blockchain/demo/tamper/status', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (!data?.tampered) {
        banner.classList.add('hidden');
        return;
      }
      const br = data.break_info || {};
      const parts = [];
      if (br.record_id) parts.push(`Provenance #${br.record_id}`);
      else if (data.record_id) parts.push(`Provenance #${data.record_id}`);
      if (br.broken_index && br.total_records) parts.push(`Mắt xích ${br.broken_index}/${br.total_records}`);
      if (br.review_id) parts.push(`Review #${br.review_id}`);
      if (br.batch_key) parts.push(`Lô ${br.batch_key}`);
      textEl.textContent = parts.length
        ? `Cảnh báo toàn vẹn Blockchain · Đứt gãy tại ${parts.join(' · ')}.`
        : (data.message || 'Cảnh báo toàn vẹn Blockchain · Sổ dữ liệu đang có sai lệch.');
      const qs = new URLSearchParams({ tamper: '1' });
      if (br.batch_key && br.review_id) {
        qs.set('lo', br.batch_key);
        qs.set('review', String(br.review_id));
      }
      linkEl.href = `/BlockChain_Luu_Ket_Qua_Phan_Loai_Review/Xac_Minh.html?${qs.toString()}`;
      banner.classList.remove('hidden');
    } catch (_err) {}
  }

  function initTitleHoverTooltip() {
    if (document.body.dataset.titleTipBound === '1') return;
    document.body.dataset.titleTipBound = '1';
    const tip = document.createElement('div');
    tip.className = 'title-hover-tooltip';
    tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    let activeEl = null;

    const hide = () => {
      activeEl = null;
      tip.classList.remove('is-visible');
    };

    const show = (el) => {
      const fullText = el.dataset.fullTitle || el.textContent.trim();
      if (!fullText || el.scrollHeight <= el.clientHeight + 1) {
        hide();
        return;
      }
      activeEl = el;
      tip.textContent = fullText;
      tip.classList.add('is-visible');
      const rect = el.getBoundingClientRect();
      const tipRect = tip.getBoundingClientRect();
      const pad = 12;
      let left = rect.left + (rect.width - tipRect.width) / 2;
      left = Math.max(pad, Math.min(window.innerWidth - tipRect.width - pad, left));
      let top = rect.top - tipRect.height - 10;
      const flipped = top < pad;
      if (flipped) top = rect.bottom + 10;
      tip.classList.toggle('is-below', flipped);
      tip.style.left = `${Math.round(left)}px`;
      tip.style.top = `${Math.round(top)}px`;
    };

    document.addEventListener('mouseover', (e) => {
      const target = e.target.closest('.product-title[data-full-title]');
      if (target && target !== activeEl) show(target);
      else if (!target && activeEl) hide();
    });
    document.addEventListener('focusin', (e) => {
      const target = e.target.closest('.product-title[data-full-title]');
      if (target) show(target);
    });
    document.addEventListener('focusout', (e) => {
      if (e.target.closest('.product-title[data-full-title]')) hide();
    });
    window.addEventListener('scroll', hide, { passive: true, capture: true });
    window.addEventListener('resize', hide);
  }

  async function init() {
    initTitleHoverTooltip();
    bindEvents();
    requestAnimationFrame(syncTopNavIndicator);
    refreshStoreTamperBanner();
    window.addEventListener('focus', refreshStoreTamperBanner);
    if (state.token) {
      try {
        const me = await api('/auth/me');
        state.user = me.user || null;
      } catch (_err) {
        state.user = null;
      }
    }
    updateAccountUi();
    try {
      await loadProducts();
    } catch (err) {
      const statusDot = $('#db-status');
      if (statusDot) statusDot.textContent = 'Mất kết nối API';
      alertError(err, 'Không kết nối được dữ liệu Sàn giả lập');
    }
  }

  init();
})();
