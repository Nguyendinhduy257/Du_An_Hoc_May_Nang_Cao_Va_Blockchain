// Hiệu ứng chuyển động dùng chung: nhấn sâu, gợn sóng, khối hiện dần (nhấc khỏi bục),
// số đếm tăng, thanh tỉ lệ mọc từ 0% và vạch accent trượt theo mục nav đang chọn.

const giamChuyenDong = window.matchMedia('(prefers-reduced-motion: reduce)');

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

function ganVachNav() {
  const nav = document.querySelector('.nav');
  const dangChon = nav ? nav.querySelector('.nav-link.is-active') : null;
  if (!nav || !dangChon || nav.querySelector('.nav-indicator')) return;

  const vach = document.createElement('span');
  vach.className = 'nav-indicator';
  nav.appendChild(vach);

  const datLai = () => {
    vach.style.height = `${Math.max(dangChon.offsetHeight - 16, 12)}px`;
    vach.style.transform = `translateY(${dangChon.offsetTop + 8}px)`;
  };

  datLai();
  window.addEventListener('resize', datLai);
}

export function khoiDongHieuUng(goc) {
  if (!goc) return;

  ganGonSong();
  ganVachNav();

  const quet = () => {
    goc.querySelectorAll('[data-dem-so]').forEach(demSo);
    goc.querySelectorAll('.bar-fill[data-muc]').forEach(mocThanhBar);
    apDungHienDan(goc);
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
