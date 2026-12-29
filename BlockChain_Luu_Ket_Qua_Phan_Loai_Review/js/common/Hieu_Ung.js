// Hiệu ứng chuyển động dùng chung: nhấn sâu, gợn sóng, khối hiện dần (nhấc khỏi bục),
// số đếm tăng, thanh tỉ lệ mọc từ 0% và vạch accent trượt theo mục nav đang chọn.

const giamChuyenDong = window.matchMedia('(prefers-reduced-motion: reduce)');
const KHOA_THU_GON_CHINH = 'trustreview_main_collapse_v1';

function docMapThuGon() {
  try {
    const obj = JSON.parse(localStorage.getItem(KHOA_THU_GON_CHINH) || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch (_e) {
    return {};
  }
}

function luuMapThuGon(map) {
  try {
    localStorage.setItem(KHOA_THU_GON_CHINH, JSON.stringify(map));
  } catch (_e) {
    /* ignore */
  }
}

export function kichHoatTheThuGon(goc = document) {
  if (!goc) return;
  const map = docMapThuGon();

  goc.querySelectorAll('[data-collapse-card]').forEach((card) => {
    const key = card.dataset.collapseCard;
    if (!key) return;
    const head = card.querySelector(':scope > .card-head, :scope > .dataset-upload__heading');
    if (!head) return;

    if (card.dataset.daBocThuGon !== '1') {
      card.dataset.daBocThuGon = '1';
      card.classList.add('ui-collapsible-card');

      const bodyWrap = document.createElement('div');
      bodyWrap.className = 'ui-collapsible-body';
      const inner = document.createElement('div');
      inner.className = 'ui-collapsible-inner';

      const siblings = Array.from(card.children).filter((el) => el !== head);
      siblings.forEach((el) => inner.appendChild(el));
      bodyWrap.appendChild(inner);
      card.appendChild(bodyWrap);

      let rightSlot = head.querySelector('.ui-collapse-tools');
      if (!rightSlot) {
        rightSlot = document.createElement('div');
        rightSlot.className = 'ui-collapse-tools';
        // Nếu card-head đã có nút/nhóm hành động bên phải thì gộp chung cho gọn
        const existingChildren = Array.from(head.children);
        if (existingChildren.length > 1) {
          existingChildren.slice(1).forEach((el) => rightSlot.appendChild(el));
        }
        head.appendChild(rightSlot);
      }

      const summaryPill = document.createElement('span');
      summaryPill.className = 'ui-collapse-summary';
      summaryPill.dataset.collapseSummaryEl = '1';
      rightSlot.insertBefore(summaryPill, rightSlot.firstChild);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ui-collapse-btn';
      btn.dataset.uiCollapseToggle = key;
      rightSlot.appendChild(btn);
    }

    const collapsed = Boolean(map[key]);
    card.classList.toggle('is-collapsed', collapsed);
    const bodyWrap = card.querySelector(':scope > .ui-collapsible-body');
    if (bodyWrap) bodyWrap.setAttribute('aria-hidden', collapsed ? 'true' : 'false');

    const summaryEl = head.querySelector('[data-collapse-summary-el]');
    if (summaryEl) {
      const txt = card.dataset.collapseSummary || '';
      summaryEl.textContent = txt;
      summaryEl.hidden = !collapsed || !txt;
    }

    const btn = head.querySelector('[data-ui-collapse-toggle]');
    if (btn) {
      btn.classList.toggle('is-collapsed', collapsed);
      btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      btn.title = collapsed ? 'Mở rộng khu vực này' : 'Thu gọn thành thanh tiêu đề';
      btn.innerHTML = `<span>${collapsed ? 'Mở rộng' : 'Thu gọn'}</span><i class="ui-collapse-chevron" aria-hidden="true">▾</i>`;
    }
  });
}

function ganSuKienThuGonVaDroplist() {
  if (document.body.dataset.daGanUiChung === '1') return;
  document.body.dataset.daGanUiChung = '1';

  document.addEventListener('click', (e) => {
    const collapseBtn = e.target.closest('[data-ui-collapse-toggle]');
    if (collapseBtn) {
      if (e.detail > 0) collapseBtn.blur();
      const key = collapseBtn.dataset.uiCollapseToggle;
      const map = docMapThuGon();
      map[key] = !map[key];
      luuMapThuGon(map);
      const card = collapseBtn.closest('[data-collapse-card]');
      if (card) kichHoatTheThuGon(card.parentElement || document);
      return;
    }

    const dropTrigger = e.target.closest('[data-ui-droplist-toggle]');
    if (dropTrigger) {
      if (e.detail > 0) dropTrigger.blur();
      const wrap = dropTrigger.closest('[data-ui-droplist]');
      if (!wrap) return;
      const nextOpen = !wrap.classList.contains('is-open');
      document.querySelectorAll('[data-ui-droplist].is-open').forEach((el) => {
        if (el !== wrap) {
          el.classList.remove('is-open');
          el.querySelector('[data-ui-droplist-toggle]')?.setAttribute('aria-expanded', 'false');
        }
      });
      wrap.classList.toggle('is-open', nextOpen);
      dropTrigger.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
      return;
    }

    if (!e.target.closest('[data-ui-droplist]')) {
      document.querySelectorAll('[data-ui-droplist].is-open').forEach((el) => {
        el.classList.remove('is-open');
        el.querySelector('[data-ui-droplist-toggle]')?.setAttribute('aria-expanded', 'false');
      });
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      document.querySelectorAll('[data-ui-droplist].is-open').forEach((el) => {
        el.classList.remove('is-open');
        el.querySelector('[data-ui-droplist-toggle]')?.setAttribute('aria-expanded', 'false');
      });
    }
  });
}

let quanSatHienDan = null;

function layQuanSat() {
  if (quanSatHienDan || !('IntersectionObserver' in window)) return quanSatHienDan;

  // Khởi tạo IntersectionObserver theo dõi phần tử hiện dần
  quanSatHienDan = new IntersectionObserver((mucTieu) => {
    mucTieu.forEach((muc) => {
      if (!muc.isIntersecting) return;
      muc.target.classList.add('hien-roi');
      quanSatHienDan.unobserve(muc.target);
    });
  }, { threshold: 0.05, rootMargin: '0px 0px -32px 0px' });

  return quanSatHienDan;
}

function apDungHienDan(goc) {
  const danhSach = goc.querySelectorAll('.hien-dan:not(.hien-roi)');
  if (!danhSach.length) return;

  if (giamChuyenDong.matches || !('IntersectionObserver' in window)) {
    danhSach.forEach((el) => el.classList.add('hien-roi'));
    return;
  }

  const quanSat = layQuanSat();

  // Hiển thị ngay nếu không tạo được observer
  if (!quanSat) {
    danhSach.forEach((el) => el.classList.add('hien-roi'));
    return;
  }

  danhSach.forEach((el) => {
    quanSat.observe(el);
    const hop = el.getBoundingClientRect();

    // Bật hiển thị ngay nếu khối đang nằm trong khung nhìn
    if (hop.top < window.innerHeight && hop.bottom > 0) {
      el.classList.add('hien-roi');
      quanSat.unobserve(el);
    }
  });
}

function demSo(el) {
  if (el.dataset.daDem) return;
  el.dataset.daDem = '1';

  const dich = Number(el.dataset.demSo);
  if (!Number.isFinite(dich) || dich <= 0 || giamChuyenDong.matches) return;

  const dinhDang = new Intl.NumberFormat('vi-VN');
  const thoiLuong = 720;
  const batDau = performance.now();

  el.classList.add('dang-dem');
  el.textContent = dinhDang.format(0);

  const buoc = (bayGio) => {
    const tiLe = Math.min((bayGio - batDau) / thoiLuong, 1);
    const muot = 1 - Math.pow(1 - tiLe, 3);
    el.textContent = dinhDang.format(Math.round(dich * muot));
    if (tiLe < 1) {
      requestAnimationFrame(buoc);
      return;
    }
    el.textContent = dinhDang.format(dich);
    el.classList.remove('dang-dem');
  };

  requestAnimationFrame(buoc);
}

function mocThanhBar(el) {
  if (el.dataset.daMoc) return;
  el.dataset.daMoc = '1';

  const muc = Math.min(100, Math.max(0, Number(el.dataset.muc) || 0));
  requestAnimationFrame(() => requestAnimationFrame(() => {
    el.style.width = `${muc}%`;
  }));
}

function ganGonSong() {
  document.addEventListener('pointerdown', (suKien) => {
    if (suKien.pointerType === 'mouse' && suKien.button !== 0) return;
    if (giamChuyenDong.matches) return;

    const dich = suKien.target.closest('.btn, .icon-btn, .nav-link, .collection-card');
    if (!dich) return;

    const hop = dich.getBoundingClientRect();
    const duongKinh = Math.max(hop.width, hop.height) * 2;
    const song = document.createElement('span');
    song.className = 'ripple';
    song.style.width = `${duongKinh}px`;
    song.style.height = `${duongKinh}px`;
    song.style.left = `${suKien.clientX - hop.left}px`;
    song.style.top = `${suKien.clientY - hop.top}px`;

    dich.appendChild(song);
    song.addEventListener('animationend', () => song.remove());
  });
}

const NAV_INDICATOR_KEY = 'trustreview_nav_indicator_v1';

export function capNhatVachNav(animateFromStorage = false) {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const dangChon = nav.querySelector('.nav-link.is-active');
  let vach = nav.querySelector('.nav-indicator');
  if (!dangChon) {
    if (vach) vach.style.opacity = '0';
    return;
  }
  const targetH = Math.max(dangChon.offsetHeight - 14, 14);
  const targetY = dangChon.offsetTop + 7;

  if (!vach) {
    vach = document.createElement('span');
    vach.className = 'nav-indicator';
    nav.appendChild(vach);
  }

  let prev = null;
  if (animateFromStorage) {
    try {
      const raw = sessionStorage.getItem(NAV_INDICATOR_KEY);
      if (raw) prev = JSON.parse(raw);
    } catch (_e) {}
  }

  if (animateFromStorage && prev && typeof prev.y === 'number' && Math.abs(prev.y - targetY) > 1) {
    const prevTransition = vach.style.transition;
    vach.style.transition = 'none';
    vach.style.opacity = '1';
    vach.style.height = `${prev.h || targetH}px`;
    vach.style.transform = `translateY(${prev.y}px)`;
    void vach.offsetWidth;
    vach.style.transition = prevTransition;
    requestAnimationFrame(() => {
      vach.style.height = `${targetH}px`;
      vach.style.transform = `translateY(${targetY}px)`;
    });
  } else {
    if (animateFromStorage) {
      const prevTransition = vach.style.transition;
      vach.style.transition = 'none';
      vach.style.opacity = '1';
      vach.style.height = `${targetH}px`;
      vach.style.transform = `translateY(${targetY}px)`;
      void vach.offsetWidth;
      vach.style.transition = prevTransition;
    } else {
      vach.style.opacity = '1';
      vach.style.height = `${targetH}px`;
      vach.style.transform = `translateY(${targetY}px)`;
    }
  }

  try {
    sessionStorage.setItem(NAV_INDICATOR_KEY, JSON.stringify({ y: targetY, h: targetH }));
  } catch (_e) {}
}

function ganVachNav() {
  const nav = document.querySelector('.nav');
  if (!nav || nav.dataset.daGanVachNav === '1') return;
  nav.dataset.daGanVachNav = '1';

  capNhatVachNav(true);
  window.addEventListener('resize', () => capNhatVachNav(false));

  // Tự động trượt vạch highlight khi mục .is-active đổi qua click hoặc đổi hash
  new MutationObserver(() => {
    requestAnimationFrame(() => capNhatVachNav(false));
  }).observe(nav, {
    attributes: true,
    subtree: true,
    attributeFilter: ['class', 'aria-current'],
  });

  // Khi thu gọn/mở rộng sidebar thì canh lại vị trí vạch trượt
  new MutationObserver(() => {
    setTimeout(() => capNhatVachNav(false), 60);
    setTimeout(() => capNhatVachNav(false), 300);
  }).observe(document.body, {
    attributes: true,
    attributeFilter: ['class'],
  });
}

function ganXuLyFocusMenu() {
  if (document.body.dataset.daGanFocusMenu === '1') return;
  document.body.dataset.daGanFocusMenu = '1';

  // Tự gỡ trạng thái focus lưu lại sau khi click chuột trên các thanh menu (vẫn giữ nguyên Tab bàn phím)
  document.addEventListener('click', (suKien) => {
    if (suKien.detail === 0) return; // Enter/Space từ bàn phím -> giữ focus-visible
    const mucMenu = suKien.target.closest(
      '.nav-link, .nav-sub-link, .nav-flyout-link, .role-switch .chip, .role-back, .sidebar-edge-toggle, .store-nav-link'
    );
    if (mucMenu && typeof mucMenu.blur === 'function') {
      requestAnimationFrame(() => mucMenu.blur());
    }
  });
}

const NAV_STACK_KEY = 'trustreview_nav_stack_v1';
const NAV_BACK_FLAG = 'trustreview_nav_backing_v1';

function chuanHoaUrlDieuHuong(rawUrl) {
  try {
    const u = new URL(rawUrl || window.location.href, window.location.href);
    return `${u.pathname}${u.search}${u.hash}`;
  } catch (_e) {
    return `${window.location.pathname}${window.location.search}${window.location.hash}`;
  }
}

function laUrlTrangGocTongQuan(urlPath) {
  const pathOnly = String(urlPath || '').split('?')[0].split('#')[0];
  return /(?:^|\/)Trang_Chinh\.html$/i.test(pathOnly);
}

function docNganXepDieuHuong() {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(NAV_STACK_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string' && x) : [];
  } catch (_e) {
    return [];
  }
}

function luuNganXepDieuHuong(stack) {
  try {
    sessionStorage.setItem(NAV_STACK_KEY, JSON.stringify(stack.slice(-40)));
  } catch (_e) {
    /* ignore storage quota */
  }
}

function ghiNhanTrangHienTaiVaoNganXep(rootUrl) {
  const current = chuanHoaUrlDieuHuong(window.location.href);
  const rootNorm = chuanHoaUrlDieuHuong(rootUrl);

  if (laUrlTrangGocTongQuan(current)) {
    luuNganXepDieuHuong([current]);
    sessionStorage.removeItem(NAV_BACK_FLAG);
    return [current];
  }

  const isBacking = sessionStorage.getItem(NAV_BACK_FLAG) === '1';
  sessionStorage.removeItem(NAV_BACK_FLAG);

  let stack = docNganXepDieuHuong();
  if (isBacking) {
    if (!stack.length) stack = [rootNorm, current];
    return stack;
  }

  if (!stack.length) {
    stack = [rootNorm];
  }
  if (stack[stack.length - 1] !== current) {
    stack.push(current);
  }
  luuNganXepDieuHuong(stack);
  return stack;
}

export function taoNutQuayLaiSidebar({
  isRoot = false,
  backHref = 'Trang_Chinh.html',
  backLabel = 'Quay lại bước trước',
  disabledTitle = 'Đang ở trang chủ gốc (Tổng quan)',
  disabledReason = 'Bạn đang đứng ở trang gốc nên không thể quay lại thêm nữa.',
} = {}) {
  const safeHref = String(backHref).replace(/"/g, '&quot;');
  const safeLabel = String(backLabel).replace(/"/g, '&quot;');
  return `
    <span class="sidebar-edge-back-wrap${isRoot ? ' is-disabled-wrap' : ''}">
      <button type="button"
              class="sidebar-edge-back"
              data-sidebar-back
              data-back-href="${safeHref}"
              ${isRoot ? 'disabled aria-disabled="true"' : ''}
              aria-label="${isRoot ? disabledTitle : safeLabel}"
              title="${isRoot ? '' : safeLabel}">
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
             stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 12H5M11 6l-6 6 6 6"></path>
        </svg>
      </button>
      ${isRoot ? `
        <span class="sidebar-edge-popover" role="tooltip">
          <span class="sidebar-edge-popover__icon" aria-hidden="true">i</span>
          <span class="sidebar-edge-popover__text">
            <strong>${disabledTitle}</strong>
            <span>${disabledReason}</span>
          </span>
        </span>
      ` : ''}
    </span>`;
}

export function ganDieuHuongQuayLaiVaCanNutMoRong(anchorSelector, rootHref = 'Trang_Chinh.html') {
  const rootNorm = chuanHoaUrlDieuHuong(rootHref);
  ghiNhanTrangHienTaiVaoNganXep(rootNorm);

  const capNhatGhiNhanTab = () => {
    ghiNhanTrangHienTaiVaoNganXep(rootNorm);
  };

  if (!window.__trustreviewNavPatched) {
    window.__trustreviewNavPatched = true;
    const origReplace = history.replaceState.bind(history);
    history.replaceState = function (...args) {
      const res = origReplace(...args);
      window.dispatchEvent(new CustomEvent('trustreview-url-change'));
      return res;
    };
    const origPush = history.pushState.bind(history);
    history.pushState = function (...args) {
      const res = origPush(...args);
      window.dispatchEvent(new CustomEvent('trustreview-url-change'));
      return res;
    };
  }
  window.addEventListener('hashchange', capNhatGhiNhanTab);
  window.addEventListener('trustreview-url-change', capNhatGhiNhanTab);

  const backBtn = document.querySelector('[data-sidebar-back]');
  if (backBtn && !backBtn.disabled) {
    backBtn.addEventListener('click', () => {
      let stack = docNganXepDieuHuong();
      const current = chuanHoaUrlDieuHuong(window.location.href);
      if (stack.length && stack[stack.length - 1] === current) {
        stack.pop();
      }
      const target = stack.length ? stack[stack.length - 1] : rootNorm;
      luuNganXepDieuHuong(stack.length ? stack : [rootNorm]);
      sessionStorage.setItem(NAV_BACK_FLAG, '1');

      const curUrl = new URL(window.location.href);
      const dstUrl = new URL(target, window.location.href);
      if (curUrl.pathname === dstUrl.pathname && curUrl.search === dstUrl.search && dstUrl.hash !== curUrl.hash) {
        if (dstUrl.hash) {
          window.location.hash = dstUrl.hash;
        } else {
          window.location.href = dstUrl.href;
        }
        return;
      }
      window.location.href = dstUrl.href;
    });
  }

  const capNhatOverflowNav = () => {
    const sidebar = document.querySelector('.sidebar');
    const nav = sidebar?.querySelector(':scope > .nav');
    if (!sidebar || !nav) return;
    if (document.body.classList.contains('sidebar-collapsed')) {
      nav.classList.remove('is-overflowing', 'is-scrolled-top', 'is-scrolled-bottom');
      nav.dataset.overflow = 'false';
      sidebar.classList.remove('has-nav-overflow');
      return;
    }
    const isOverflow = nav.scrollHeight > nav.clientHeight + 1;
    nav.classList.toggle('is-overflowing', isOverflow);
    nav.dataset.overflow = isOverflow ? 'true' : 'false';
    sidebar.classList.toggle('has-nav-overflow', isOverflow);
    nav.classList.toggle('is-scrolled-top', nav.scrollTop <= 2);
    nav.classList.toggle('is-scrolled-bottom', nav.scrollTop + nav.clientHeight >= nav.scrollHeight - 2);
  };

  const canViTri = () => {
    const sidebar = document.querySelector('.sidebar');
    const toggle = sidebar?.querySelector('[data-thu-gon-sidebar]');
    const anchor = sidebar?.querySelector(anchorSelector);
    const foot = sidebar?.querySelector('.sidebar-foot');
    capNhatOverflowNav();
    if (!sidebar || !toggle || !anchor) return;
    const sRect = sidebar.getBoundingClientRect();
    const aRect = anchor.getBoundingClientRect();
    if (aRect.height <= 0) return;
    const footH = foot ? foot.getBoundingClientRect().height : 0;
    const maxTop = Math.max(64, Math.round(sidebar.clientHeight - footH - toggle.offsetHeight - 8));
    const top = Math.round(aRect.top - sRect.top + (aRect.height - toggle.offsetHeight) / 2);
    toggle.style.top = `${Math.min(maxTop, Math.max(64, top))}px`;
  };

  const sidebarEl = document.querySelector('.sidebar');
  const navEl = sidebarEl?.querySelector(':scope > .nav');
  if (navEl && navEl.dataset.daGanOverflow !== '1') {
    navEl.dataset.daGanOverflow = '1';
    navEl.addEventListener('scroll', canViTri, { passive: true });
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => requestAnimationFrame(canViTri));
      ro.observe(sidebarEl);
      ro.observe(navEl);
    }
    if ('MutationObserver' in window) {
      new MutationObserver((mutations) => {
        const hasChildChange = mutations.some((m) => m.target !== navEl || m.type === 'childList');
        if (hasChildChange) requestAnimationFrame(canViTri);
      }).observe(navEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'hidden', 'aria-expanded'],
      });
    }
  }

  requestAnimationFrame(canViTri);
  window.addEventListener('resize', canViTri);
  document.querySelector('[data-thu-gon-sidebar]')?.addEventListener('click', () => {
    window.setTimeout(canViTri, 40);
    window.setTimeout(canViTri, 290);
  });
  document.querySelectorAll('[data-toggle-group]').forEach((btn) => {
    btn.addEventListener('click', () => {
      window.setTimeout(() => {
        canViTri();
        const grp = btn.closest('.nav-group.is-open');
        if (grp && navEl && navEl.classList.contains('is-overflowing')) {
          grp.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }, 40);
    });
  });
}

export function khoiDongHieuUng(goc) {
  if (!goc) return;

  ganGonSong();
  ganVachNav();
  ganXuLyFocusMenu();
  ganSuKienThuGonVaDroplist();

  const quet = () => {
    goc.querySelectorAll('[data-dem-so]').forEach(demSo);
    goc.querySelectorAll('.bar-fill[data-muc]').forEach(mocThanhBar);
    apDungHienDan(goc);
    kichHoatTheThuGon(goc);
  };

  quet();

  let henGio = null;
  new MutationObserver((mutations) => {
    const hasElementChange = mutations.some((m) =>
      Array.from(m.addedNodes).some((n) => n.nodeType === 1)
    );
    if (!hasElementChange) return;
    if (henGio) clearTimeout(henGio);
    henGio = setTimeout(quet, 80);
  }).observe(goc, { childList: true, subtree: true });
}

export function khoiTaoCanhBaoTamper(verifyBaseHref = 'Xac_Minh.html') {
  const banner = document.querySelector('[data-tamper-banner]');
  const textEl = document.querySelector('[data-tamper-banner-text]');
  const linkEl = document.querySelector('[data-tamper-banner-link]');
  if (!banner || !textEl || !linkEl) return;

  const renderState = (data) => {
    const tampered = Boolean(data?.tampered);
    if (!tampered) {
      banner.hidden = true;
      return;
    }
    const br = data?.break_info || {};
    const mb = data?.merkle_break || null;
    if (data?.tamper_kind === 'merkle' && mb) {
      const mParts = [];
      if (mb.batch_key) mParts.push(`Lô ${mb.batch_key}`);
      if (mb.review_id) mParts.push(`Review #${mb.review_id}`);
      if ((data?.merkle_broken_count || 0) > 1) {
        mParts.push(`và ${data.merkle_broken_count - 1} lô khác`);
      }
      textEl.textContent = `Cảnh báo toàn vẹn Merkle Tree · Sai lệch tại ${mParts.join(' · ')}. Dữ liệu không còn khớp Merkle Root đã niêm phong.`;
      const qs = new URLSearchParams({ tamper: '1' });
      if (mb.batch_key) qs.set('lo', mb.batch_key);
      if (mb.review_id) qs.set('review', String(mb.review_id));
      linkEl.href = `${verifyBaseHref}?${qs.toString()}`;
      banner.hidden = false;
      return;
    }

    const parts = [];
    if (br.record_id) parts.push(`Provenance #${br.record_id}`);
    else if (data?.record_id) parts.push(`Provenance #${data.record_id}`);
    if (br.broken_index && br.total_records) parts.push(`Mắt xích ${br.broken_index}/${br.total_records}`);
    if (br.review_id) parts.push(`Review #${br.review_id}`);
    if (br.batch_key) parts.push(`Lô ${br.batch_key}`);

    textEl.textContent = parts.length
      ? `Cảnh báo toàn vẹn Blockchain · Đứt gãy tại ${parts.join(' · ')}. Dữ liệu chuỗi băm không còn khớp nguyên trạng.`
      : (data?.message || 'Cảnh báo toàn vẹn Blockchain · Phát hiện sai lệch trong sổ Provenance.');

    const qs = new URLSearchParams({ tamper: '1' });
    if (br.batch_key && br.review_id) {
      qs.set('lo', br.batch_key);
      qs.set('review', String(br.review_id));
    }
    linkEl.href = `${verifyBaseHref}?${qs.toString()}`;
    banner.hidden = false;
  };

  const kiemTra = async () => {
    try {
      const res = await fetch('/api/blockchain/demo/tamper/status', { cache: 'no-store' });
      if (!res.ok) return;
      renderState(await res.json());
    } catch (_e) {}
  };

  kiemTra();
  window.addEventListener('tamper-status-changed', (ev) => renderState(ev.detail || {}));
  window.addEventListener('governance-resolved', () => {
    kiemTra();
  });
  window.addEventListener('focus', kiemTra);
  window.setInterval(() => {
    if (!document.hidden) kiemTra();
  }, 15000);
}

export function taoKhungSkeleton(soTheThongKe = 4) {
  const colsCls = soTheThongKe === 3 ? 'cols-3' : 'cols-4';
  const statHtml = Array.from({ length: soTheThongKe }).map(() => `
    <div class="stat">
      <div class="skeleton skeleton-line w-40"></div>
      <div class="skeleton" style="height:28px;width:62%;margin-top:10px"></div>
      <div class="skeleton skeleton-line w-70" style="margin-top:10px"></div>
    </div>`).join('');
  const rowHtml = Array.from({ length: 5 }).map(() => `
    <div class="skeleton-row">
      <div class="skeleton skeleton-line w-40"></div>
      <div class="skeleton skeleton-line w-90"></div>
      <div class="skeleton skeleton-line w-70"></div>
    </div>`).join('');
  return `
    <div class="stack skeleton-shell" aria-busy="true" aria-label="Đang tải dữ liệu trang">
      <div class="stat-grid ${colsCls}">${statHtml}</div>
      <section class="card">
        <div class="card-head">
          <div style="flex:1">
            <div class="skeleton" style="height:18px;width:210px"></div>
            <div class="skeleton skeleton-line w-40" style="margin-top:8px"></div>
          </div>
          <div class="skeleton" style="height:30px;width:96px;border-radius:999px"></div>
        </div>
        <div class="card-body">${rowHtml}</div>
      </section>
    </div>`;
}
