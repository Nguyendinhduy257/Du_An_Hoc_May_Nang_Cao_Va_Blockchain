// Quản lý phiên đăng nhập dùng chung cho toàn bộ giao diện Blockchain & 5 vai trò.
// Dùng chung localStorage['marketplace_token'] với Sàn mua hàng và Admin_Controller.

const TOKEN_KEY = 'marketplace_token';
const AUTH_API_BASE = '/api/marketplace/auth';
const STYLE_ID = 'trustreview-auth-shell-style';

export const TAI_KHOAN_MAU = {
  admin: {
    role: 'admin',
    uiRole: 'admin',
    ten: 'Quản trị sàn (Admin)',
    tenNgan: 'Admin',
    moTa: 'Quét ML, duyệt nhãn phân loại, xử lý khiếu nại & truy vấn nguồn gốc',
    email: 'admin@marketplace.local',
    password: 'Admin@123',
    mau: '#0f766e',
    quyen: ['Quét ML', 'Duyệt tag', 'Ký biểu quyết'],
  },
  owner: {
    role: 'owner',
    uiRole: 'owner',
    ten: 'Chủ sở hữu (Owner)',
    tenNgan: 'Owner',
    moTa: 'Cấu hình hệ thống, quản lý phiên bản & trạng thái triển khai',
    email: 'owner@marketplace.local',
    password: 'Owner@123',
    mau: '#1d4ed8',
    quyen: ['Cấu hình', 'Triển khai', 'Ký biểu quyết'],
  },
  auditor: {
    role: 'auditor',
    uiRole: 'auditor',
    ten: 'Kiểm toán viên (Auditor)',
    tenNgan: 'Auditor',
    moTa: 'Kiểm toán chuỗi dữ liệu, đối chiếu Merkle Proof & lịch sử Provenance',
    email: 'auditor@marketplace.local',
    password: 'Auditor@123',
    mau: '#b45309',
    quyen: ['Kiểm toán chuỗi', 'Đối chiếu Proof', 'Ký biểu quyết'],
  },
  verifier: {
    role: 'verifier',
    uiRole: 'verifier',
    ten: 'Người xác thực (Verifier)',
    tenNgan: 'Verifier',
    moTa: 'Xác minh độc lập kết quả ML và chi tiết từng bản ghi',
    email: 'verifier@marketplace.local',
    password: 'Verifier@123',
    mau: '#0369a1',
    quyen: ['Xác minh ML', 'Tra cứu Entry', 'Ký biểu quyết'],
  },
  customer: {
    role: 'customer',
    uiRole: 'shopper',
    ten: 'Khách hàng (Shopper)',
    tenNgan: 'Shopper',
    moTa: 'Mua hàng giả lập, gửi đánh giá & theo dõi đơn hàng',
    email: 'khachhang@marketplace.local',
    password: 'KhachHang@123',
    mau: '#be123c',
    quyen: ['Mua hàng', 'Viết review', 'Khiếu nại'],
  },
};

const THU_TU_ROLE = ['admin', 'owner', 'auditor', 'verifier', 'customer'];

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function rutGonVi(wallet) {
  const s = String(wallet || '').trim();
  if (!s) return '—';
  if (s.length <= 16) return s;
  return `${s.slice(0, 8)}…${s.slice(-6)}`;
}

function chuanHoaRole(role) {
  const raw = String(role || '').toLowerCase();
  if (raw === 'shopper') return 'customer';
  return TAI_KHOAN_MAU[raw] ? raw : '';
}

function duongDanTrangRole(role, basePrefix = '') {
  const key = chuanHoaRole(role);
  const info = TAI_KHOAN_MAU[key];
  if (!info) return `${basePrefix}Trang_Chinh.html`;
  return `${basePrefix}roles/${info.uiRole}/index.html`;
}

function iconNguoiDung(size = 16) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4"></circle>
      <path d="M4 20c1.5-3.8 4.5-5.5 8-5.5s6.5 1.7 8 5.5"></path>
    </svg>`;
}

function iconEmail(size = 15) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2"></rect>
      <path d="m3 7 9 6 9-6"></path>
    </svg>`;
}

function iconKhoa(size = 15) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2"></rect>
      <path d="M8 11V7a4 4 0 0 1 8 0v4"></path>
    </svg>`;
}

function iconMat(mo = false) {
  return mo
    ? `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 20C5 20 1 12 1 12a21.8 21.8 0 0 1 5.06-6.94"></path><path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-3.17 4.91"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>`
    : `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
}

function iconMuiTen(size = 12) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="m6 9 6 6 6-6"></path>
    </svg>`;
}

function iconKhienKhoa(size = 24) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3 5 6v6c0 4.6 3 8.1 7 9 4-.9 7-4.4 7-9V6l-7-3z"></path>
      <rect x="9" y="11" width="6" height="4.5" rx="1"></rect>
      <path d="M10.5 11V9.5a1.5 1.5 0 0 1 3 0V11"></path>
    </svg>`;
}

function iconOKhoaNho(size = 12) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2"></rect>
      <path d="M8 11V8a4 4 0 0 1 8 0v3"></path>
    </svg>`;
}

function iconKhienKiemToan(size = 15) {
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor"
         stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 3 5 6v6c0 4.6 3 8.1 7 9 4-.9 7-4.4 7-9V6l-7-3z"></path>
      <path d="m9.5 12 1.8 1.8 3.4-3.6"></path>
    </svg>`;
}

function damBaoCss() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .tr-auth-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
    }
    .tr-auth-pill {
      display: inline-flex;
      align-items: center;
      gap: 7px;
      padding: 6px 11px;
      border-radius: 999px;
      border: 1px solid var(--line, #cbd5e1);
      background: var(--surface, #ffffff);
      color: var(--ink, #0f172a);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .tr-auth-pill:hover {
      border-color: var(--accent, #0f766e);
    }
    .tr-auth-pill__avatar {
      width: 22px;
      height: 22px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: color-mix(in srgb, var(--accent, #0f766e) 14%, transparent);
      color: var(--accent, #0f766e);
      flex-shrink: 0;
    }
    .tr-auth-pill__role {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 2px 6px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--accent, #0f766e) 14%, transparent);
      color: var(--accent, #0f766e);
    }
    .tr-auth-pill__name {
      max-width: 112px;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .tr-auth-menu {
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      width: 292px;
      max-width: calc(100vw - 24px);
      background: var(--surface, #ffffff);
      color: var(--ink, #0f172a);
      border: 1px solid var(--line, #cbd5e1);
      border-radius: 14px;
      box-shadow: 0 18px 40px rgba(15, 23, 42, 0.22);
      z-index: 1200;
      overflow: hidden;
    }
    .tr-auth-menu[hidden] {
      display: none !important;
    }
    .tr-auth-menu__head {
      padding: 12px 14px;
      border-bottom: 1px solid var(--line, #e2e8f0);
      background: var(--surface-soft, #f8fafc);
    }
    .tr-auth-menu__name {
      font-size: 13.5px;
      font-weight: 700;
      margin: 0 0 2px;
      color: var(--ink, #0f172a);
    }
    .tr-auth-menu__meta {
      font-size: 11.5px;
      color: var(--muted, #64748b);
      margin: 0;
      word-break: break-all;
    }
    .tr-auth-menu__wallet {
      margin-top: 6px;
      font-family: var(--font-mono, monospace);
      font-size: 11px;
      color: var(--muted, #64748b);
      background: var(--surface, #ffffff);
      border: 1px solid var(--line, #e2e8f0);
      border-radius: 6px;
      padding: 3px 7px;
      display: inline-block;
    }
    .tr-auth-menu__section {
      padding: 10px 12px;
      border-bottom: 1px solid var(--line, #e2e8f0);
    }
    .tr-auth-menu__label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted, #64748b);
      margin: 0 0 8px;
    }
    .tr-auth-role-list {
      display: grid;
      grid-template-columns: 1fr;
      gap: 5px;
    }
    .tr-auth-role-btn {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      width: 100%;
      padding: 7px 10px;
      border-radius: 9px;
      border: 1px solid var(--line, #e2e8f0);
      background: var(--surface, #ffffff);
      color: var(--ink, #0f172a);
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    .tr-auth-role-btn:hover {
      border-color: var(--accent, #0f766e);
      background: var(--surface-soft, #f8fafc);
    }
    .tr-auth-role-btn.is-current {
      border-color: var(--accent, #0f766e);
      background: color-mix(in srgb, var(--accent, #0f766e) 11%, var(--surface, #ffffff));
    }
    .tr-auth-role-btn__tag {
      font-size: 10.5px;
      color: var(--muted, #64748b);
      font-weight: 500;
    }
    .tr-auth-menu__foot {
      padding: 10px 12px;
      display: flex;
      gap: 8px;
    }
    .tr-auth-logout-btn {
      width: 100%;
      padding: 8px 10px;
      border-radius: 9px;
      border: 1px solid color-mix(in srgb, var(--danger, #b91c1c) 35%, var(--line, #e2e8f0));
      background: color-mix(in srgb, var(--danger, #b91c1c) 9%, var(--surface, #ffffff));
      color: var(--danger, #b91c1c);
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .tr-auth-logout-btn:hover {
      background: color-mix(in srgb, var(--danger, #b91c1c) 15%, var(--surface, #ffffff));
    }

    /* Cổng đăng nhập theo vai trò (Role Login Gate - Security Console) */
    @keyframes trAuthPop {
      from { opacity: 0; transform: translateY(10px) scale(0.975); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }
    .tr-auth-gate {
      position: fixed;
      inset: 0;
      z-index: 1400;
      background: radial-gradient(circle at 20% 15%, rgba(15, 118, 110, 0.24), rgba(15, 23, 42, 0.72) 60%);
      backdrop-filter: blur(8px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }
    .tr-auth-gate[hidden] {
      display: none !important;
    }
    .tr-auth-card {
      --role-accent: #0f766e;
      width: 100%;
      max-width: 468px;
      background: var(--surface, #ffffff);
      color: var(--ink, #0f172a);
      border: 1px solid color-mix(in srgb, var(--role-accent) 26%, var(--line, #cbd5e1));
      border-radius: 22px;
      box-shadow: 0 28px 70px rgba(15, 23, 42, 0.36), 0 0 0 1px rgba(255, 255, 255, 0.08) inset;
      overflow: visible;
      animation: trAuthPop 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .tr-auth-card__banner {
      position: relative;
      padding: 16px 20px 52px;
      border-radius: 21px 21px 0 0;
      background:
        radial-gradient(circle at 85% 20%, rgba(255, 255, 255, 0.16), transparent 55%),
        linear-gradient(135deg, color-mix(in srgb, var(--role-accent) 92%, #0f172a) 0%, #0f172a 100%);
      color: #ffffff;
    }
    .tr-auth-card__top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
    }
    .tr-auth-drop {
      position: relative;
      display: inline-flex;
      align-items: center;
      z-index: 20;
    }
    .tr-auth-drop-trigger {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: rgba(255, 255, 255, 0.13);
      border: 1px solid rgba(255, 255, 255, 0.28);
      border-radius: 999px;
      padding: 6px 12px;
      color: #ffffff;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      backdrop-filter: blur(8px);
      transition: background 0.15s ease, border-color 0.15s ease;
      max-width: 240px;
    }
    .tr-auth-drop-trigger:hover,
    .tr-auth-drop-trigger[aria-expanded="true"] {
      background: rgba(255, 255, 255, 0.22);
      border-color: rgba(255, 255, 255, 0.55);
    }
    .tr-auth-drop-trigger__label {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .tr-auth-select-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--role-accent) 55%, #ffffff);
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--role-accent) 45%, rgba(255, 255, 255, 0.25));
      flex-shrink: 0;
    }
    .tr-auth-drop-caret {
      display: inline-flex;
      color: rgba(255, 255, 255, 0.9);
      transition: transform 0.16s ease;
      flex-shrink: 0;
    }
    .tr-auth-drop-trigger[aria-expanded="true"] .tr-auth-drop-caret {
      transform: rotate(180deg);
    }
    .tr-auth-drop-menu {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      width: 268px;
      max-width: calc(100vw - 48px);
      padding: 6px;
      border-radius: 14px;
      background: linear-gradient(160deg, color-mix(in srgb, var(--role-accent) 26%, #0f172a) 0%, #0b1324 100%);
      border: 1px solid rgba(255, 255, 255, 0.18);
      box-shadow: 0 20px 44px rgba(2, 6, 23, 0.55);
      backdrop-filter: blur(14px);
      display: grid;
      gap: 4px;
      z-index: 30;
    }
    .tr-auth-drop-menu[hidden] {
      display: none !important;
    }
    .tr-auth-drop-opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      width: 100%;
      padding: 8px 10px;
      border-radius: 10px;
      border: 1px solid transparent;
      background: transparent;
      color: rgba(248, 250, 252, 0.92);
      font-size: 12.5px;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
      transition: background 0.14s ease, border-color 0.14s ease;
    }
    .tr-auth-drop-opt:hover {
      background: rgba(255, 255, 255, 0.1);
      border-color: rgba(255, 255, 255, 0.14);
    }
    .tr-auth-drop-opt.is-selected {
      background: rgba(255, 255, 255, 0.16);
      border-color: color-mix(in srgb, var(--role-accent) 55%, #ffffff);
      color: #ffffff;
    }
    .tr-auth-drop-opt__left {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .tr-auth-drop-opt__dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      flex-shrink: 0;
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.22);
    }
    .tr-auth-drop-opt__check {
      font-size: 12px;
      color: color-mix(in srgb, var(--role-accent) 50%, #ffffff);
      font-weight: 800;
      flex-shrink: 0;
    }
    @media (max-width: 520px) {
      .tr-auth-gate { padding: 12px; }
      .tr-auth-card__banner { padding: 14px 14px 48px; }
      .tr-auth-card__body { padding: 0 18px 20px; }
      .tr-auth-drop-trigger { max-width: 195px; font-size: 12px; }
    }
    .tr-auth-card__back {
      font-size: 12px;
      font-weight: 600;
      color: rgba(255, 255, 255, 0.88);
      text-decoration: none;
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.2);
      background: rgba(255, 255, 255, 0.08);
      white-space: nowrap;
      cursor: pointer;
      transition: background 0.15s ease;
    }
    .tr-auth-card__back:hover {
      background: rgba(255, 255, 255, 0.18);
      color: #ffffff;
    }
    .tr-auth-card__body {
      padding: 0 26px 26px;
    }
    .tr-auth-card__hero {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      margin-top: -36px;
      margin-bottom: 18px;
      position: relative;
      z-index: 2;
    }
    .tr-auth-card__icon {
      width: 72px;
      height: 72px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--surface, #ffffff);
      color: var(--role-accent);
      border: 4px solid var(--surface, #ffffff);
      box-shadow:
        0 10px 24px rgba(15, 23, 42, 0.18),
        0 0 0 2px color-mix(in srgb, var(--role-accent) 32%, transparent) inset;
      margin-bottom: 10px;
    }
    .tr-auth-card__eyebrow {
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--role-accent);
      margin: 0 0 4px;
    }
    .tr-auth-card__title {
      margin: 0;
      font-size: 20px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink, #0f172a);
    }
    .tr-auth-card__desc {
      margin: 5px 0 0;
      font-size: 12.5px;
      color: var(--muted, #64748b);
      line-height: 1.45;
      max-width: 360px;
    }
    .tr-auth-card__chips {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 6px;
      margin-top: 10px;
    }
    .tr-auth-card__chip {
      font-size: 11px;
      font-weight: 700;
      padding: 3px 9px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--role-accent) 11%, var(--surface-soft, #f8fafc));
      color: var(--role-accent);
      border: 1px solid color-mix(in srgb, var(--role-accent) 22%, transparent);
    }
    .tr-auth-card__notice {
      margin: 0 0 14px;
      padding: 9px 12px;
      border-radius: 10px;
      font-size: 12px;
      line-height: 1.45;
      background: color-mix(in srgb, var(--warn, #b45309) 12%, var(--surface, #ffffff));
      border: 1px solid color-mix(in srgb, var(--warn, #b45309) 32%, transparent);
      color: var(--ink, #0f172a);
    }
    .tr-auth-form {
      display: grid;
      gap: 13px;
    }
    .tr-auth-field {
      display: grid;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 700;
      color: var(--ink, #0f172a);
    }
    .tr-auth-input-box {
      position: relative;
      display: flex;
      align-items: center;
    }
    .tr-auth-input-icon {
      position: absolute;
      left: 12px;
      display: inline-flex;
      color: var(--muted, #64748b);
      pointer-events: none;
    }
    .tr-auth-input-box input {
      width: 100%;
      box-sizing: border-box;
      padding: 10px 38px 10px 37px;
      border-radius: 12px;
      border: 1.5px solid var(--line, #cbd5e1);
      background: var(--surface-soft, #f8fafc);
      color: var(--ink, #0f172a);
      font-size: 13.5px;
      font-weight: 500;
      transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
    }
    .tr-auth-input-box input:focus {
      outline: none;
      background: var(--surface, #ffffff);
      border-color: var(--role-accent);
      box-shadow: 0 0 0 4px color-mix(in srgb, var(--role-accent) 16%, transparent);
    }
    .tr-auth-eye-btn {
      position: absolute;
      right: 8px;
      border: none;
      background: transparent;
      color: var(--muted, #64748b);
      padding: 5px;
      border-radius: 8px;
      display: inline-flex;
      cursor: pointer;
    }
    .tr-auth-eye-btn:hover {
      color: var(--ink, #0f172a);
      background: color-mix(in srgb, var(--ink, #0f172a) 6%, transparent);
    }
    .tr-auth-error {
      min-height: 16px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--danger, #b91c1c);
    }
    .tr-auth-submit {
      width: 100%;
      padding: 11px 16px;
      border-radius: 12px;
      border: none;
      background: linear-gradient(135deg, var(--role-accent) 0%, color-mix(in srgb, var(--role-accent) 76%, #0f172a) 100%);
      color: #ffffff;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
      box-shadow: 0 10px 22px color-mix(in srgb, var(--role-accent) 30%, transparent);
      transition: transform 0.14s ease, filter 0.14s ease, box-shadow 0.14s ease;
    }
    .tr-auth-submit:hover:not(:disabled) {
      filter: brightness(1.06);
      transform: translateY(-1px);
      box-shadow: 0 14px 26px color-mix(in srgb, var(--role-accent) 38%, transparent);
    }
    .tr-auth-submit:disabled {
      opacity: 0.65;
      cursor: not-allowed;
    }

    /* Lá chắn chống lấn quyền (RBAC Guard · Separation of Duties) */
    .tr-rbac-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 9px 28px;
      background: color-mix(in srgb, var(--strip-accent, #b45309) 8%, var(--surface, #ffffff));
      border-bottom: 1px solid color-mix(in srgb, var(--strip-accent, #b45309) 26%, var(--line, #e2e8f0));
      color: var(--ink, #0f172a);
      font-size: 12.5px;
    }
    .tr-rbac-strip[hidden] {
      display: none !important;
    }
    .tr-rbac-strip__main {
      display: inline-flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
      flex-wrap: wrap;
    }
    .tr-rbac-strip__icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 24px;
      height: 24px;
      border-radius: 7px;
      background: color-mix(in srgb, var(--strip-accent, #b45309) 14%, var(--surface, #ffffff));
      color: var(--strip-accent, #b45309);
      flex-shrink: 0;
    }
    .tr-rbac-strip__badge {
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      padding: 2px 8px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--strip-accent, #b45309) 14%, var(--surface, #ffffff));
      color: var(--strip-accent, #b45309);
      border: 1px solid color-mix(in srgb, var(--strip-accent, #b45309) 28%, transparent);
    }
    .tr-rbac-strip__text {
      color: var(--muted, #475569);
      font-weight: 500;
    }
    .tr-rbac-strip__btn {
      padding: 5px 11px;
      border-radius: 8px;
      border: 1px solid color-mix(in srgb, var(--strip-accent, #b45309) 36%, var(--line, #cbd5e1));
      background: var(--surface, #ffffff);
      color: var(--strip-accent, #b45309);
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.14s ease, border-color 0.14s ease;
    }
    .tr-rbac-strip__btn:hover {
      background: color-mix(in srgb, var(--strip-accent, #b45309) 10%, var(--surface, #ffffff));
      border-color: var(--strip-accent, #b45309);
    }
    .tr-rbac-locked {
      position: relative;
      border-style: dashed !important;
      opacity: 0.82;
      cursor: not-allowed !important;
    }
    .tr-rbac-locked:hover {
      opacity: 1;
      border-color: var(--danger, #b91c1c) !important;
    }
    .tr-rbac-lock-tag {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
      margin-left: 5px;
      border-radius: 5px;
      background: color-mix(in srgb, var(--danger, #b91c1c) 12%, transparent);
      color: var(--danger, #b91c1c);
      flex-shrink: 0;
      vertical-align: middle;
    }
    .tr-rbac-modal-card {
      width: 100%;
      max-width: 492px;
      background: var(--surface, #ffffff);
      color: var(--ink, #0f172a);
      border: 1px solid color-mix(in srgb, #b91c1c 34%, var(--line, #cbd5e1));
      border-radius: 20px;
      box-shadow: 0 28px 70px rgba(15, 23, 42, 0.36);
      overflow: hidden;
      animation: trAuthPop 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .tr-rbac-modal__head {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 20px 22px 18px;
      background: linear-gradient(135deg, #7f1d1d 0%, #1e1b24 100%);
      color: #ffffff;
    }
    .tr-rbac-modal__icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: rgba(255, 255, 255, 0.12);
      border: 1px solid rgba(255, 255, 255, 0.24);
      color: #fecaca;
      flex-shrink: 0;
    }
    .tr-rbac-modal__eyebrow {
      margin: 0 0 3px;
      font-size: 10.5px;
      font-weight: 800;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: #fca5a5;
    }
    .tr-rbac-modal__title {
      margin: 0;
      font-size: 17.5px;
      font-weight: 800;
      color: #ffffff;
      line-height: 1.3;
    }
    .tr-rbac-modal__body {
      padding: 18px 22px 22px;
      display: grid;
      gap: 14px;
    }
    .tr-rbac-modal__desc {
      margin: 0;
      font-size: 13px;
      line-height: 1.5;
      color: var(--muted, #475569);
    }
    .tr-rbac-compare {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    .tr-rbac-box {
      padding: 11px 12px;
      border-radius: 12px;
      background: var(--surface-soft, #f8fafc);
      border: 1px solid var(--line, #e2e8f0);
      display: grid;
      gap: 5px;
    }
    .tr-rbac-box__label {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted, #64748b);
    }
    .tr-rbac-box__val {
      font-size: 13px;
      font-weight: 700;
      color: var(--ink, #0f172a);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    .tr-rbac-role-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 700;
      border: 1px solid var(--line, #cbd5e1);
      background: var(--surface, #ffffff);
      color: var(--ink, #0f172a);
    }
    .tr-rbac-audit-note {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 9px 12px;
      border-radius: 10px;
      background: color-mix(in srgb, #b91c1c 8%, var(--surface, #ffffff));
      border: 1px solid color-mix(in srgb, #b91c1c 24%, var(--line, #e2e8f0));
      font-size: 12px;
      font-weight: 600;
      color: var(--danger, #991b1b);
    }
    .tr-rbac-modal__foot {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 10px;
      padding-top: 4px;
    }
    @media (max-width: 760px) {
      .tr-rbac-strip { padding: 8px 14px; }
      .tr-rbac-compare { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(style);
}

export function layTokenPhien() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch (_err) {
    return '';
  }
}

export async function layPhienHienTai() {
  const token = layTokenPhien();
  if (!token) return null;
  try {
    const res = await fetch(`${AUTH_API_BASE}/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      if (res.status === 401) localStorage.removeItem(TOKEN_KEY);
      return null;
    }
    const data = await res.json();
    return data?.user || null;
  } catch (_err) {
    return null;
  }
}

export async function dangNhapTaiKhoan(email, password) {
  const res = await fetch(`${AUTH_API_BASE}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: String(email || '').trim(),
      password: String(password || ''),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Đăng nhập thất bại. Vui lòng kiểm tra email và mật khẩu.');
  }
  if (data?.token) {
    localStorage.setItem(TOKEN_KEY, data.token);
  }
  const user = data?.user || null;
  window.dispatchEvent(new CustomEvent('trustreview-auth-changed', { detail: { user } }));
  return user;
}

export async function dangXuatTaiKhoan() {
  const token = layTokenPhien();
  if (token) {
    await fetch(`${AUTH_API_BASE}/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }
  localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new CustomEvent('trustreview-auth-changed', { detail: { user: null } }));
}

function renderRoleMenuItems(selectedRole) {
  return THU_TU_ROLE.map((key) => {
    const item = TAI_KHOAN_MAU[key];
    const isSel = key === selectedRole;
    return `
      <button type="button" role="option" aria-selected="${isSel ? 'true' : 'false'}"
              class="tr-auth-drop-opt${isSel ? ' is-selected' : ''}" data-auth-pick-role="${key}">
        <span class="tr-auth-drop-opt__left">
          <span class="tr-auth-drop-opt__dot" style="background:${item.mau}"></span>
          <span>${escapeHtml(item.ten)}</span>
        </span>
        ${isSel ? '<span class="tr-auth-drop-opt__check">✓</span>' : ''}
      </button>`;
  }).join('');
}

function renderRoleChips(preset) {
  return (preset.quyen || []).map((label) => `<span class="tr-auth-card__chip">${escapeHtml(label)}</span>`).join('');
}

export function moCongDangNhapVaiTro({
  roleYeuCau = 'admin',
  basePrefix = '',
  currentUser = null,
  allowClose = false,
  requireExactRole = true,
} = {}) {
  damBaoCss();
  const normalizedRequired = chuanHoaRole(roleYeuCau) || 'admin';
  const existing = document.getElementById('tr-role-auth-gate');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'tr-role-auth-gate';
  overlay.className = 'tr-auth-gate';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Đăng nhập vai trò TrustReview');

  const preset = TAI_KHOAN_MAU[normalizedRequired];
  const mismatchNotice = currentUser && currentUser.role !== normalizedRequired
    ? `<p class="tr-auth-card__notice">Phiên hiện tại đang là <strong>${escapeHtml(TAI_KHOAN_MAU[currentUser.role]?.ten || currentUser.role)}</strong> (${escapeHtml(currentUser.email)}). Chọn và đăng nhập tài khoản <strong>${escapeHtml(preset.tenNgan)}</strong> để vào khu vực này.</p>`
    : '';

  overlay.innerHTML = `
    <div class="tr-auth-card" data-auth-card style="--role-accent:${preset.mau}">
      <div class="tr-auth-card__banner">
        <div class="tr-auth-card__top">
          <div class="tr-auth-drop" data-auth-drop>
            <button type="button" class="tr-auth-drop-trigger" data-auth-drop-toggle
                    aria-haspopup="listbox" aria-expanded="false" aria-label="Chọn nhanh vai trò đăng nhập">
              <span class="tr-auth-select-dot" aria-hidden="true"></span>
              <span class="tr-auth-drop-trigger__label" data-auth-drop-label>${escapeHtml(preset.ten)}</span>
              <span class="tr-auth-drop-caret">${iconMuiTen(13)}</span>
            </button>
            <div class="tr-auth-drop-menu" role="listbox" data-auth-drop-menu hidden>
              ${renderRoleMenuItems(normalizedRequired)}
            </div>
          </div>
          ${allowClose
            ? '<button type="button" class="tr-auth-card__back" data-auth-close>Đóng ✕</button>'
            : `<a class="tr-auth-card__back" href="${basePrefix}Trang_Chinh.html">← Về Tổng quan</a>`}
        </div>
      </div>
      <div class="tr-auth-card__body">
        <div class="tr-auth-card__hero">
          <div class="tr-auth-card__icon">${iconNguoiDung(32)}</div>
          <p class="tr-auth-card__eyebrow" data-auth-eyebrow>TRUSTREVIEW · ${escapeHtml(preset.tenNgan.toUpperCase())}</p>
          <h2 class="tr-auth-card__title" data-auth-title>Đăng nhập</h2>
          <p class="tr-auth-card__desc" data-auth-desc>${escapeHtml(preset.moTa)}</p>
          <div class="tr-auth-card__chips" data-auth-chips>${renderRoleChips(preset)}</div>
        </div>
        ${mismatchNotice}
        <form class="tr-auth-form" data-auth-gate-form>
          <label class="tr-auth-field">
            <span>Email tài khoản</span>
            <div class="tr-auth-input-box">
              <span class="tr-auth-input-icon">${iconEmail(15)}</span>
              <input type="email" name="email" value="${escapeHtml(preset.email)}" required autocomplete="username" />
            </div>
          </label>
          <label class="tr-auth-field">
            <span>Mật khẩu</span>
            <div class="tr-auth-input-box">
              <span class="tr-auth-input-icon">${iconKhoa(15)}</span>
              <input type="password" name="password" value="${escapeHtml(preset.password)}" required autocomplete="current-password" />
              <button type="button" class="tr-auth-eye-btn" data-auth-toggle-pwd aria-label="Hiện hoặc ẩn mật khẩu">${iconMat(false)}</button>
            </div>
          </label>
          <div class="tr-auth-error" data-auth-error></div>
          <button type="submit" class="tr-auth-submit" data-auth-submit>Đăng nhập →</button>
        </form>
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  const cardEl = overlay.querySelector('[data-auth-card]');
  const dropWrap = overlay.querySelector('[data-auth-drop]');
  const dropToggle = overlay.querySelector('[data-auth-drop-toggle]');
  const dropLabel = overlay.querySelector('[data-auth-drop-label]');
  const dropMenu = overlay.querySelector('[data-auth-drop-menu]');
  const eyebrowEl = overlay.querySelector('[data-auth-eyebrow]');
  const descEl = overlay.querySelector('[data-auth-desc]');
  const chipsEl = overlay.querySelector('[data-auth-chips]');
  const formEl = overlay.querySelector('[data-auth-gate-form]');
  const errEl = overlay.querySelector('[data-auth-error]');
  const submitEl = overlay.querySelector('[data-auth-submit]');
  const eyeBtn = overlay.querySelector('[data-auth-toggle-pwd]');

  const dongDrop = () => {
    if (!dropMenu || !dropToggle) return;
    dropMenu.hidden = true;
    dropToggle.setAttribute('aria-expanded', 'false');
  };

  dropToggle?.addEventListener('click', (event) => {
    event.stopPropagation();
    const opening = dropMenu.hidden;
    dropMenu.hidden = !opening;
    dropToggle.setAttribute('aria-expanded', String(opening));
  });

  dropMenu?.addEventListener('click', (event) => {
    const opt = event.target.closest('[data-auth-pick-role]');
    if (!opt) return;
    const roleKey = opt.dataset.authPickRole;
    const picked = TAI_KHOAN_MAU[roleKey] || preset;
    if (cardEl) cardEl.style.setProperty('--role-accent', picked.mau);
    if (dropLabel) dropLabel.textContent = picked.ten;
    if (eyebrowEl) eyebrowEl.textContent = `TRUSTREVIEW · ${picked.tenNgan.toUpperCase()}`;
    if (descEl) descEl.textContent = picked.moTa;
    if (chipsEl) chipsEl.innerHTML = renderRoleChips(picked);
    dropMenu.innerHTML = renderRoleMenuItems(roleKey);
    if (formEl) {
      formEl.elements.email.value = picked.email;
      formEl.elements.password.value = picked.password;
    }
    if (errEl) errEl.textContent = '';
    dongDrop();
    submitEl?.focus();
  });

  overlay.addEventListener('click', (event) => {
    if (dropWrap && !dropWrap.contains(event.target)) dongDrop();
  });

  eyeBtn?.addEventListener('click', () => {
    const pwdInput = formEl?.elements?.password;
    if (!pwdInput) return;
    const isHidden = pwdInput.type === 'password';
    pwdInput.type = isHidden ? 'text' : 'password';
    eyeBtn.innerHTML = iconMat(isHidden);
  });

  overlay.querySelector('[data-auth-close]')?.addEventListener('click', () => {
    overlay.remove();
  });

  formEl?.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (errEl) errEl.textContent = '';
    if (submitEl) submitEl.disabled = true;
    try {
      const user = await dangNhapTaiKhoan(formEl.elements.email.value, formEl.elements.password.value);
      overlay.remove();
      if (requireExactRole && !allowClose && user && user.role !== normalizedRequired) {
        window.location.href = duongDanTrangRole(user.role, basePrefix);
      }
    } catch (err) {
      if (errEl) errEl.textContent = err.message || 'Đăng nhập không thành công.';
      if (submitEl) submitEl.disabled = false;
    }
  });
}

export function khoiTaoCumTaiKhoanTopbar({ container, basePrefix = '', roleHienTai = '' } = {}) {
  damBaoCss();
  if (!container) return;

  const normalizedPageRole = chuanHoaRole(roleHienTai);
  const wrap = document.createElement('div');
  wrap.className = 'tr-auth-wrap';
  wrap.dataset.trAuthWrap = '1';
  wrap.innerHTML = `
    <button type="button" class="tr-auth-pill" data-tr-auth-toggle aria-expanded="false" aria-label="Tài khoản và chuyển vai trò">
      <span class="tr-auth-pill__avatar">${iconNguoiDung(14)}</span>
      <span class="tr-auth-pill__role" data-tr-auth-role hidden></span>
      <span class="tr-auth-pill__name" data-tr-auth-name>Tài khoản</span>
      ${iconMuiTen(12)}
    </button>
    <div class="tr-auth-menu" data-tr-auth-menu hidden>
      <div class="tr-auth-menu__head" data-tr-auth-head></div>
      <div class="tr-auth-menu__section">
        <p class="tr-auth-menu__label">Chuyển nhanh tài khoản (5 vai trò)</p>
        <div class="tr-auth-role-list" data-tr-auth-roles></div>
      </div>
      <div class="tr-auth-menu__foot" data-tr-auth-foot></div>
    </div>
  `;
  container.appendChild(wrap);

  const toggleBtn = wrap.querySelector('[data-tr-auth-toggle]');
  const roleBadge = wrap.querySelector('[data-tr-auth-role]');
  const nameEl = wrap.querySelector('[data-tr-auth-name]');
  const menuEl = wrap.querySelector('[data-tr-auth-menu]');
  const headEl = wrap.querySelector('[data-tr-auth-head]');
  const rolesEl = wrap.querySelector('[data-tr-auth-roles]');
  const footEl = wrap.querySelector('[data-tr-auth-foot]');

  let currentUser = null;

  const dongMenu = () => {
    menuEl.hidden = true;
    toggleBtn.setAttribute('aria-expanded', 'false');
  };

  const renderState = (user) => {
    currentUser = user || null;
    if (currentUser) {
      const roleInfo = TAI_KHOAN_MAU[currentUser.role] || { tenNgan: currentUser.role };
      roleBadge.textContent = roleInfo.tenNgan;
      roleBadge.hidden = false;
      nameEl.textContent = currentUser.display_name || currentUser.email;
      headEl.innerHTML = `
        <p class="tr-auth-menu__name">${escapeHtml(currentUser.display_name || currentUser.email)}</p>
        <p class="tr-auth-menu__meta">${escapeHtml(currentUser.email)} · ${escapeHtml(roleInfo.tenNgan)}</p>
        <span class="tr-auth-menu__wallet">Ví: ${escapeHtml(rutGonVi(currentUser.wallet_address))}</span>
      `;
      footEl.innerHTML = `<button type="button" class="tr-auth-logout-btn" data-tr-auth-logout>Đăng xuất tài khoản</button>`;
    } else {
      roleBadge.hidden = true;
      nameEl.textContent = 'Đăng nhập';
      headEl.innerHTML = `
        <p class="tr-auth-menu__name">Chưa đăng nhập phiên</p>
        <p class="tr-auth-menu__meta">Chọn nhanh vai trò bên dưới hoặc mở khung đăng nhập.</p>
      `;
      footEl.innerHTML = `<button type="button" class="btn btn-primary btn-sm" style="width:100%;" data-tr-auth-open-login>Mở khung đăng nhập</button>`;
    }

    rolesEl.innerHTML = THU_TU_ROLE.map((key) => {
      const item = TAI_KHOAN_MAU[key];
      const isCurrent = currentUser && currentUser.role === key;
      return `
        <button type="button" class="tr-auth-role-btn${isCurrent ? ' is-current' : ''}" data-tr-switch-role="${key}">
          <span>${escapeHtml(item.ten)}</span>
          <span class="tr-auth-role-btn__tag">${isCurrent ? 'Đang dùng' : 'Chuyển →'}</span>
        </button>`;
    }).join('');
  };

  toggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const opening = menuEl.hidden;
    menuEl.hidden = !opening;
    toggleBtn.setAttribute('aria-expanded', String(opening));
  });

  document.addEventListener('click', (event) => {
    if (!wrap.contains(event.target)) dongMenu();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') dongMenu();
  });

  wrap.addEventListener('click', async (event) => {
    const switchBtn = event.target.closest('[data-tr-switch-role]');
    if (switchBtn) {
      const targetRole = switchBtn.dataset.trSwitchRole;
      const preset = TAI_KHOAN_MAU[targetRole];
      if (!preset) return;
      switchBtn.disabled = true;
      try {
        await dangNhapTaiKhoan(preset.email, preset.password);
        dongMenu();
        if (normalizedPageRole && targetRole !== normalizedPageRole) {
          window.location.href = duongDanTrangRole(targetRole, basePrefix);
        }
      } catch (_err) {
        switchBtn.disabled = false;
      }
      return;
    }

    if (event.target.closest('[data-tr-auth-logout]')) {
      await dangXuatTaiKhoan();
      dongMenu();
      moCongDangNhapVaiTro({
        roleYeuCau: normalizedPageRole || 'admin',
        basePrefix,
        currentUser: null,
        allowClose: false,
        requireExactRole: Boolean(normalizedPageRole && normalizedPageRole !== 'customer'),
      });
      return;
    }

    if (event.target.closest('[data-tr-auth-open-login]')) {
      dongMenu();
      moCongDangNhapVaiTro({
        roleYeuCau: normalizedPageRole || 'admin',
        basePrefix,
        currentUser,
        allowClose: !normalizedPageRole,
      });
    }
  });

  window.addEventListener('trustreview-auth-changed', (event) => {
    renderState(event.detail?.user || null);
  });

  renderState(null);
  khoiTaoLaChanPhanQuyen({ basePrefix, normalizedPageRole, getCurrentUser: () => currentUser });
  layPhienHienTai().then((user) => {
    renderState(user);
    capNhatLaChanPhanQuyen(user);
    if (!user) {
      moCongDangNhapVaiTro({
        roleYeuCau: normalizedPageRole || 'admin',
        basePrefix,
        currentUser: null,
        allowClose: false,
        requireExactRole: Boolean(normalizedPageRole && normalizedPageRole !== 'customer'),
      });
    } else if (normalizedPageRole && normalizedPageRole !== 'customer' && user.role !== normalizedPageRole) {
      moCongDangNhapVaiTro({
        roleYeuCau: normalizedPageRole,
        basePrefix,
        currentUser: user,
        allowClose: false,
        requireExactRole: true,
      });
    }
  });
}

// ============================================================================
// LÁ CHẮN CHỐNG LẤN QUYỀN (SEPARATION OF DUTIES · RBAC GUARD)
// ============================================================================

const QUYEN_HANH_DONG = {
  'tao-tamper': {
    label: 'Tạo sai lệch demo trên sổ Provenance',
    allowed: ['admin', 'owner'],
  },
  'khoi-phuc-tamper': {
    label: 'Khôi phục dữ liệu sổ Provenance',
    allowed: ['admin', 'owner'],
  },
  'sua-dut-gay:restore': {
    label: 'Khôi phục mắt xích đứt gãy về bản gốc',
    allowed: ['admin', 'owner'],
  },
  'sua-dut-gay:reseal_chain': {
    label: 'Mở biểu quyết niêm phong lại chuỗi Provenance',
    allowed: ['admin', 'owner', 'auditor', 'verifier'],
  },
  'sua-merkle:restore': {
    label: 'Khôi phục lô Merkle về bản chụp gốc',
    allowed: ['admin', 'owner'],
  },
  'sua-merkle:reseal': {
    label: 'Mở biểu quyết niêm phong lại Merkle',
    allowed: ['admin', 'owner', 'auditor', 'verifier'],
  },
  'mo-tao': {
    label: 'Tạo Hash Collection mới',
    allowed: ['admin', 'owner'],
  },
  'mo-sua-bo-suu-tap': {
    label: 'Chỉnh sửa thông tin Hash Collection',
    allowed: ['admin', 'owner'],
  },
  'xoa-bo-suu-tap': {
    label: 'Xóa Hash Collection',
    allowed: ['admin', 'owner'],
  },
  'xoa-nhieu-collection': {
    label: 'Xóa hàng loạt Hash Collection',
    allowed: ['admin', 'owner'],
  },
  'xoa-nhieu-muc-luc': {
    label: 'Xóa mục lục trong Hash Collection',
    allowed: ['admin', 'owner'],
  },
};

const MO_TA_PHAM_VI_ROLE = {
  auditor: {
    badge: 'AUDITOR · CHỈ ĐỌC & KIỂM TOÁN',
    text: 'Chỉ được kiểm toán chuỗi, đối chiếu proof và ký biểu quyết. Các thao tác can thiệp dữ liệu gốc bị khóa chống lấn quyền.',
    color: '#b45309',
  },
  verifier: {
    badge: 'VERIFIER · XÁC MINH ĐỘC LẬP',
    text: 'Chỉ được xác minh kết quả ML và ký biểu quyết. Các thao tác ghi/sửa dữ liệu hệ thống bị khóa chống lấn quyền.',
    color: '#0369a1',
  },
  customer: {
    badge: 'SHOPPER · CHỈ XEM CÔNG KHAI',
    text: 'Tài khoản Khách hàng chỉ được xem minh bạch dữ liệu Blockchain; mọi thao tác quản trị & biểu quyết nội bộ đều bị khóa.',
    color: '#be123c',
  },
};

let _rbacCtx = { basePrefix: '', normalizedPageRole: '', getCurrentUser: () => null, bound: false, user: null };

function khoaQuyenTuNut(el) {
  if (!el || !el.dataset) return '';
  const act = el.dataset.hanhDong || '';
  if (!act) return '';
  const mode = el.dataset.mode || '';
  if (mode && QUYEN_HANH_DONG[`${act}:${mode}`]) return `${act}:${mode}`;
  if (QUYEN_HANH_DONG[act]) return act;
  return '';
}

function kiemTraDuocPhep(ruleKey, user) {
  const rule = QUYEN_HANH_DONG[ruleKey];
  if (!rule) return true;
  if (!user || !user.role) return true; // Chưa đăng nhập trên 7 trang công khai: giữ trải nghiệm xem mở, chỉ áp chặt khi đã ở phiên vai trò
  return rule.allowed.includes(user.role);
}

function capNhatDaiTrangThaiQuyen(user) {
  const main = document.querySelector('.main');
  const topbar = main?.querySelector('.topbar');
  if (!main || !topbar) return;
  let strip = main.querySelector('[data-tr-rbac-strip]');
  if (!strip) {
    strip = document.createElement('div');
    strip.className = 'tr-rbac-strip';
    strip.dataset.trRbacStrip = '1';
    strip.hidden = true;
    topbar.insertAdjacentElement('afterend', strip);
  }
  const meta = user && MO_TA_PHAM_VI_ROLE[user.role];
  if (!meta) {
    strip.hidden = true;
    return;
  }
  strip.style.setProperty('--strip-accent', meta.color);
  strip.innerHTML = `
    <div class="tr-rbac-strip__main">
      <span class="tr-rbac-strip__icon">${iconKhienKiemToan(15)}</span>
      <span class="tr-rbac-strip__badge">${escapeHtml(meta.badge)}</span>
      <span class="tr-rbac-strip__text">${escapeHtml(meta.text)}</span>
    </div>
    <button type="button" class="tr-rbac-strip__btn" data-tr-rbac-switch>Đổi sang Admin →</button>
  `;
  strip.hidden = false;
  strip.querySelector('[data-tr-rbac-switch]')?.addEventListener('click', async () => {
    const adminPreset = TAI_KHOAN_MAU.admin;
    await dangNhapTaiKhoan(adminPreset.email, adminPreset.password);
    if (_rbacCtx.normalizedPageRole && _rbacCtx.normalizedPageRole !== 'admin') {
      window.location.href = duongDanTrangRole('admin', _rbacCtx.basePrefix);
    }
  });
}

function danhDauNutBiKhoa(user) {
  const buttons = document.querySelectorAll('[data-hanh-dong]');
  buttons.forEach((btn) => {
    const ruleKey = khoaQuyenTuNut(btn);
    if (!ruleKey) return;
    const allowed = kiemTraDuocPhep(ruleKey, user);
    const existingTag = btn.querySelector('.tr-rbac-lock-tag');
    if (allowed) {
      btn.classList.remove('tr-rbac-locked');
      btn.removeAttribute('data-rbac-blocked');
      if (existingTag) existingTag.remove();
    } else {
      btn.classList.add('tr-rbac-locked');
      btn.setAttribute('data-rbac-blocked', ruleKey);
      if (!existingTag) {
        const tag = document.createElement('span');
        tag.className = 'tr-rbac-lock-tag';
        tag.title = 'Thao tác vượt phạm vi vai trò hiện tại';
        tag.innerHTML = iconOKhoaNho(11);
        btn.appendChild(tag);
      }
    }
  });
}

function capNhatLaChanPhanQuyen(user) {
  _rbacCtx.user = user || null;
  capNhatDaiTrangThaiQuyen(_rbacCtx.user);
  danhDauNutBiKhoa(_rbacCtx.user);
}

async function guiCanhBaoLanQuyen({ user, rule }) {
  try {
    await fetch('/api/blockchain/security/rbac-alert', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        actor_role: user?.role || 'guest',
        actor_email: user?.email || 'chưa đăng nhập',
        action_label: rule.label,
        required_roles: rule.allowed,
        page_path: window.location.pathname,
      }),
    });
    window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
  } catch (_err) {}
}

function moHopThoaiChanLanQuyen({ user, rule }) {
  damBaoCss();
  const existing = document.getElementById('tr-rbac-block-modal');
  if (existing) existing.remove();

  const curRoleInfo = TAI_KHOAN_MAU[user?.role] || { ten: user?.role || 'Chưa xác định', mau: '#64748b' };
  const primaryAllowed = rule.allowed[0] || 'admin';
  const primaryAllowedInfo = TAI_KHOAN_MAU[primaryAllowed] || TAI_KHOAN_MAU.admin;
  const allowedChips = rule.allowed.map((r) => {
    const info = TAI_KHOAN_MAU[r] || { tenNgan: r, mau: '#0f766e' };
    return `<span class="tr-rbac-role-chip"><span class="tr-auth-drop-opt__dot" style="background:${info.mau}"></span>${escapeHtml(info.tenNgan)}</span>`;
  }).join('');

  const overlay = document.createElement('div');
  overlay.id = 'tr-rbac-block-modal';
  overlay.className = 'tr-auth-gate';
  overlay.setAttribute('role', 'alertdialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Cảnh báo chặn lấn quyền');
  overlay.innerHTML = `
    <div class="tr-rbac-modal-card">
      <div class="tr-rbac-modal__head">
        <div class="tr-rbac-modal__icon">${iconKhienKhoa(24)}</div>
        <div>
          <p class="tr-rbac-modal__eyebrow">403 · CẤM LẤN QUYỀN · SEPARATION OF DUTIES</p>
          <h2 class="tr-rbac-modal__title">Hành động vượt phạm vi vai trò</h2>
        </div>
      </div>
      <div class="tr-rbac-modal__body">
        <p class="tr-rbac-modal__desc">
          Hệ thống đã chặn thao tác <strong>“${escapeHtml(rule.label)}”</strong> để đảm bảo nguyên tắc tách biệt trách nhiệm giữa các vai trò trong Blockchain.
        </p>
        <div class="tr-rbac-compare">
          <div class="tr-rbac-box">
            <span class="tr-rbac-box__label">Vai trò hiện tại</span>
            <div class="tr-rbac-box__val">
              <span class="tr-rbac-role-chip">
                <span class="tr-auth-drop-opt__dot" style="background:${curRoleInfo.mau}"></span>
                ${escapeHtml(curRoleInfo.tenNgan || curRoleInfo.ten)}
              </span>
            </div>
            <span style="font-size:11.5px;color:var(--muted,#64748b);word-break:break-all;">${escapeHtml(user?.email || '')}</span>
          </div>
          <div class="tr-rbac-box">
            <span class="tr-rbac-box__label">Vai trò được phép</span>
            <div class="tr-rbac-box__val">${allowedChips}</div>
          </div>
        </div>
        <div class="tr-rbac-audit-note">
          ${iconKhienKiemToan(15)}
          <span>Bằng chứng truy cập trái quyền đã được tự động ghi vào mục Thông báo (rbac-guard).</span>
        </div>
        <div class="tr-rbac-modal__foot">
          <button type="button" class="btn btn-sm" data-rbac-close>Đóng</button>
          <button type="button" class="btn btn-primary btn-sm" data-rbac-switch="${escapeHtml(primaryAllowed)}">
            Chuyển nhanh sang ${escapeHtml(primaryAllowedInfo.tenNgan)} →
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(overlay);

  overlay.querySelector('[data-rbac-close]')?.addEventListener('click', () => overlay.remove());
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) overlay.remove();
  });
  overlay.querySelector('[data-rbac-switch]')?.addEventListener('click', async () => {
    await dangNhapTaiKhoan(primaryAllowedInfo.email, primaryAllowedInfo.password);
    overlay.remove();
    if (_rbacCtx.normalizedPageRole && _rbacCtx.normalizedPageRole !== primaryAllowed) {
      window.location.href = duongDanTrangRole(primaryAllowed, _rbacCtx.basePrefix);
    }
  });
}

function khoiTaoLaChanPhanQuyen({ basePrefix, normalizedPageRole, getCurrentUser }) {
  _rbacCtx.basePrefix = basePrefix;
  _rbacCtx.normalizedPageRole = normalizedPageRole;
  _rbacCtx.getCurrentUser = getCurrentUser;
  if (_rbacCtx.bound) return;
  _rbacCtx.bound = true;

  window.addEventListener('trustreview-auth-changed', (ev) => {
    capNhatLaChanPhanQuyen(ev.detail?.user || null);
  });

  // Chặn ngay ở pha capture trước khi controller gốc chạy hành động vượt quyền.
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-hanh-dong]');
    if (!btn) return;
    const ruleKey = khoaQuyenTuNut(btn);
    if (!ruleKey) return;
    const user = _rbacCtx.user || _rbacCtx.getCurrentUser();
    if (kiemTraDuocPhep(ruleKey, user)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const rule = QUYEN_HANH_DONG[ruleKey];
    guiCanhBaoLanQuyen({ user, rule });
    moHopThoaiChanLanQuyen({ user, rule });
  }, true);

  // Tự động gắn khóa cho các nút mới render động (ví dụ thẻ đứt gãy trên Xac_Minh.html).
  const appEl = document.getElementById('app');
  if (appEl && 'MutationObserver' in window) {
    let timer = null;
    new MutationObserver(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => danhDauNutBiKhoa(_rbacCtx.user), 60);
    }).observe(appEl, { childList: true, subtree: true });
  }
}
