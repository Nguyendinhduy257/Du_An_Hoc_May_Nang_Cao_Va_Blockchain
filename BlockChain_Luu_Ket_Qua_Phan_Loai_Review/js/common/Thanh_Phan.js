// Mảnh giao diện dùng chung cho các trang vai trò: thẻ chỉ số, khung tải, khung lỗi, lưới key/value.
// Chỉ dựng HTML, không gọi API và không giữ trạng thái.

import { bieuTuong } from './Bieu_Tuong.js';
import { thoat, so } from './Dinh_Dang.js';

export function theChiSo({ nhan, giaTri, ghiChu = '', nhanManh = false, tre = 0, chu = '' }) {
  const coChu = chu !== '' && chu !== null && chu !== undefined;
  const noiDung = coChu ? thoat(chu) : so(giaTri);
  const thuocTinh = coChu ? '' : ` data-dem-so="${Number(giaTri) || 0}"`;

  return `
    <article class="stat hien-dan${nhanManh ? ' stat-accent' : ''}" style="--tre:${tre}ms">
      <p class="stat-label">${thoat(nhan)}</p>
      <p class="stat-value"${thuocTinh}>${noiDung}</p>
      ${ghiChu ? `<p class="stat-meta">${thoat(ghiChu)}</p>` : ''}
    </article>`;
}

export function khungDangTai(soThe = 3) {
  return `
    <div class="stack">
      <div class="stat-grid cols-3">
        ${Array.from({ length: soThe }).map(() => `
          <div class="stat">
            <div class="skeleton skeleton-line w-40"></div>
            <div class="skeleton skeleton-line w-70" style="height:26px"></div>
          </div>`).join('')}
      </div>
      <div class="card"><div class="card-body"><div class="skeleton" style="height:180px"></div></div></div>
    </div>`;
}

export function khungLoi({ tieuDe, thongDiep, goiY = '' }) {
  return `
    <div class="card">
      <div class="state state-error">
        <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
        <p class="state-title">${thoat(tieuDe)}</p>
        <p class="state-text">${thoat(thongDiep)}</p>
        ${goiY ? `<p class="state-text">${thoat(goiY)}</p>` : ''}
      </div>
    </div>`;
}

export function theKv(danhSach, cot = 3) {
  return `
    <dl class="kv-${cot}">
      ${danhSach.map((muc) => `
        <div class="kv-cell">
          <dt>${thoat(muc.nhan)}</dt>
          <dd${muc.so ? ' class="num"' : ''}>${muc.html ? muc.html : thoat(muc.giaTri ?? '—')}</dd>
        </div>`).join('')}
    </dl>`;
}

// Khối đầu trang cho các trang chi tiết entry: nền tối 30%, số liệu teal 10%.
export function dauTrangChiTiet({ nhom, tieuDe, moTa, the = [], quayVe }) {
  return `
    <header class="ct-hero hien-dan" style="--tre:0ms">
      <div class="ct-hero-top">
        <p class="ct-eyebrow"><span class="ct-dot"></span>${thoat(nhom)}</p>
        ${quayVe ? `<a class="ct-back" href="${thoat(quayVe.href)}">${bieuTuong('tro_ve', 14)} ${thoat(quayVe.nhan)}</a>` : ''}
      </div>
      <h2 class="ct-title">${thoat(tieuDe)}</h2>
      <p class="ct-sub">${thoat(moTa)}</p>
      ${the.length ? `
        <dl class="ct-metrics">
          ${the.map((muc, chiSo) => `
            <div class="ct-metric${chiSo === 0 ? ' is-accent' : ''}${muc.mo ? ' is-muted' : ''}">
              <dt>${thoat(muc.nhan)}</dt>
              <dd${muc.so ? ' class="num"' : ''}>${muc.html ? muc.html : thoat(muc.giaTri ?? '—')}</dd>
            </div>`).join('')}
        </dl>` : ''}
    </header>`;
}

// Một mục nội dung trong trang chi tiết: dùng lại khung card để không lệch thiết kế.
export function mucChiTiet({ tieuDe, moTa, noiDung, tre = 0, lop = '' }) {
  return `
    <section class="card hien-dan${lop ? ` ${lop}` : ''}" style="--tre:${tre}ms">
      <div class="card-head">
        <div>
          <h2 class="card-title">${thoat(tieuDe)}</h2>
          ${moTa ? `<p class="card-sub">${thoat(moTa)}</p>` : ''}
        </div>
      </div>
      <div class="card-body">${noiDung}</div>
    </section>`;
}

export function phanTram(giaTri, chuSo = 1) {
  const n = Number(giaTri);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('vi-VN', {
    style: 'percent',
    minimumFractionDigits: 0,
    maximumFractionDigits: chuSo,
  }).format(n);
}

export function soLe(giaTri, chuSo = 4) {
  const n = Number(giaTri);
  if (!Number.isFinite(n)) return '—';
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: chuSo,
    maximumFractionDigits: chuSo,
  }).format(n);
}

// Danh sách thanh tỉ lệ dùng chung: mỗi thanh co theo giá trị lớn nhất trong danh sách.
export function thanhTiLe(danhSach) {
  const lonNhat = Math.max(...danhSach.map((muc) => Number(muc.giaTri) || 0), 1);

  return `
    <div class="bars">
      ${danhSach.map((muc, chiSo) => {
        const rong = Math.min(100, Math.max(0, ((Number(muc.giaTri) || 0) / lonNhat) * 100));
        const nhanPhai = muc.nhanPhai !== undefined ? muc.nhanPhai : so(muc.giaTri);
        return `
          <div>
            <div class="bar-top">
              <span class="bar-label">${thoat(muc.nhan)}</span>
              <span class="bar-value">${thoat(nhanPhai)}</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill" data-muc="${rong.toFixed(1)}" style="--tre:${60 + chiSo * 60}ms"></div>
            </div>
          </div>`;
      }).join('')}
    </div>`;
}
