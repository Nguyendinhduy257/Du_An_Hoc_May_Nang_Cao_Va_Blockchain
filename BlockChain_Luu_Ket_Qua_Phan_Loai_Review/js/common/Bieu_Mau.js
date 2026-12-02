export function xoaLoiTruong(bieuMau) {
  if (!bieuMau) return;
  bieuMau.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid', 'truong-rung'));
}

export function baoLoiTruong(truong) {
  if (!truong) return;
  truong.classList.add('is-invalid');
  truong.classList.remove('truong-rung');
  // Reflow để animation rung chạy lại khi người dùng bấm submit nhiều lần.
  void truong.offsetWidth; // eslint-disable-line no-unused-expressions
  truong.classList.add('truong-rung');
  try {
    truong.focus({ preventScroll: false });
    truong.scrollIntoView({ block: 'center', behavior: 'smooth' });
  } catch (_e) {
    truong.focus();
  }
}

export function hienLoiBieuMau(tenBieuMau, thongDiep, truongIds = []) {
  const bieuMau = document.querySelector(`[data-bieu-mau="${tenBieuMau}"]`);
  const oLoi = document.querySelector(`[data-loi="${tenBieuMau}"]`);
  if (bieuMau) xoaLoiTruong(bieuMau);

  if (oLoi) {
    oLoi.textContent = thongDiep || '';
    oLoi.hidden = !thongDiep;
  }

  if (!thongDiep || !bieuMau) return;

  let truongs = truongIds
    .map((id) => bieuMau.querySelector(`#${id}`) || bieuMau.querySelector(`[name="${id}"]`))
    .filter(Boolean);

  if (truongs.length === 0) {
    truongs = Array.from(bieuMau.querySelectorAll('input, select, textarea')).filter((el) => {
      if (el.disabled || el.type === 'hidden') return false;
      if (el.required) return !String(el.value || '').trim();
      return false;
    });
  }

  if (truongs.length === 0) {
    const first = bieuMau.querySelector('input:not([type="hidden"]), select, textarea');
    if (first) truongs = [first];
  }

  truongs.forEach((el, idx) => {
    el.classList.add('is-invalid');
    if (idx === 0) baoLoiTruong(el);
  });
}

export function ganXoaLoiKhiNhap(goc = document) {
  goc.addEventListener('input', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    if (el.classList.contains('is-invalid')) el.classList.remove('is-invalid', 'truong-rung');
  });
  goc.addEventListener('change', (e) => {
    const el = e.target;
    if (!(el instanceof HTMLElement)) return;
    if (el.classList.contains('is-invalid')) el.classList.remove('is-invalid', 'truong-rung');
  });
}
