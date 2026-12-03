// Bộ icon SVG dùng chung: trả về chuỗi <svg> theo tên, không phụ thuộc thư viện ngoài.

const DUONG_VE = {
  tong_quan: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  bo_suu_tap: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  tap_du_lieu: '<ellipse cx="12" cy="5.5" rx="7.5" ry="2.5"/><path d="M4.5 5.5v13c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5v-13"/><path d="M4.5 12c0 1.4 3.4 2.5 7.5 2.5s7.5-1.1 7.5-2.5"/>',
  ket_qua: '<path d="M3 12h3.5l2.5-7 4 14 2.5-7H21"/>',
  nguon_goc: '<path d="M3.2 12a8.8 8.8 0 1 0 2.6-6.2"/><path d="M3 4.5V9h4.5"/><path d="M12 8v4.5l3 1.8"/>',
  xac_minh: '<path d="M12 3 5 6v5.6c0 4.3 2.9 7.4 7 8.9 4.1-1.5 7-4.6 7-8.9V6l-7-3Z"/><path d="m9.4 12 1.9 1.9L15 10"/>',
  lam_moi: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v6h-6"/>',
  chuong: '<path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2a2 2 0 0 1-.6 1.4L4 17h5"/><path d="M9 17a3 3 0 0 0 6 0"/>',
  luu: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><path d="M17 21v-8H7v8M7 3v5h8"/>',
  them: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  sua: '<path d="M4 20h4l10.5-10.5a1.8 1.8 0 0 0 0-2.5L16 4.5a1.8 1.8 0 0 0-2.5 0L3 15v5Z"/><path d="M12.5 6 18 11.5"/>',
  xoa: '<path d="M4 7h16"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M6 7l1 12.1A2 2 0 0 0 9 21h6a2 2 0 0 0 2-1.9L18 7"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
  sao_chep: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M6.5 15H5.5A1.5 1.5 0 0 1 4 13.5v-8A1.5 1.5 0 0 1 5.5 4h8A1.5 1.5 0 0 1 15 5.5v1"/>',
  tai_len: '<path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
  tai_xuong: '<path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
  menu: '<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>',
  chevron_phai: '<path d="m9 6 6 6-6 6"/>',
  dong: '<path d="M6 6l12 12"/><path d="M18 6 6 18"/>',
  trong: '<path d="M3.5 12h4.5l1.5 3h5l1.5-3h4.5"/><path d="M5.5 4.5h13l2.5 7V17a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2v-5.5l2.5-7Z"/>',
  canh_bao: '<path d="M12 4.5 3 20h18L12 4.5Z"/><path d="M12 10.5V14"/><path d="M12 17.2h.01"/>',
  tim_kiem: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  lien_ket: '<path d="M10.5 13.5a4.5 4.5 0 0 0 6.4 0l2-2a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M13.5 10.5a4.5 4.5 0 0 0-6.4 0l-2 2a4.5 4.5 0 0 0 6.4 6.4l1-1"/>',
  mo_lo: '<path d="m9.5 6 6 6-6 6"/>',
  chu_so_huu: '<circle cx="7.5" cy="15.5" r="3.5"/><path d="m10 13 8-8"/><path d="m15 6 3 3"/>',
  kiem_toan: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4.5V3h6v1.5"/><path d="m9 12 1.8 1.8L14 10.5"/>',
  cau_hinh: '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"/><path d="M4.5 12H3m18 0h-1.5M12 4.5V3m0 18v-1.5M6.7 6.7 5.6 5.6m12.8 12.8-1.1-1.1M17.3 6.7l1.1-1.1M5.6 18.4l1.1-1.1"/>',
  tro_ve: '<path d="M19 12H5m7 0 7-7m-7 7 7 7"/>',
};

export function bieuTuong(ten, co = 18, lop = '') {
  const ve = DUONG_VE[ten];
  if (!ve) return '';
  const lopSvg = lop ? ` class="${lop}"` : '';
  return `<svg${lopSvg} width="${co}" height="${co}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ve}</svg>`;
}
