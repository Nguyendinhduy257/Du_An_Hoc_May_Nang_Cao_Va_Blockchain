// Bộ phân trang thống nhất dùng chung cho MVC (View/Controller), Quản trị sàn (Admin) và Sàn mua sắm (Shopper).
// Bố cục 3 cụm cân đối + viên thuốc trượt mượt cả vị trí lẫn độ rộng + hiệu ứng trượt Tiến/Lùi theo nhịp.

const viTriVienThuoc = new Map();

export function taoThanhPhanTrang({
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
  // Khi ở đầu hoặc cuối danh sách dài, mở rộng thêm 1 nút liền kề cho dải số cân đối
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
        <select class="pg-size-select" data-pg-size data-pg-owner="${khoa}" aria-label="Số ${nhan} mỗi trang">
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
               data-max="${safeTotalPages}" value="${safePage}" data-page-jump aria-label="Nhập số trang" />
        <span class="pg-jump-total">/ ${safeTotalPages}</span>
        <button class="pg-go" type="submit">Đi</button>
      </form>`
    : `<span class="pg-single-tag">Trang 1 / 1</span>`;

  return `
    <nav class="pagination-unified" data-pg-key="${khoa}" data-pg-page="${safePage}" aria-label="Phân trang ${nhan}">
      <div class="pg-cluster pg-cluster--meta">
        <span class="pg-summary">
          Đang xem <b>${dau}–${cuoi}</b> trên <b>${new Intl.NumberFormat('vi-VN').format(safeTotalItems)}</b> ${nhan}
        </span>
        ${sizeSelectorHtml}
      </div>

      <div class="pg-cluster pg-cluster--nav">
        ${showEdgeButtons ? `
          <button class="pg-step pg-step--edge" type="button" data-trang="1" data-pg-owner="${khoa}" ${safePage <= 1 ? 'disabled' : ''} aria-label="Trang đầu" title="Trang đầu">«</button>
        ` : ''}
        <button class="pg-step" type="button" data-trang="${safePage - 1}" data-pg-owner="${khoa}" ${safePage <= 1 ? 'disabled' : ''} aria-label="Trang trước" title="Trang trước">‹</button>
        <div class="pg-window">
          <span class="pg-active-pill" aria-hidden="true"></span>
          ${buttons.join('')}
        </div>
        <button class="pg-step" type="button" data-trang="${safePage + 1}" data-pg-owner="${khoa}" ${safePage >= safeTotalPages ? 'disabled' : ''} aria-label="Trang sau" title="Trang sau">›</button>
        ${showEdgeButtons ? `
          <button class="pg-step pg-step--edge" type="button" data-trang="${safeTotalPages}" data-pg-owner="${khoa}" ${safePage >= safeTotalPages ? 'disabled' : ''} aria-label="Trang cuối" title="Trang cuối">»</button>
        ` : ''}
      </div>

      <div class="pg-cluster pg-cluster--jump">
        ${jumpFormHtml}
      </div>

      <span class="pg-processing" aria-hidden="true"></span>
    </nav>
  `;
}

export function ganVienThuoc(goc = document) {
  if (!goc) return;
  goc.querySelectorAll('.pagination-unified').forEach((nav) => {
    const windowEl = nav.querySelector('.pg-window');
    const pill = nav.querySelector('.pg-active-pill');
    const active = nav.querySelector('.pg-number.is-active');
    if (!windowEl || !pill || !active) return;

    const key = nav.dataset.pgKey || 'default';
    const x = active.offsetLeft;
    const w = active.offsetWidth;
    const old = viTriVienThuoc.get(key);

    windowEl.style.position = 'relative';
    pill.classList.remove('is-glow');

    if (old && (old.x !== x || old.w !== w) && w > 0) {
      pill.classList.remove('is-ready');
      pill.style.width = `${old.w}px`;
      pill.style.transform = `translateX(${old.x}px)`;
      pill.getBoundingClientRect(); // Force reflow để trình duyệt nội suy cả width và translateX
      requestAnimationFrame(() => {
        pill.classList.add('is-ready');
        pill.style.width = `${w}px`;
        pill.style.transform = `translateX(${x}px)`;
      });
      pill.addEventListener(
        'transitionend',
        (event) => {
          if (event.propertyName === 'transform') pill.classList.add('is-glow');
        },
        { once: true }
      );
    } else if (w > 0) {
      pill.style.width = `${w}px`;
      pill.style.transform = `translateX(${x}px)`;
      requestAnimationFrame(() => pill.classList.add('is-ready'));
    }

    if (w > 0) {
      viTriVienThuoc.set(key, { x, w });
    }
  });
}

export function kichHoatChuyenTrang(vungChua, huong = 'next', cuonLenDau = false) {
  if (!vungChua) return;
  const dir = huong === 'prev' ? 'prev' : 'next';
  vungChua.removeAttribute('data-page-transition');
  void vungChua.offsetWidth; // Khởi động lại keyframe mượt mà ngay cả khi chuyển liên tiếp cùng hướng
  vungChua.dataset.direction = dir;
  vungChua.dataset.pageTransition = 'true';

  const items = vungChua.querySelectorAll(
    'tbody > tr, .admin-notice, .product-card, .review-card, .order-card, .dashboard-modal-review'
  );
  items.forEach((item, index) => {
    item.style.setProperty('--row-delay', `${Math.min(index, 10) * 24}ms`);
  });

  if (cuonLenDau) {
    const rect = vungChua.getBoundingClientRect();
    if (rect.top < 72) {
      vungChua.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
}

export function datTrangThaiTaiPhanTrang(goc, khoa, dangTai = true) {
  if (!goc) return;
  const selector = khoa ? `.pagination-unified[data-pg-key="${khoa}"]` : '.pagination-unified';
  goc.querySelectorAll(selector).forEach((nav) => {
    nav.classList.toggle('is-processing', Boolean(dangTai));
  });
}
