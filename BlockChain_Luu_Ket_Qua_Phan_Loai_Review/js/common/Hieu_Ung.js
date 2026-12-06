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

export function capNhatVachNav() {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const dangChon = nav.querySelector('.nav-link.is-active');
  let vach = nav.querySelector('.nav-indicator');
  if (!dangChon) {
    if (vach) vach.style.opacity = '0';
    return;
  }
  if (!vach) {
    vach = document.createElement('span');
    vach.className = 'nav-indicator';
    nav.appendChild(vach);
  }
  vach.style.opacity = '1';
  vach.style.height = `${Math.max(dangChon.offsetHeight - 14, 14)}px`;
  vach.style.transform = `translateY(${dangChon.offsetTop + 7}px)`;
}

function ganVachNav() {
  const nav = document.querySelector('.nav');
  if (!nav || nav.dataset.daGanVachNav === '1') return;
  nav.dataset.daGanVachNav = '1';

  capNhatVachNav();
  window.addEventListener('resize', capNhatVachNav);

  // Tự động trượt vạch highlight khi mục .is-active đổi qua click hoặc đổi hash
  new MutationObserver(() => {
    requestAnimationFrame(capNhatVachNav);
  }).observe(nav, {
    attributes: true,
    subtree: true,
    attributeFilter: ['class', 'aria-current'],
  });

  // Khi thu gọn/mở rộng sidebar thì canh lại vị trí vạch trượt
  new MutationObserver(() => {
    setTimeout(capNhatVachNav, 60);
    setTimeout(capNhatVachNav, 300);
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
