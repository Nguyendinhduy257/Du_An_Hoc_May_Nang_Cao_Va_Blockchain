// Thành phần Biểu quyết nội bộ ưu tiên số 1 (4 vai trò: Admin, Owner, Auditor, Verifier).
// Tự động hiển thị nổi bật trên mọi trang khi có đề xuất đang mở hoặc vừa hết hạn.

import { api } from './Goi_API.js';
import { thoat } from './Dinh_Dang.js';
import { toast } from './Hop_Thoai.js';

const POLL_MS = 5000;
const STYLE_ID = 'tr-gov-voting-style';
const ROOT_ID = 'tr-gov-voting-root';

// Chỉ tự điền Email + Mật khẩu để chuyển nhanh vai trò lúc demo;
// Secret Key cố ý KHÔNG điền sẵn, bắt buộc người dùng tự gõ tay.
const DEMO_ROLE_PRESETS = {
  admin: { label: 'Admin', email: 'admin@marketplace.local', password: 'Admin@123' },
  owner: { label: 'Owner', email: 'owner@marketplace.local', password: 'Owner@123' },
  auditor: { label: 'Auditor', email: 'auditor@marketplace.local', password: 'Auditor@123' },
  verifier: { label: 'Verifier', email: 'verifier@marketplace.local', password: 'Verifier@123' },
};

let _state = {
  proposal: null,
  minimized: false,
  submitting: false,
  error: '',
  lastRenderKey: '',
  timerId: null,
  pollId: null,
  initialized: false,
};

function damBaoCss() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .tr-gov-overlay {
      position: fixed; inset: 0; z-index: 1500;
      background: rgba(10, 15, 22, 0.58);
      display: flex; align-items: center; justify-content: center;
      padding: 16px;
    }
    .tr-gov-dock {
      position: fixed; right: 18px; bottom: 18px; z-index: 1500;
      background: var(--danger, #b42318); color: #fff;
      border-radius: 999px; padding: 10px 16px; font-weight: 700; font-size: 13px;
      box-shadow: 0 10px 28px rgba(0,0,0,0.32); cursor: pointer; border: none;
    }
    .tr-gov-card {
      width: min(680px, 100%); max-height: 92vh; overflow: auto;
      background: var(--surface, #fff); color: var(--ink, #0f172a);
      border: 2px solid var(--danger, #b42318); border-radius: 16px;
      box-shadow: 0 24px 64px rgba(0,0,0,0.35);
    }
    .tr-gov-head {
      display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
      padding: 16px 20px; border-bottom: 1px solid var(--line, #cbd5e1);
      background: var(--danger-soft, #fef2f2);
    }
    .tr-gov-eyebrow {
      font-size: 11px; font-weight: 800; letter-spacing: 0.5px; text-transform: uppercase;
      color: var(--danger, #b42318); margin-bottom: 4px;
    }
    .tr-gov-title { font-size: 18px; font-weight: 800; margin: 0; color: var(--ink, #0f172a); }
    .tr-gov-sub { font-size: 12.5px; color: var(--muted, #475569); margin: 4px 0 0; }
    .tr-gov-body { padding: 16px 20px; display: grid; gap: 14px; }
    .tr-gov-timer-row {
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px;
      padding: 10px 14px; border-radius: 10px;
      background: var(--surface-soft, #f1f5f9); border: 1px solid var(--line, #cbd5e1);
      font-size: 13px;
    }
    .tr-gov-countdown {
      font-family: Consolas, monospace; font-weight: 800; font-size: 16px;
      color: var(--danger, #b42318);
    }
    .tr-gov-roles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
    .tr-gov-role {
      padding: 9px 10px; border-radius: 10px; text-align: center;
      border: 1px solid var(--line, #cbd5e1); background: var(--surface-soft, #f8fafc);
      font-size: 12px;
    }
    .tr-gov-role.is-approve { border-color: var(--ok, #15803d); background: var(--ok-soft, #e9f5ed); }
    .tr-gov-role.is-reject { border-color: var(--danger, #b42318); background: var(--danger-soft, #fbeeed); }
    .tr-gov-role strong { display: block; font-size: 12.5px; margin-bottom: 2px; text-transform: uppercase; }
    .tr-gov-sig { display: block; margin-top: 3px; font-family: Consolas, monospace; font-size: 10px; color: var(--muted, #64748b); word-break: break-all; }
    .tr-gov-quick-roles { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .tr-gov-quick-label { font-size: 11.5px; color: var(--muted, #64748b); font-weight: 600; margin-right: 2px; }
    .tr-gov-form { display: grid; gap: 10px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--line, #cbd5e1); background: var(--surface-soft, #f8fafc); }
    .tr-gov-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .tr-gov-grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 8px; }
    .tr-gov-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
    .tr-gov-err { color: var(--danger, #b42318); font-size: 12.5px; font-weight: 600; margin: 0; }
    .tr-gov-hint { font-size: 11.5px; color: var(--muted, #64748b); margin: 0; }
    @media (max-width: 640px) {
      .tr-gov-roles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .tr-gov-grid, .tr-gov-grid-3 { grid-template-columns: 1fr; }
    }
  `;
  document.head.appendChild(style);
}

function dinhDangGiay(sec) {
  const s = Math.max(0, Number(sec) || 0);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function taoKhoaRender() {
  const p = _state.proposal;
  if (!p) return 'empty';
  return [
    p.id,
    p.status,
    p.voted_count,
    p.approve_count,
    p.reject_count,
    _state.minimized ? '1' : '0',
    _state.submitting ? '1' : '0',
    _state.error || '',
  ].join('|');
}

function veGiaoDien(force = false) {
  let root = document.getElementById(ROOT_ID);
  if (!root) {
    root = document.createElement('div');
    root.id = ROOT_ID;
    document.body.appendChild(root);
  }
  const p = _state.proposal;
  const nextKey = taoKhoaRender();
  if (!force && nextKey === _state.lastRenderKey) {
    const clock = root.querySelector('[data-gov-clock]');
    if (clock && p && p.status === 'open') {
      clock.textContent = dinhDangGiay(p.remaining_seconds);
    }
    return;
  }

  // Giữ lại giá trị đang gõ dở nếu người dùng chưa bấm gửi phiếu.
  const prevForm = root.querySelector('[data-gov-vote-form]');
  const savedEmail = prevForm ? (prevForm.querySelector('input[name="email"]')?.value || '') : '';
  const savedPassword = prevForm ? (prevForm.querySelector('input[name="password"]')?.value || '') : '';
  const savedSecret = prevForm ? (prevForm.querySelector('input[name="secret_key"]')?.value || '') : '';
  const savedNote = prevForm ? (prevForm.querySelector('input[name="note"]')?.value || '') : '';

  _state.lastRenderKey = nextKey;
  if (!p || (p.status !== 'open' && p.status !== 'expired')) {
    root.innerHTML = '';
    return;
  }

  if (_state.minimized) {
    root.innerHTML = `
      <button type="button" class="tr-gov-dock" data-gov-expand>
        Biểu quyết #${p.id} (${p.voted_count}/${p.total_voters}) · ${p.status === 'open' ? dinhDangGiay(p.remaining_seconds) : 'Hết hạn'}
      </button>`;
    return;
  }

  const isExpired = p.status === 'expired';
  const rolesHtml = (p.roles || []).map((r) => {
    const cls = r.vote === 'approve' ? 'is-approve' : (r.vote === 'reject' ? 'is-reject' : '');
    const lbl = r.vote === 'approve' ? 'Đồng ý' : (r.vote === 'reject' ? 'Không đồng ý' : 'Chưa bỏ phiếu');
    const sigHtml = r.vote_signature
      ? `<span class="tr-gov-sig" title="${thoat(r.vote_signature)}">HMAC: ${thoat(r.vote_signature.slice(0, 10))}…</span>`
      : '';
    return `<div class="tr-gov-role ${cls}"><strong>${thoat(r.role)}</strong><span>${lbl}</span>${sigHtml}</div>`;
  }).join('');

  const quickButtonsHtml = Object.entries(DEMO_ROLE_PRESETS).map(([roleKey, info]) => {
    const voted = (p.roles || []).some((r) => r.role === roleKey && r.voted);
    return `<button type="button" class="btn btn-sm" data-gov-pick-role="${roleKey}" ${voted ? 'disabled title="Vai trò này đã ký phiếu"' : ''}>${info.label}${voted ? ' ✓' : ''}</button>`;
  }).join('');

  root.innerHTML = `
    <div class="tr-gov-overlay" role="dialog" aria-modal="true" aria-label="Biểu quyết nội bộ ưu tiên số 1">
      <div class="tr-gov-card">
        <div class="tr-gov-head">
          <div>
            <div class="tr-gov-eyebrow">Ưu tiên số 1 · Biểu quyết nội bộ #${p.id}</div>
            <h2 class="tr-gov-title">${thoat(p.title)}</h2>
            <p class="tr-gov-sub">${thoat(p.summary || p.policy_note || '')}</p>
          </div>
          <button type="button" class="btn btn-sm" data-gov-minimize>Thu gọn</button>
        </div>

        <div class="tr-gov-body">
          <div class="tr-gov-timer-row">
            <span>${thoat(p.policy_note || 'Thời hạn quy chuẩn: 30 phút (demo: 120 giây)')} · Đủ 4/4 phiếu chốt ngay</span>
            <span class="tr-gov-countdown" data-gov-clock>${isExpired ? 'HẾT HẠN' : dinhDangGiay(p.remaining_seconds)}</span>
          </div>

          <div class="tr-gov-roles">${rolesHtml}</div>

          ${isExpired
            ? `<div class="tr-gov-form">
                 <p class="tr-gov-err">${thoat(p.result_summary || 'Hết thời gian nhưng chưa đủ 4/4 thành viên bỏ phiếu.')}</p>
                 <div class="tr-gov-actions">
                   <button type="button" class="btn" data-gov-close ${_state.submitting ? 'disabled' : ''}>Đóng cuộc bỏ phiếu</button>
                   <button type="button" class="btn btn-primary" data-gov-reopen ${_state.submitting ? 'disabled' : ''}>Mở lại cuộc bỏ phiếu (120s mới)</button>
                 </div>
               </div>`
            : `<form class="tr-gov-form" data-gov-vote-form autocomplete="off">
                 <div class="tr-gov-quick-roles">
                   <span class="tr-gov-quick-label">Chuyển nhanh vai trò (chỉ điền Email &amp; Mật khẩu):</span>
                   ${quickButtonsHtml}
                 </div>
                 <div class="tr-gov-grid-3">
                   <input class="input" type="email" name="email" placeholder="Email vai trò" required />
                   <input class="input" type="password" name="password" placeholder="Mật khẩu" required />
                   <input class="input" type="password" name="secret_key" placeholder="Secret Key (bắt buộc nhập tay)" required />
                 </div>
                 <input class="input" type="text" name="note" placeholder="Lý do / ghi chú phiếu bầu (không bắt buộc)" />
                 ${_state.error ? `<p class="tr-gov-err">${thoat(_state.error)}</p>` : ''}
                 <div class="tr-gov-actions">
                   <button type="button" class="btn" data-gov-cast="reject" ${_state.submitting ? 'disabled' : ''}>Không đồng ý</button>
                   <button type="button" class="btn btn-primary" data-gov-cast="approve" ${_state.submitting ? 'disabled' : ''}>Ký &amp; Đồng ý thực thi</button>
                 </div>
               </form>`}
        </div>
      </div>
    </div>`;

  const newForm = root.querySelector('[data-gov-vote-form]');
  if (newForm && !force) {
    const emailEl = newForm.querySelector('input[name="email"]');
    const passEl = newForm.querySelector('input[name="password"]');
    const secretEl = newForm.querySelector('input[name="secret_key"]');
    const noteEl = newForm.querySelector('input[name="note"]');
    if (emailEl && savedEmail) emailEl.value = savedEmail;
    if (passEl && savedPassword) passEl.value = savedPassword;
    if (secretEl && savedSecret) secretEl.value = savedSecret;
    if (noteEl && savedNote) noteEl.value = savedNote;
  }
}

async function taiTrangThaiBoPhieu() {
  try {
    const res = await api.boPhieuDangMo();
    const prevId = _state.proposal?.id;
    const prevStatus = _state.proposal?.status;
    _state.proposal = res?.active || null;
    if (_state.proposal && _state.proposal.id !== prevId) {
      _state.minimized = false;
      _state.error = '';
    }
    if (prevStatus === 'open' && (!_state.proposal || _state.proposal.status !== 'open')) {
      window.dispatchEvent(new CustomEvent('governance-resolved', { detail: _state.proposal }));
    }
    veGiaoDien();
  } catch (_err) {
    // Bỏ qua khi ngoại tuyến để không làm gián đoạn trang chính.
  }
}

async function guiPhieu(voteValue) {
  const form = document.querySelector('[data-gov-vote-form]');
  if (!form || !_state.proposal) return;
  const fd = new FormData(form);
  const email = String(fd.get('email') || '').trim();
  const password = String(fd.get('password') || '');
  const secret_key = String(fd.get('secret_key') || '').trim();
  const note = String(fd.get('note') || '').trim();
  if (!email || !password || !secret_key) {
    _state.error = 'Vui lòng nhập đủ 3 yếu tố: Email, Mật khẩu và Secret Key của vai trò.';
    veGiaoDien(true);
    return;
  }
  _state.submitting = true;
  _state.error = '';
  veGiaoDien(true);
  try {
    const res = await api.boPhieu(_state.proposal.id, { email, password, secret_key, vote: voteValue, note });
    const prop = res?.proposal;
    _state.proposal = prop;
    toast(`Đã ghi nhận phiếu của ${String(res?.voter_role || '').toUpperCase()}.`, { variant: 'success' });
    if (prop && (prop.status === 'approved_executed' || prop.status === 'rejected')) {
      toast(prop.result_summary || 'Đã chốt kết quả biểu quyết.', {
        variant: prop.status === 'approved_executed' ? 'success' : 'warning',
        duration: 6000,
      });
      _state.proposal = null;
      window.dispatchEvent(new CustomEvent('governance-resolved', { detail: prop }));
      window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
    }
  } catch (err) {
    _state.error = err?.message || 'Không gửi được phiếu bầu.';
  } finally {
    _state.submitting = false;
    veGiaoDien(true);
  }
}

async function moLaiCuocBoPhieu() {
  if (!_state.proposal) return;
  _state.submitting = true;
  _state.error = '';
  veGiaoDien();
  try {
    const res = await api.moLaiBoPhieu(_state.proposal.id);
    _state.proposal = res?.proposal || null;
    _state.minimized = false;
    toast('Đã mở lại cuộc bỏ phiếu với 120 giây mới.', { variant: 'success' });
  } catch (err) {
    _state.error = err?.message || 'Không mở lại được cuộc bỏ phiếu.';
  } finally {
    _state.submitting = false;
    veGiaoDien(true);
  }
}

async function dongCuocBoPhieu() {
  if (!_state.proposal) return;
  _state.submitting = true;
  _state.error = '';
  veGiaoDien(true);
  try {
    await api.dongBoPhieu(_state.proposal.id);
    _state.proposal = null;
    _state.minimized = false;
    toast('Đã đóng cuộc bỏ phiếu hết hạn.', { variant: 'info' });
  } catch (err) {
    _state.error = err?.message || 'Không đóng được cuộc bỏ phiếu.';
  } finally {
    _state.submitting = false;
    veGiaoDien(true);
  }
}

export async function moDeXuatBoPhieu({ action_type, target_ref, title, summary, payload = {} }) {
  const res = await api.taoBoPhieu({ action_type, target_ref, title, summary, payload });
  _state.proposal = res?.proposal || null;
  _state.minimized = false;
  _state.error = '';
  veGiaoDien();
  window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
  return res;
}

export function khoiTaoBoPhieuNoiBo() {
  damBaoCss();
  if (_state.initialized) {
    taiTrangThaiBoPhieu();
    return;
  }
  _state.initialized = true;

  document.addEventListener('submit', (e) => {
    if (e.target.closest('[data-gov-vote-form]')) {
      e.preventDefault();
    }
  });

  document.addEventListener('click', (e) => {
    if (e.target.closest('[data-gov-minimize]')) {
      _state.minimized = true;
      veGiaoDien();
      return;
    }
    if (e.target.closest('[data-gov-expand]')) {
      _state.minimized = false;
      veGiaoDien();
      return;
    }
    const pickBtn = e.target.closest('[data-gov-pick-role]');
    if (pickBtn) {
      const preset = DEMO_ROLE_PRESETS[pickBtn.dataset.govPickRole];
      const form = document.querySelector('[data-gov-vote-form]');
      if (preset && form) {
        const emailEl = form.querySelector('input[name="email"]');
        const passEl = form.querySelector('input[name="password"]');
        const secretEl = form.querySelector('input[name="secret_key"]');
        if (emailEl) emailEl.value = preset.email;
        if (passEl) passEl.value = preset.password;
        if (secretEl) {
          secretEl.value = '';
          secretEl.focus();
        }
      }
      return;
    }
    const castBtn = e.target.closest('[data-gov-cast]');
    if (castBtn) {
      guiPhieu(castBtn.dataset.govCast);
      return;
    }
    if (e.target.closest('[data-gov-reopen]')) {
      moLaiCuocBoPhieu();
      return;
    }
    if (e.target.closest('[data-gov-close]')) {
      dongCuocBoPhieu();
    }
  });

  _state.timerId = window.setInterval(() => {
    if (_state.proposal && _state.proposal.status === 'open') {
      if (_state.proposal.remaining_seconds > 0) {
        _state.proposal.remaining_seconds -= 1;
        const clock = document.querySelector('[data-gov-clock]');
        if (clock) clock.textContent = dinhDangGiay(_state.proposal.remaining_seconds);
      } else {
        taiTrangThaiBoPhieu();
      }
    }
  }, 1000);

  _state.pollId = window.setInterval(taiTrangThaiBoPhieu, POLL_MS);
  taiTrangThaiBoPhieu();
}
