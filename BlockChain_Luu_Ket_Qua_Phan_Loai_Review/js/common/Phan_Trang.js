const viTriVienThuoc = new Map();

export function taoThanhPhanTrang({ trang, tongTrang, batDau = 0, tongKetQua = 0, kichThuoc = 10, nhan = 'kết quả', khoa = 'default' }) {
  const hienThi = new Set([1, tongTrang, trang - 1, trang, trang + 1].filter((p) => p >= 1 && p <= tongTrang));
  const pages = [...hienThi].sort((a,b) => a-b);
  const buttons = [];
  let truoc = 0;
  for (const p of pages) {
    if (p - truoc > 1) buttons.push('<span class="pg-ellipsis" aria-hidden="true">…</span>');
    buttons.push(`<button type="button" class="pg-number${p === trang ? ' is-active' : ''}" data-trang="${p}" aria-label="Trang ${p}" aria-current="${p === trang ? 'page' : 'false'}">${p}</button>`);
    truoc = p;
  }
  const dau = tongKetQua ? batDau + 1 : 0;
  const cuoi = Math.min(batDau + kichThuoc, tongKetQua);
  return `<nav class="pagination-unified" data-pg-key="${khoa}" data-pg-page="${trang}" aria-label="Phân trang ${nhan}">
    <span class="pg-summary">Hiển thị ${dau}–${cuoi} / ${tongKetQua} ${nhan}</span>
    <div class="pg-controls">
      <button class="pg-step" type="button" data-trang="${trang-1}" ${trang<=1?'disabled':''} aria-label="Trang trước">‹</button>
      <div class="pg-window"><span class="pg-active-pill" aria-hidden="true"></span>${buttons.join('')}</div>
      <button class="pg-step" type="button" data-trang="${trang+1}" ${trang>=tongTrang?'disabled':''} aria-label="Trang sau">›</button>
      <form class="pg-jump-form" data-page-jump-form><label for="pg-jump-${khoa}">Đến trang</label><input id="pg-jump-${khoa}" type="text" inputmode="numeric" pattern="[0-9]*" data-max="${tongTrang}" value="${trang}" data-page-jump aria-label="Nhập số trang"/><span>/ ${tongTrang}</span><button class="pg-go" type="submit">Đi</button></form>
    </div>
    <span class="pg-processing" aria-hidden="true"></span>
  </nav>`;
}

export function ganVienThuoc(goc) {
  goc?.querySelectorAll('.pagination-unified').forEach((nav) => {
    const windowEl = nav.querySelector('.pg-window');
    const pill = nav.querySelector('.pg-active-pill');
    const active = nav.querySelector('.pg-number.is-active');
    if (!windowEl || !pill || !active) return;
    const key = nav.dataset.pgKey || 'default';
    const x = active.offsetLeft;
    const w = active.offsetWidth;
    const old = viTriVienThuoc.get(key);
    windowEl.style.position = 'relative';
    if (old && (old.x !== x || old.w !== w)) {
      pill.style.width = `${old.w}px`;
      pill.style.transform = `translateX(${old.x}px)`;
      pill.getBoundingClientRect();
      requestAnimationFrame(() => {
        pill.classList.add('is-ready');
        pill.style.width = `${w}px`;
        pill.style.transform = `translateX(${x}px)`;
      });
      pill.addEventListener('transitionend', (event) => {
        if (event.propertyName === 'transform') pill.classList.add('is-glow');
      }, { once: true });
    } else {
      pill.style.width = `${w}px`;
      pill.style.transform = `translateX(${x}px)`;
      pill.classList.add('is-ready');
    }
    viTriVienThuoc.set(key, { x, w });
  });
}
