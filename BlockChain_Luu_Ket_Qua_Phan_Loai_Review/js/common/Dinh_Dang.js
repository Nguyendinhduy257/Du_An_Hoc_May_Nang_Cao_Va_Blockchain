// Hàm định dạng dùng chung cho các View: thoát HTML, số, ngày giờ, rút gọn hash.

export function thoat(giaTri) {
  if (giaTri === null || giaTri === undefined) return '';
  return String(giaTri)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function so(giaTri) {
  if (giaTri === null || giaTri === undefined || giaTri === '') return '0';
  const n = Number(giaTri);
  if (!Number.isFinite(n)) return thoat(giaTri);
  return new Intl.NumberFormat('vi-VN').format(n);
}

function doiNgay(giaTri) {
  if (!giaTri) return null;
  const d = new Date(giaTri);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function ngay(giaTri) {
  const d = doiNgay(giaTri);
  if (!d) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

export function thoiDiem(giaTri) {
  const d = doiNgay(giaTri);
  if (!d) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function rutGonHash(giaTri, dau = 10, cuoi = 8) {
  if (!giaTri) return '—';
  const s = String(giaTri);
  if (s.length <= dau + cuoi + 1) return s;
  return `${s.slice(0, dau)}…${s.slice(-cuoi)}`;
}
