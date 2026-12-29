// Controller trang Quản trị sàn (Admin):
// Tích hợp: Thu gọn lưu localStorage, Droplist chuyển phân khu cân đối, khoảng thở tổng quan,
// vạch menu trượt mượt và bộ phân trang MVC (Phan_Trang.js) đồng bộ trên toàn bộ danh sách.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { capNhatVachNav } from '../common/Hieu_Ung.js';
import {
  taoThanhPhanTrang,
  ganVienThuoc,
  kichHoatChuyenTrang,
  datTrangThaiTaiPhanTrang,
} from '../common/Phan_Trang.js';
import {
  xacNhan,
  xacNhanNguyHiem,
  baoLoi,
  toast,
  hienThiTai,
  moDialog,
  dongDialog,
} from '../common/Hop_Thoai.js';

const TOKEN_KEY = 'marketplace_token';
const COLLAPSE_STORAGE_KEY = 'trustreview_admin_collapse_v1';

const ADMIN_TABS = {
  overview: {
    shortLabel: 'Tổng quan ML & Thông báo',
    title: 'Tổng quan ML & Thông báo quản trị',
    desc: 'Theo dõi độ phủ sóng 5 lớp phân loại của mô hình học máy, chạy quét sàn ngầm và mở nhanh thông báo đính kèm đường dẫn truy vấn.',
    icon: 'tong_quan',
  },
  reviews: {
    shortLabel: 'Quét sàn & Duyệt quyết định ML',
    title: 'Quét sàn & Phê duyệt quyết định Học máy',
    desc: 'Danh sách dự đoán ML được check sẵn và mặc định thu gọn 10 bài. Bỏ check bài không ưng để đánh dấu Từ chối quyết định ML, rồi bấm Phê duyệt.',
    icon: 'ket_qua',
  },
  complaints: {
    shortLabel: 'Phê duyệt Report từ khách hàng',
    title: 'Phê duyệt Report từ khách hàng',
    desc: 'Xác minh khiếu nại của người mua đối với bài đánh giá, đối chiếu nguồn gốc và ghi nhận quyết định lên sổ provenance.',
    icon: 'canh_bao',
  },
  provenance: {
    shortLabel: 'Truy vấn nguồn gốc Review · Shop · KH',
    title: 'Truy vấn Nguồn gốc Review · Shop · Khách hàng',
    desc: 'Truy xuất bài review thuộc Shop + Sản phẩm nào, kiểm tra định danh Blockchain (Ví 0x & Identity Hash) và lịch sử review mang tên khách hàng.',
    icon: 'nguon_goc',
  },
};

const TAG_META = {
  genuine: { label: 'Review thật · Hữu ích', tone: 'is-ok' },
  suspected_fake: { label: 'Nghi review giả', tone: 'is-danger' },
  suspected_bot_boost: { label: 'Nghi bot · Nâng sao', tone: 'is-warn' },
  spam_duplicate: { label: 'Spam · Trùng lặp', tone: 'is-warn' },
  low_content: { label: 'Ít nội dung', tone: 'is-muted' },
};

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function shortHex(value, head = 10, tail = 6) {
  const s = String(value || '').trim();
  if (!s) return '—';
  if (s.length <= head + tail + 3) return s;
  return `${s.slice(0, head)}…${s.slice(-tail)}`;
}

function formatTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('vi-VN', { dateStyle: 'short', timeStyle: 'short' });
}

function formatMoney(value) {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(Number(value || 0)))} ₫`;
}

function starsText(rating) {
  const n = Math.max(1, Math.min(5, Math.round(Number(rating || 5))));
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

function tagBadge(cat, moderationStatus = 'approved', prefix = '') {
  if (moderationStatus === 'rejected') {
    return '<span class="admin-badge is-danger">Từ chối quyết định ML</span>';
  }
  if (!cat) {
    return '<span class="admin-badge is-muted">Chưa gắn tag ML</span>';
  }
  const meta = TAG_META[cat] || { label: cat, tone: 'is-muted' };
  const label = prefix ? `${prefix}: ${meta.label}` : meta.label;
  return `<span class="admin-badge ${meta.tone}">${esc(label)}</span>`;
}

function loadCollapseMap() {
  try {
    const parsed = JSON.parse(localStorage.getItem(COLLAPSE_STORAGE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_err) {
    return {};
  }
}

export class AdminController {
  constructor() {
    this.root = null;
    this.token = localStorage.getItem(TOKEN_KEY) || '';
    this.user = null;
    this.dashboard = null;
    this.modelVersions = [];
    this.switchingModel = false;
    this.modelDroplistOpen = false;
    this.activeTab = 'overview';
    this.droplistOpen = false;
    this.collapsedMap = loadCollapseMap();

    // Phân trang client cho Thông báo & Report
    this.noticePager = { page: 1, size: 10, direction: 'next' };
    this.complaintPager = { page: 1, size: 10, direction: 'next' };

    // Bộ lọc & phân trang server cho màn hình Duyệt ML
    this.mlFilter = {
      view: 'pending',
      batchId: '',
      productId: '',
      category: 'all',
      q: '',
      limit: 10,
      offset: 0,
      direction: 'next',
      expandedAllForProduct: false,
    };
    this.mlData = { items: [], total: 0, limit: 10, offset: 0, has_more: false, selected_product: null };
    this.excludedIds = new Set();

    // Bộ lọc thông báo & report
    this.noticeFilter = 'all';
    this.complaintFilter = 'open';

    // Trạng thái & phân trang server cho màn hình Truy vấn nguồn gốc
    this.provQuery = {
      q: '',
      reviewId: '',
      productId: '',
      userId: '',
      limit: 10,
      offset: 0,
      direction: 'next',
    };
    this.provResult = null;

    this.scanPollTimer = null;
    this.isApproving = false;
  }

  isCollapsed(key) {
    return Boolean(this.collapsedMap[key]);
  }

  toggleCollapse(key) {
    this.collapsedMap[key] = !this.collapsedMap[key];
    try {
      localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(this.collapsedMap));
    } catch (_err) {
      /* ignore quota */
    }
  }

  async api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    const res = await fetch(`/api/marketplace${path}`, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
    }
    return data;
  }

  init() {
    this.root = document.getElementById('app');
    if (!this.root) return;

    window.addEventListener('hashchange', () => this.syncTabFromHash());
    document.addEventListener('click', (e) => {
      if (this.droplistOpen && !e.target.closest('[data-admin-droplist]')) {
        this.closeDroplistDom();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.droplistOpen) {
        this.closeDroplistDom();
      }
    });

    this.bindRootEvents();
    this.bootstrap();
  }

  closeDroplistDom() {
    this.droplistOpen = false;
    const wrap = this.root?.querySelector('[data-admin-droplist]');
    if (!wrap) return;
    wrap.classList.remove('is-open');
    wrap.querySelector('[data-action="toggle-section-droplist"]')?.setAttribute('aria-expanded', 'false');
  }

  syncTabFromHash() {
    const raw = (window.location.hash || '#overview').replace(/^#/, '').split('?')[0].trim();
    const tab = ADMIN_TABS[raw] ? raw : 'overview';
    this.switchTab(tab, false);
  }

  switchTab(tab, updateHash = true) {
    if (!ADMIN_TABS[tab]) tab = 'overview';
    this.activeTab = tab;
    this.droplistOpen = false;

    if (updateHash && window.location.hash !== `#${tab}`) {
      history.replaceState(null, '', `#${tab}`);
    }

    document.querySelectorAll('.sidebar .nav-link').forEach((link) => {
      const href = link.getAttribute('href') || '';
      const active = href === `#${tab}`;
      link.classList.toggle('is-active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    requestAnimationFrame(capNhatVachNav);

    const meta = ADMIN_TABS[tab];
    const h1 = document.querySelector('.topbar h1, .page-title h1');
    if (h1 && meta) h1.textContent = meta.title;

    if (this.user) {
      this.renderWorkspace();
      if (tab === 'reviews') {
        this.loadPendingMl(false);
      } else if (tab === 'provenance' && !this.provResult) {
        this.runProvenanceQuery({}, false);
      }
    }
  }

  setFeedback(message, isError = false) {
    const box = this.root?.querySelector('#admin-feedback');
    if (box) {
      box.textContent = message || '';
      box.classList.toggle('is-error', Boolean(isError));
    }
    if (!message) return;
    if (isError) {
      baoLoi(message, 'Thao tác quản trị không thành công');
    } else {
      toast(message, { variant: 'success', title: 'Quản trị sàn' });
    }
  }

  async bootstrap() {
    if (!this._authSyncBound) {
      this._authSyncBound = true;
      window.addEventListener('trustreview-auth-changed', async (event) => {
        const nextUser = event.detail?.user || null;
        this.token = localStorage.getItem(TOKEN_KEY) || '';
        if (nextUser && nextUser.role === 'admin' && this.token) {
          this.user = nextUser;
          await this.refreshAll();
          this.syncTabFromHash();
        } else {
          this.stopScanPolling();
          this.user = null;
          this.root.innerHTML = '<div class="admin-empty">Vui lòng đăng nhập tài khoản Quản trị sàn (Admin) để tiếp tục.</div>';
        }
      });
    }
    this.root.innerHTML = '<div class="admin-empty">Đang kiểm tra phiên đăng nhập Quản trị viên…</div>';
    if (this.token) {
      try {
        const me = await this.api('/auth/me');
        if (me.user && me.user.role === 'admin') {
          this.user = me.user;
          await this.refreshAll();
          this.syncTabFromHash();
          return;
        }
      } catch (_err) {
        // Phiên hết hạn -> hiển thị đăng nhập
      }
    }
    this.user = null;
    this.root.innerHTML = '<div class="admin-empty">Vui lòng đăng nhập tài khoản Quản trị sàn (Admin) ở khung xác thực để tiếp tục.</div>';
  }

  renderLogin(errorMsg = '') {
    this.stopScanPolling();
    this.root.innerHTML = `
      <section class="admin-card admin-login">
        <div class="admin-card-body">
          <p class="admin-account-eyebrow">TRUSTREVIEW · QUẢN TRỊ MÔ HÌNH ML & PROVENANCE</p>
          <h2>Đăng nhập Quản trị sàn</h2>
          <p>Quét review mới bằng mô hình học máy, phê duyệt danh sách check sẵn để gắn tag phân loại chính thức, xử lý report và truy vấn nguồn gốc Blockchain.</p>
          <form class="admin-login-form" data-form="admin-login">
            <label>Email quản trị
              <input name="email" type="email" value="admin@marketplace.local" required />
            </label>
            <label>Mật khẩu
              <input name="password" type="password" value="Admin@123" required />
            </label>
            <div class="admin-login-error">${esc(errorMsg)}</div>
            <button class="btn btn-primary" type="submit">Đăng nhập bảng điều hành</button>
            <button class="btn" type="button" data-action="fill-demo-admin">Điền nhanh tài khoản Admin mẫu</button>
          </form>
        </div>
      </section>
    `;
  }

  buildPendingMlQuery() {
    const effectiveLimit = this.mlFilter.expandedAllForProduct ? 200 : this.mlFilter.limit;
    const qs = new URLSearchParams({
      view: this.mlFilter.view,
      category: this.mlFilter.category,
      q: this.mlFilter.q,
      limit: String(effectiveLimit),
      offset: String(this.mlFilter.offset),
    });
    if (this.mlFilter.batchId) qs.set('batch_id', String(this.mlFilter.batchId));
    if (this.mlFilter.productId) qs.set('product_id', String(this.mlFilter.productId));
    return qs.toString();
  }

  async loadModelVersions() {
    try {
      const res = await fetch('/api/models', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      this.modelVersions = Array.isArray(data.models) ? data.models : [];
    } catch (_err) {}
  }

  async refreshAll() {
    if (!this.user) return;
    if (this.activeTab === 'reviews') {
      const [dash, pending] = await Promise.all([
        this.api('/admin/dashboard'),
        this.api(`/admin/ml/pending?${this.buildPendingMlQuery()}`),
        this.loadModelVersions(),
      ]);
      this.dashboard = dash;
      this.mlData = pending;
    } else {
      const [dash] = await Promise.all([
        this.api('/admin/dashboard'),
        this.loadModelVersions(),
      ]);
      this.dashboard = dash;
    }
    this.renderWorkspace();
    if (this.dashboard?.scan_status?.running) {
      this.startScanPolling();
    } else {
      this.stopScanPolling();
    }
  }

  async executeMlApproval({ payload, countLabel, afterApprove }) {
    if (this.isApproving) return;
    this.isApproving = true;
    const loader = hienThiTai({
      eyebrow: 'Quản trị Mô hình ML',
      title: 'Đang phê duyệt & đóng dấu Tag ML…',
      message: `Đang xử lý ${countLabel} và tính toán lại Merkle Root trên chuỗi…`,
    });
    try {
      // Nhường 1 nhịp khung hình để vòng quay tròn hiện mượt trên GPU trước khi gửi API
      await new Promise((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
      });
      const res = await this.api('/admin/ml/approve', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (typeof afterApprove === 'function') afterApprove();
      loader.update({
        title: 'Đang đồng bộ giao diện…',
        message: 'Đang làm mới số liệu tổng quan và danh sách chờ duyệt…',
      });
      await this.refreshAll();
      loader.close();
      this.setFeedback(res.message);
    } finally {
      loader.close();
      this.isApproving = false;
    }
  }

  startScanPolling() {
    if (this.scanPollTimer) return;
    this.scanPollTimer = window.setInterval(async () => {
      try {
        const status = await this.api('/admin/ml/scan-status');
        if (this.dashboard) {
          this.dashboard.scan_status = status;
          this.dashboard.counts.total_reviews = status.total_active_reviews;
          this.dashboard.counts.unscanned_reviews = status.unscanned_count;
          this.dashboard.counts.pending_approval = status.pending_approval_count;
          this.dashboard.counts.approved_reviews = status.approved_count;
          this.dashboard.counts.rejected_reviews = status.rejected_count;
        }
        this.updateScanBannerDom(status);
        if (!status.running) {
          this.stopScanPolling();
          await this.refreshAll();
          this.setFeedback(
            status.message || 'Đã hoàn tất quét ML chạy ngầm và tổng hợp danh sách chờ duyệt!',
            status.phase === 'error'
          );
        }
      } catch (_err) {
        this.stopScanPolling();
      }
    }, 1200);
  }

  stopScanPolling() {
    if (this.scanPollTimer) {
      window.clearInterval(this.scanPollTimer);
      this.scanPollTimer = null;
    }
  }

  updateScanBannerDom(status) {
    const banner = this.root?.querySelector('[data-scan-banner]');
    if (!banner) return;
    banner.outerHTML = this.renderScanBannerHtml(status);
  }

  renderCollapseButton(key, collapsed) {
    return `
      <button type="button" class="admin-collapse-btn ${collapsed ? 'is-collapsed' : ''}"
        data-action="toggle-collapse" data-collapse-key="${esc(key)}"
        aria-expanded="${collapsed ? 'false' : 'true'}"
        title="${collapsed ? 'Mở rộng khu vực này' : 'Thu gọn thành thanh tiêu đề'}">
        <span>${collapsed ? 'Mở rộng' : 'Thu gọn'}</span>
        <i class="admin-collapse-chevron" aria-hidden="true">▾</i>
      </button>
    `;
  }

  getScanProposedCounts(scan) {
    const raw = scan?.proposed_counts;
    const fromScan = raw && typeof raw === 'object' ? raw : null;
    const scanSum = fromScan
      ? Object.keys(TAG_META).reduce((acc, k) => acc + Number(fromScan[k] || 0), 0)
      : 0;
    if (scanSum > 0) return { counts: fromScan, total: scanSum, isPendingFallback: false };

    const pending = this.dashboard?.pending_proposed_counts;
    const pendingSum = pending && typeof pending === 'object'
      ? Object.keys(TAG_META).reduce((acc, k) => acc + Number(pending[k] || 0), 0)
      : 0;
    if (pendingSum > 0) return { counts: pending, total: pendingSum, isPendingFallback: true };
    return { counts: {}, total: 0, isPendingFallback: false };
  }

  renderScanCompactSummaryHtml(scan) {
    const { counts, total, isPendingFallback } = this.getScanProposedCounts(scan);
    if (!total || scan?.running) return '';

    const usefulCount = Number(counts.genuine || 0);
    const usefulPct = ((usefulCount / total) * 100).toFixed(1);
    const chipsHtml = Object.entries(TAG_META).map(([cat, info]) => {
      const cnt = Number(counts[cat] || 0);
      const pct = ((cnt / total) * 100).toFixed(1);
      return `
        <button type="button" class="admin-scan-chip ${info.tone}"
                data-action="filter-ml-by-cat" data-category="${cat}"
                title="Lọc danh sách chờ duyệt: ${esc(info.label)} (${cnt.toLocaleString('vi-VN')} · ${pct}%)">
          <span class="admin-scan-chip__top">
            <span class="admin-scan-chip__label">${esc(info.label)}</span>
            <strong class="admin-scan-chip__val">${cnt.toLocaleString('vi-VN')}</strong>
            <small>${pct}%</small>
          </span>
          <span class="admin-scan-chip__bar"><i style="width:${Math.max(cnt > 0 ? 4 : 0, Math.round((cnt / total) * 100))}%"></i></span>
        </button>
      `;
    }).join('');

    return `
      <div class="admin-scan-summary" data-scan-summary>
        <div class="admin-scan-summary__head">
          <div class="admin-scan-summary__title">
            <span>${isPendingFallback ? 'Tổng hợp phân loại chờ duyệt' : 'Tổng hợp phân loại vừa quét'}</span>
            <b>${total.toLocaleString('vi-VN')} review</b>
            <span class="admin-scan-useful-pill">Hữu ích: ${usefulCount.toLocaleString('vi-VN')} (${usefulPct}%)</span>
          </div>
          <button type="button" class="admin-action" data-action="open-scan-summary-modal">
            Xem chi tiết
          </button>
        </div>
        <div class="admin-scan-chips">${chipsHtml}</div>
      </div>
    `;
  }

  openScanSummaryModal() {
    const scan = this.dashboard?.scan_status || {};
    const { counts, total } = this.getScanProposedCounts(scan);
    if (!total || !window.UiModal) return;

    const usefulCount = Number(counts.genuine || 0);
    const usefulPct = ((usefulCount / total) * 100).toFixed(1);
    const flaggedCount = total - usefulCount;
    const flaggedPct = ((flaggedCount / total) * 100).toFixed(1);

    const rowsHtml = Object.entries(TAG_META).map(([cat, info]) => {
      const cnt = Number(counts[cat] || 0);
      const pct = ((cnt / total) * 100).toFixed(1);
      const barW = Math.max(cnt > 0 ? 3 : 0, Math.round((cnt / total) * 100));
      return `
        <div class="admin-summary-modal-row">
          <div class="admin-summary-modal-row__top">
            <span class="admin-badge ${info.tone}">${esc(info.label)}</span>
            <span class="admin-summary-modal-row__nums">
              <b>${cnt.toLocaleString('vi-VN')}</b> review · ${pct}%
            </span>
          </div>
          <div class="admin-bar-track"><div class="admin-bar-fill ${cat === 'genuine' ? '' : (cat === 'low_content' ? 'is-muted' : 'is-warn')}" style="width:${barW}%"></div></div>
        </div>
      `;
    }).join('');

    const handle = window.UiModal.open({
      eyebrow: 'Tổng hợp kết quả mô hình ML',
      title: 'Phân bổ 5 lớp phân loại sau quét sàn',
      subtitle: `Tổng cộng ${total.toLocaleString('vi-VN')} bài review đã được mô hình phân loại`,
      size: 'md',
      icon: '∑',
      html: `
        <div class="admin-summary-modal-kpis">
          <div class="admin-summary-modal-kpi is-ok">
            <small>Review thật · Hữu ích</small>
            <strong>${usefulCount.toLocaleString('vi-VN')}</strong>
            <span>${usefulPct}% tổng số quét</span>
          </div>
          <div class="admin-summary-modal-kpi is-warn">
            <small>Review cần lưu ý / gắn cờ</small>
            <strong>${flaggedCount.toLocaleString('vi-VN')}</strong>
            <span>${flaggedPct}% tổng số quét</span>
          </div>
        </div>
        <div class="admin-summary-modal-list">${rowsHtml}</div>
      `,
      actions: [
        { label: 'Đóng', value: 'close', variant: 'ghost' },
        {
          label: 'Mở danh sách duyệt',
          value: 'approve',
          variant: 'primary',
          autofocus: true,
          onClick: () => {
            this.mlFilter.view = 'pending';
            this.mlFilter.offset = 0;
            this.switchTab('reviews');
          },
        },
      ],
    });
    return handle;
  }

  renderScanBannerHtml(scan) {
    if (!scan) return '<div data-scan-banner></div>';
    const pct = Math.max(0, Math.min(100, Number(scan.percent || 0)));
    const isRunning = Boolean(scan.running);
    const collapsed = this.isCollapsed('scan-banner');

    const compactSummary = isRunning
      ? `Đang quét ngầm ${pct.toFixed(1)}% (${scan.processed || 0}/${scan.total || 0})`
      : `Chờ quét: ${scan.unscanned_count ?? 0} · Chờ duyệt: ${scan.pending_approval_count ?? 0} · Đã gắn tag: ${scan.approved_count ?? 0}`;

    const activeVer = scan.model_version || 'V1';
    const activeAlgo = scan.model_algorithm || '';
    const activeLabel = activeAlgo ? `${activeVer} · ${activeAlgo}` : activeVer;
    const modelsList = (this.modelVersions || []).length
      ? this.modelVersions
      : [{
          version_tag: activeVer,
          algorithm_label: activeAlgo || 'Logistic Regression',
          artifact_sha256: scan.model_sha256 || '',
          metrics: {},
          is_active: true,
        }];

    const modelOptionsHtml = modelsList.map((m) => {
      const ver = String(m.version_tag || '').toUpperCase();
      const isSelected = ver === String(activeVer).toUpperCase();
      const f1Text = m.metrics?.f1 != null ? `F1 ${(Number(m.metrics.f1) * 100).toFixed(2)}%` : '';
      const shaText = m.artifact_sha256 ? `SHA ${shortHex(m.artifact_sha256, 6, 4)}` : '';
      const subParts = [f1Text, shaText, m.note || ''].filter(Boolean);
      return `
        <button type="button" role="option" aria-selected="${isSelected ? 'true' : 'false'}"
          class="admin-droplist__option ${isSelected ? 'is-selected' : ''}"
          data-action="select-model-version" data-version="${esc(ver)}">
          <span class="admin-droplist__opt-icon">${bieuTuong('ket_qua', 15)}</span>
          <span class="admin-droplist__opt-body">
            <strong>${esc(ver)} · ${esc(m.algorithm_label || m.algorithm || 'ML Model')}</strong>
            <small>${esc(subParts.join(' · ') || 'Phiên bản mô hình đã lưu')}</small>
          </span>
          ${isSelected ? '<span class="admin-drop-badge">ACTIVE</span>' : ''}
        </button>`;
    }).join('');

    return `
      <section class="admin-scan-banner ${isRunning ? 'is-running' : ''} ${collapsed ? 'is-collapsed' : ''} ${this.modelDroplistOpen ? 'has-model-open' : ''}" data-scan-banner>
        <div class="admin-scan-banner__bar" data-action="toggle-collapse-bar" data-collapse-key="scan-banner">
          <div class="admin-scan-banner__title-group">
            <span class="admin-scan-dot ${isRunning ? 'is-active' : ''}"></span>
            <strong>Trạng thái quét sàn học máy</strong>
            <span class="admin-collapse-summary">Mô hình: <b>${esc(activeVer)}</b> · ${esc(compactSummary)}</span>
          </div>
          <div class="admin-scan-banner__bar-right">
            ${isRunning && collapsed ? `
              <span class="admin-mini-progress" aria-label="Tiến độ quét ngầm">
                <i style="width:${pct}%"></i>
              </span>
            ` : ''}
            ${this.renderCollapseButton('scan-banner', collapsed)}
          </div>
        </div>

        <div class="admin-collapsible-body" ${collapsed ? 'aria-hidden="true"' : ''}>
          <div class="admin-collapsible-inner">
            <div class="admin-scan-banner__headline-row">
              <h3>${esc(scan.message || 'Sẵn sàng quét các bài review mới chưa bị gắn tag phân loại.')}</h3>
              <div class="admin-droplist admin-droplist--model ${this.modelDroplistOpen ? 'is-open' : ''}" data-model-droplist>
                <button type="button" class="admin-droplist__trigger"
                  data-action="toggle-model-droplist"
                  aria-haspopup="listbox"
                  aria-expanded="${this.modelDroplistOpen ? 'true' : 'false'}"
                  ${isRunning || this.switchingModel ? 'disabled' : ''}>
                  <span class="admin-droplist__icon">${bieuTuong('ket_qua', 15)}</span>
                  <span class="admin-droplist__label-wrap">
                    <small>MÔ HÌNH ĐANG CHẠY</small>
                    <strong>${esc(activeLabel)}</strong>
                  </span>
                  <i class="admin-droplist__caret" aria-hidden="true">▾</i>
                </button>
                <div class="admin-droplist__menu" role="listbox" aria-label="Chọn phiên bản mô hình Học máy">
                  ${modelOptionsHtml}
                </div>
              </div>
            </div>
            <div class="admin-scan-banner__top">
              <p>
                Chưa quét: <b>${scan.unscanned_count ?? 0}</b> ·
                Đã dự đoán chờ Admin duyệt: <b>${scan.pending_approval_count ?? 0}</b> ·
                Đã gắn tag chính thức: <b>${scan.approved_count ?? 0}</b> ·
                Đã từ chối quyết định ML: <b>${scan.rejected_count ?? 0}</b>
              </p>
              <div class="admin-scan-banner__actions">
                <button class="btn btn-primary" type="button" data-action="start-ml-scan" ${isRunning ? 'disabled' : ''}>
                  ${isRunning ? `Đang quét ngầm (${pct.toFixed(1)}%)…` : `Quét sàn ngay (${scan.unscanned_count ?? 0} bài mới)`}
                </button>
                ${(scan.pending_approval_count || 0) > 0 ? `
                  <button class="btn" type="button" data-action="goto-approve-ml">
                    Mở danh sách duyệt (${scan.pending_approval_count})
                  </button>
                ` : ''}
                <button class="btn btn-outline-danger" type="button" data-action="open-reset-dialog" ${isRunning ? 'disabled' : ''}>
                  Gỡ & tạo lại toàn bộ Review để quét lại
                </button>
              </div>
            </div>
            ${isRunning || (scan.total > 0 && scan.phase === 'completed') ? `
              <div class="admin-progress-wrap">
                <div class="admin-progress-track">
                  <div class="admin-progress-fill" style="width:${pct}%"></div>
                </div>
                <span class="admin-progress-label">${scan.processed || 0} / ${scan.total || 0} review (${pct.toFixed(1)}%)</span>
              </div>
            ` : ''}
            ${this.renderScanCompactSummaryHtml(scan)}
          </div>
        </div>
      </section>
    `;
  }

  renderSectionBar(d) {
    const meta = ADMIN_TABS[this.activeTab] || ADMIN_TABS.overview;
    const c = d.counts || {};
    const badgeFor = (key) => {
      if (key === 'reviews' && c.pending_approval > 0) {
        return `<span class="admin-drop-badge">${c.pending_approval}</span>`;
      }
      if (key === 'complaints' && c.open_complaints > 0) {
        return `<span class="admin-drop-badge is-warn">${c.open_complaints}</span>`;
      }
      return '';
    };

    return `
      <section class="admin-section-bar">
        <div class="admin-section-bar__info">
          <span class="admin-section-bar__icon">${bieuTuong(meta.icon, 18)}</span>
          <div class="admin-section-bar__text">
            <h2>${esc(meta.title)}</h2>
            <p>${esc(meta.desc)}</p>
          </div>
        </div>

        <div class="admin-section-bar__controls">
          <div class="admin-quick-chips">
            <span class="admin-quick-chip ${c.pending_approval > 0 ? 'is-accent' : ''}">
              Chờ duyệt ML: <b>${c.pending_approval ?? 0}</b>
            </span>
            <span class="admin-quick-chip ${c.open_complaints > 0 ? 'is-warn' : ''}">
              Report mở: <b>${c.open_complaints ?? 0}</b>
            </span>
          </div>

          <div class="admin-droplist ${this.droplistOpen ? 'is-open' : ''}" data-admin-droplist>
            <button type="button" class="admin-droplist__trigger"
              data-action="toggle-section-droplist"
              aria-haspopup="listbox"
              aria-expanded="${this.droplistOpen ? 'true' : 'false'}">
              <span class="admin-droplist__icon">${bieuTuong(meta.icon, 16)}</span>
              <span class="admin-droplist__label-wrap">
                <small>PHÂN KHU LÀM VIỆC</small>
                <strong>${esc(meta.shortLabel)}</strong>
              </span>
              ${badgeFor(this.activeTab)}
              <i class="admin-droplist__caret" aria-hidden="true">▾</i>
            </button>

            <div class="admin-droplist__menu" role="listbox" aria-label="Chọn phân khu quản trị">
              ${Object.entries(ADMIN_TABS).map(([key, item]) => {
                const active = key === this.activeTab;
                return `
                  <button type="button" role="option" aria-selected="${active ? 'true' : 'false'}"
                    class="admin-droplist__option ${active ? 'is-selected' : ''}"
                    data-action="select-section-droplist" data-tab="${key}">
                    <span class="admin-droplist__opt-icon">${bieuTuong(item.icon, 16)}</span>
                    <span class="admin-droplist__opt-body">
                      <strong>${esc(item.shortLabel)}</strong>
                      <small>${esc(item.desc)}</small>
                    </span>
                    ${badgeFor(key)}
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        </div>
      </section>
    `;
  }

  renderWorkspace() {
    if (!this.user || !this.dashboard) return;
    const d = this.dashboard;
    const initials = (this.user.display_name || 'AD')
      .split(/\s+/)
      .map((w) => w[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();

    this.root.innerHTML = `
      <div class="admin-dashboard">
        <section class="admin-account-head">
          <div class="admin-account-card">
            <div class="admin-avatar admin-avatar-lg">${esc(initials)}</div>
            <div class="admin-account-info">
              <p class="admin-account-eyebrow">QUẢN TRỊ VIÊN ĐỊNH DANH BLOCKCHAIN</p>
              <h2>${esc(this.user.display_name)}</h2>
              <p class="admin-account-meta">
                ${esc(this.user.email)} · Ví: <code>${esc(shortHex(this.user.wallet_address, 10, 8))}</code> ·
                Identity Hash: <code>${esc(shortHex(this.user.identity_hash, 12, 8))}</code>
              </p>
            </div>
            <div class="admin-account-tools">
              <a class="btn" href="/marketplace/" target="_blank" rel="noopener"
                 data-ui-open-title="Mở giao diện Khách hàng (Sàn giả lập)"
                 data-ui-open-message="Bạn muốn mở trang mua sắm khách hàng ở tab mới hay đi tới ngay trong tab này?">Mở giao diện Khách hàng ↗</a>
              <button class="btn" type="button" data-action="refresh-all">Làm mới dữ liệu</button>
              <button class="admin-logout admin-logout-lg" type="button" data-action="logout">Đăng xuất</button>
            </div>
          </div>
          <div id="admin-feedback" class="admin-feedback" aria-live="polite"></div>
        </section>

        ${this.renderScanBannerHtml(d.scan_status)}

        ${this.renderSectionBar(d)}

        <section class="admin-tab-panel" ${this.activeTab === 'overview' ? '' : 'hidden'}>
          ${this.renderOverviewTab(d)}
        </section>

        <section class="admin-tab-panel" ${this.activeTab === 'reviews' ? '' : 'hidden'}>
          <div id="admin-ml-container">
            ${this.renderMlApprovalInner()}
          </div>
        </section>

        <section class="admin-tab-panel" ${this.activeTab === 'complaints' ? '' : 'hidden'}>
          <div id="admin-complaints-container">
            ${this.renderComplaintsTab(d)}
          </div>
        </section>

        <section class="admin-tab-panel" ${this.activeTab === 'provenance' ? '' : 'hidden'}>
          <div id="admin-prov-container">
            ${this.renderProvenanceInner()}
          </div>
        </section>
      </div>

      <dialog id="admin-complaint-dialog" class="ui-modal ui-modal--md admin-dialog admin-sim-dialog">
        <header class="ui-modal__head">
          <span class="ui-modal__icon" aria-hidden="true">&#9878;</span>
          <div class="ui-modal__titles">
            <p class="ui-modal__eyebrow">Quản trị &middot; Xử lý khiếu nại</p>
            <h2 class="ui-modal__title" id="complaint-dialog-title">Phê duyệt Report từ khách hàng</h2>
            <p class="ui-modal__sub">Quyết định của Admin sẽ được lưu vết bất biến vào chuỗi Provenance</p>
          </div>
          <button class="ui-modal__close" type="button" data-ui-close aria-label="Đóng">&times;</button>
        </header>
        <form class="admin-dialog-form" data-form="resolve-complaint">
          <div class="ui-modal__body ui-modal__body--flush" style="display:grid;gap:14px">
            <input type="hidden" name="complaint_id" />
            <label>Quyết định phê duyệt
              <select name="status" class="admin-control">
                <option value="resolved">Chấp thuận Report (Xác nhận vi phạm / Cập nhật tag)</option>
                <option value="dismissed">Bác bỏ Report (Giữ nguyên bài review)</option>
                <option value="reviewing">Đánh dấu Đang xác minh thêm</option>
              </select>
            </label>
            <label>Gắn / Cập nhật Tag phân loại chính thức cho bài review (khi chấp thuận)
              <select name="assign_ml_category" class="admin-control">
                <option value="">-- Giữ nguyên tag hiện tại --</option>
                <option value="suspected_fake">Nghi review giả</option>
                <option value="suspected_bot_boost">Nghi bot · Nâng sao</option>
                <option value="spam_duplicate">Spam · Trùng lặp</option>
                <option value="low_content">Ít nội dung</option>
                <option value="genuine">Review thật · Hữu ích</option>
              </select>
            </label>
            <label class="admin-check-inline">
              <input type="checkbox" name="remove_review" value="1" />
              <span>Ẩn luôn bài review vi phạm khỏi trang bán hàng (vẫn giữ bằng chứng hash trên chuỗi)</span>
            </label>
            <label>Ghi chú xử lý lưu lên Provenance
              <input name="resolution_note" type="text" placeholder="Ví dụ: Đã đối chiếu lịch sử tài khoản và xác nhận spam..." required />
            </label>
          </div>
          <footer class="ui-modal__foot">
            <button class="ui-btn ui-btn--ghost" type="button" data-ui-close>Hủy</button>
            <button class="ui-btn ui-btn--primary" type="submit">Lưu quyết định phê duyệt</button>
          </footer>
        </form>
      </dialog>
    `;

    ganVienThuoc(this.root);
  }

  getFilteredNotices(d) {
    return (d.notifications || []).filter((n) => {
      if (n.hidden) return false;
      if (this.noticeFilter === 'ml') return n.event_type === 'ml_scan_report' || n.event_type === 'ml_approved' || n.event_type === 'reviews_reset';
      if (this.noticeFilter === 'complaint') return String(n.event_type || '').startsWith('complaint');
      if (this.noticeFilter === 'saved') return Boolean(n.saved);
      return true;
    });
  }

  renderOverviewNoticesCardBody(d) {
    const notices = this.getFilteredNotices(d);
    if (notices.length === 0) {
      return '<div class="admin-card-body"><div class="admin-empty">Chưa có thông báo nào trong mục này.</div></div>';
    }
    const size = Math.max(1, Number(this.noticePager.size) || 10);
    const totalPages = Math.max(1, Math.ceil(notices.length / size));
    const page = Math.min(totalPages, Math.max(1, Number(this.noticePager.page) || 1));
    this.noticePager.page = page;
    const start = (page - 1) * size;
    const pageItems = notices.slice(start, start + size);

    const pagerHtml = taoThanhPhanTrang({
      trang: page,
      tongTrang: totalPages,
      batDau: start,
      tongKetQua: notices.length,
      kichThuoc: size,
      nhan: 'thông báo',
      khoa: 'admin-notices',
      cacKichThuoc: [6, 10, 20, 50],
    });

    return `
      <div class="admin-card-body">
        <div class="admin-notices" data-notice-list>
          ${pageItems.map((n) => `
            <div class="admin-notice ${n.is_read ? '' : 'is-unread'}">
              <div class="admin-mark">${n.event_type === 'ml_scan_report' ? 'ML' : (String(n.event_type).startsWith('complaint') ? '!' : '#')}</div>
              <div class="admin-notice-main">
                <strong>
                  ${esc(n.title)}
                  ${!n.is_read ? '<span class="orbit-new">MỚI</span>' : ''}
                  ${n.saved ? '<span class="orbit-saved">ĐÃ LƯU</span>' : ''}
                </strong>
                <p>${esc(n.message)}</p>
                <div class="admin-notice-foot">
                  <time>${esc(formatTime(n.created_at))}</time>
                  <div class="admin-row-actions">
                    ${n.query_link ? `
                      <button class="admin-action is-primary-link" type="button"
                        data-action="follow-notice-link"
                        data-notice-id="${n.id}"
                        data-target-tab="${esc(n.query_link.tab)}"
                        data-link-params='${esc(JSON.stringify(n.query_link.params || {}))}'>
                        ${esc(n.query_link.label)} →
                      </button>
                    ` : ''}
                    <button class="admin-action" type="button" data-action="toggle-save-notice" data-notice-id="${n.id}" data-saved="${n.saved ? '1' : '0'}">
                      ${n.saved ? 'Bỏ lưu' : 'Lưu'}
                    </button>
                    <button class="admin-action is-danger" type="button" data-action="hide-notice" data-notice-id="${n.id}">
                      Ẩn
                    </button>
                  </div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
      ${pagerHtml}
    `;
  }

  renderOverviewTab(d) {
    const c = d.counts || {};
    const official = d.official_tag_counts || {};
    const pendingProp = d.pending_proposed_counts || {};
    const maxCount = Math.max(
      1,
      ...Object.keys(TAG_META).map((k) => (official[k] || 0) + (pendingProp[k] || 0))
    );

    const covCollapsed = this.isCollapsed('ml-coverage');
    const notCollapsed = this.isCollapsed('admin-notices-card');
    const allNotices = this.getFilteredNotices(d);
    const unreadCount = allNotices.filter((n) => !n.is_read).length;

    return `
      <div class="admin-stats">
        <article class="admin-stat">
          <div class="admin-stat-label">Tổng Review trên sàn</div>
          <div class="admin-stat-value">${c.total_reviews ?? 0}</div>
          <div class="admin-stat-meta">${c.prediction_batches ?? 0} lô Merkle · ${c.provenance_records ?? 0} bản ghi chuỗi</div>
        </article>
        <article class="admin-stat">
          <div class="admin-stat-label">Chưa quét ML</div>
          <div class="admin-stat-value">${c.unscanned_reviews ?? 0}</div>
          <div class="admin-stat-meta">Chỉ quét 1 lần duy nhất cho bài mới</div>
        </article>
        <article class="admin-stat">
          <div class="admin-stat-label">Chờ Admin phê duyệt</div>
          <div class="admin-stat-value">${c.pending_approval ?? 0}</div>
          <div class="admin-stat-meta">Đã dự đoán & check sẵn danh sách</div>
        </article>
        <article class="admin-stat">
          <div class="admin-stat-label">Đã duyệt · Gắn tag ML</div>
          <div class="admin-stat-value">${c.approved_reviews ?? 0}</div>
          <div class="admin-stat-meta">Đang phục vụ bộ lọc của Khách hàng</div>
        </article>
        <article class="admin-stat">
          <div class="admin-stat-label">Từ chối quyết định ML</div>
          <div class="admin-stat-value">${c.rejected_reviews ?? 0}</div>
          <div class="admin-stat-meta">Admin bỏ check · Không quét lại</div>
        </article>
        <article class="admin-stat">
          <div class="admin-stat-label">Report KH chờ duyệt</div>
          <div class="admin-stat-value">${c.open_complaints ?? 0}</div>
          <div class="admin-stat-meta">Khiếu nại cần Admin xác minh</div>
        </article>
      </div>

      <div class="admin-overview-breathing" aria-hidden="true">
        <span class="admin-overview-divider"></span>
      </div>

      <div class="admin-grid admin-overview-grid">
        <article class="admin-card admin-span-5 ${covCollapsed ? 'is-collapsed' : ''}" data-collapsible-card="ml-coverage">
          <div class="admin-card-head admin-card-head--collapsible">
            <div class="admin-card-head__main">
              <h3 title="Độ phủ sóng 5 lớp phân loại của Mô hình Học máy">Độ phủ sóng 5 lớp phân loại của Mô hình Học máy</h3>
              <p class="admin-collapse-sub" title="${covCollapsed
                ? `Tóm tắt: ${c.approved_reviews ?? 0} đã gắn tag · ${c.pending_approval ?? 0} chờ duyệt`
                : 'Số lượng bài review đã được Admin duyệt gắn tag chính thức và số bài đang chờ duyệt'}">
                ${covCollapsed
                  ? `Tóm tắt: ${c.approved_reviews ?? 0} đã gắn tag · ${c.pending_approval ?? 0} chờ duyệt`
                  : 'Số lượng bài review đã được Admin duyệt gắn tag chính thức và số bài đang chờ duyệt'}
              </p>
            </div>
            ${this.renderCollapseButton('ml-coverage', covCollapsed)}
          </div>
          <div class="admin-collapsible-body" ${covCollapsed ? 'aria-hidden="true"' : ''}>
            <div class="admin-collapsible-inner">
              <div class="admin-card-body">
                <div class="admin-bars">
                  ${Object.entries(TAG_META).map(([cat, info]) => {
                    const approvedVal = official[cat] || 0;
                    const pendingVal = pendingProp[cat] || 0;
                    const totalVal = approvedVal + pendingVal;
                    const widthPct = Math.round((totalVal / maxCount) * 100);
                    const toneClass = cat === 'genuine' ? '' : (cat === 'low_content' ? 'is-muted' : 'is-warn');
                    return `
                      <div class="admin-class-row">
                        <div class="admin-class-row__head">
                          <button type="button" class="admin-link-btn" data-action="filter-ml-by-cat" data-category="${cat}">
                            ${esc(info.label)}
                          </button>
                          <span><b>${approvedVal}</b> đã gắn tag · <em>${pendingVal} chờ duyệt</em></span>
                        </div>
                        <div class="admin-bar-track">
                          <div class="admin-bar-fill ${toneClass}" style="width:${widthPct}%"></div>
                        </div>
                      </div>
                    `;
                  }).join('')}
                </div>

                ${(d.recent_batches || []).length ? `
                  <div class="admin-subblock">
                    <h4>Các lô quét ML gần nhất (Merkle v2)</h4>
                    <div class="admin-mini-list">
                      ${d.recent_batches.slice(0, 5).map((b) => `
                        <div class="admin-mini-item">
                          <div>
                            <strong>${esc(b.batch_key)}</strong>
                            <small>Model: <b>${esc(b.model_version || 'V1')}</b> · ${b.review_count} review · Root: <code>${esc(shortHex(b.merkle_root, 10, 6))}</code></small>
                          </div>
                          <button class="admin-action" type="button" data-action="open-batch-approval" data-batch-id="${b.id}">
                            ${b.pending_count > 0 ? `Duyệt (${b.pending_count})` : 'Xem lô'}
                          </button>
                        </div>
                      `).join('')}
                    </div>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        </article>

        <article class="admin-card admin-span-7 ${notCollapsed ? 'is-collapsed' : ''}" data-collapsible-card="admin-notices-card">
          <div class="admin-card-head admin-card-head--collapsible">
            <div class="admin-card-head__main">
              <h3 title="Thông báo quản trị & Đường dẫn truy vấn trực tiếp">Thông báo quản trị & Đường dẫn truy vấn trực tiếp</h3>
              <p class="admin-collapse-sub" title="${notCollapsed
                ? `Tóm tắt: ${unreadCount} thông báo chưa đọc / tổng ${allNotices.length} thông báo`
                : 'Mỗi thông báo đính kèm liên kết mở thẳng lô duyệt ML, report hoặc truy vấn nguồn gốc bài review / khách hàng'}">
                ${notCollapsed
                  ? `Tóm tắt: ${unreadCount} thông báo chưa đọc / tổng ${allNotices.length} thông báo`
                  : 'Mỗi thông báo đính kèm liên kết mở thẳng lô duyệt ML, report hoặc truy vấn nguồn gốc bài review / khách hàng'}
              </p>
            </div>
            <div class="notice-actions">
              ${!notCollapsed ? `
                <select class="admin-control" data-change="notice-filter">
                  <option value="all" ${this.noticeFilter === 'all' ? 'selected' : ''}>Tất cả thông báo</option>
                  <option value="ml" ${this.noticeFilter === 'ml' ? 'selected' : ''}>Báo cáo quét & Duyệt ML</option>
                  <option value="complaint" ${this.noticeFilter === 'complaint' ? 'selected' : ''}>Report từ khách hàng</option>
                  <option value="saved" ${this.noticeFilter === 'saved' ? 'selected' : ''}>Thông báo đã lưu</option>
                </select>
                <button class="btn" type="button" data-action="mark-all-notices-read">Đọc tất cả</button>
              ` : ''}
              ${this.renderCollapseButton('admin-notices-card', notCollapsed)}
            </div>
          </div>
          <div class="admin-collapsible-body" ${notCollapsed ? 'aria-hidden="true"' : ''}>
            <div class="admin-collapsible-inner" id="admin-notices-inner">
              ${this.renderOverviewNoticesCardBody(d)}
            </div>
          </div>
        </article>
        ${this.renderSimulationCard(d.simulation)}
      </div>
    `;
  }

  renderSimulationCard(sim) {
    const s = sim || {};
    const enabled = Boolean(s.enabled);
    const curCust = Number(s.sim_customers || 0);
    const maxCust = Number(s.max_customers || 100);
    const recent = Array.isArray(s.recent_events) ? s.recent_events : [];

    const rowsHtml = recent.length
      ? recent.slice(0, 8).map((ev) => {
          if (ev.kind === 'cycle_reset') {
            return `
              <div style="padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft);font-size:12.5px">
                <strong>Reset vòng giả lập:</strong> ${esc(ev.message || '')}
              </div>`;
          }
          const isNew = ev.kind === 'register_and_review';
          return `
            <div style="padding:10px 12px;border:1px solid var(--line);border-radius:10px;background:var(--surface-soft);display:grid;gap:4px;font-size:12.5px">
              <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
                <strong>${esc(ev.display_name || 'Khách giả lập')} <span style="font-weight:400;color:var(--muted)">(${esc(ev.email || '')})</span></strong>
                <span class="chip chip-sm">${isNew ? 'Đăng ký mới + Mua + Review' : 'Mua hàng + Review'}</span>
              </div>
              <div style="color:var(--muted)">
                Đơn #${esc(ev.order_id)} · ${esc(ev.product_name || '')} · Review #${esc(ev.review_id)} (${esc(ev.rating)}★ · <i>Chưa quét ML</i>)
              </div>
              <div style="font-style:italic">“${esc(ev.content || '')}”</div>
              <div style="font-family:Consolas,monospace;font-size:11.5px;color:var(--muted);word-break:break-all">
                Wallet: <b>${esc(ev.wallet_address || '—')}</b> · Identity SHA-256: ${esc((ev.identity_hash || '').slice(0, 20))}…
                ${ev.password_hash_preview ? `<br>PBKDF2 (120k vòng): ${esc(ev.password_hash_preview)} · Seed: ${esc(ev.seed || '')}` : ''}
              </div>
            </div>`;
        }).join('')
      : '<div style="font-size:12.5px;color:var(--muted)">Chưa có lượt giả lập nào được ghi nhận trong phiên này. Bấm "Chạy thử 1 lượt ngay" để xem trực tiếp quá trình đăng ký & băm định danh.</div>';

    return `
      <article class="admin-card" style="grid-column:1 / -1">
        <div class="admin-card-head" style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
          <div>
            <h3>Bộ giả lập khách hàng &amp; Định danh Blockchain (${esc(s.rate_per_hour || 100)} review/giờ)</h3>
            <p class="admin-collapse-sub">
              Trạng thái: <b>${enabled ? 'Đang chạy ngầm (~36s/lượt)' : 'Đang tạm dừng'}</b>
              · Tài khoản giả lập: <b>${curCust} / ${maxCust}</b> (tự reset khi đạt ${maxCust})
              · Đã sinh: <b>${Number(s.total_reviews_created || 0)}</b> review · Reset: <b>${Number(s.reset_count || 0)}</b> vòng
            </p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button class="btn btn-primary" type="button" data-action="sim-step-now">Chạy thử 1 lượt ngay (Đăng ký mới + Mua + Review)</button>
            <button class="btn" type="button" data-action="sim-toggle">${enabled ? 'Tạm dừng giả lập' : 'Bật lại giả lập'}</button>
          </div>
        </div>
        <div style="display:grid;gap:8px;margin-top:10px;max-height:360px;overflow:auto">
          ${rowsHtml}
        </div>
      </article>`;
  }

  refreshNoticesCardOnly() {
    const inner = this.root?.querySelector('#admin-notices-inner');
    if (!inner || !this.dashboard) return;
    inner.innerHTML = this.renderOverviewNoticesCardBody(this.dashboard);
    ganVienThuoc(inner);
    kichHoatChuyenTrang(inner.querySelector('[data-notice-list]'), this.noticePager.direction, false);
  }

  async loadPendingMl(animate = true) {
    const container = this.root?.querySelector('#admin-ml-container');
    if (container) {
      datTrangThaiTaiPhanTrang(container, 'admin-ml', true);
    }
    this.mlData = await this.api(`/admin/ml/pending?${this.buildPendingMlQuery()}`);
    if (container) {
      container.innerHTML = this.renderMlApprovalInner();
      ganVienThuoc(container);
      if (animate) {
        kichHoatChuyenTrang(container.querySelector('[data-ml-table]'), this.mlFilter.direction, true);
      }
    }
  }

  renderMlApprovalInner() {
    const data = this.mlData || { items: [], total: 0, limit: 10, offset: 0 };
    const items = data.items || [];
    const isPendingView = this.mlFilter.view === 'pending';

    const pageIds = items.map((it) => it.id);
    const checkedOnPage = pageIds.filter((id) => !this.excludedIds.has(id));
    const uncheckedOnPage = pageIds.filter((id) => this.excludedIds.has(id));
    const allPageChecked = pageIds.length > 0 && checkedOnPage.length === pageIds.length;

    const batches = this.dashboard?.recent_batches || [];
    const size = Math.max(1, Number(data.limit || this.mlFilter.limit) || 10);
    const totalPages = Math.max(1, Math.ceil((data.total || 0) / size));
    const currentPage = Math.floor((data.offset || 0) / size) + 1;

    const pagerHtml = items.length > 0
      ? taoThanhPhanTrang({
          trang: currentPage,
          tongTrang: totalPages,
          batDau: data.offset || 0,
          tongKetQua: data.total || 0,
          kichThuoc: size,
          nhan: 'review',
          khoa: 'admin-ml',
          chonKichThuoc: !this.mlFilter.expandedAllForProduct,
          cacKichThuoc: [10, 20, 50],
        })
      : '';

    return `
      <article class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>
              ${this.mlFilter.productId && data.selected_product
                ? `Review của sản phẩm: ${esc(data.selected_product.shop_name)} · ${esc(data.selected_product.name)}`
                : 'Danh sách tổng hợp kết quả dự đoán của Mô hình Học máy'}
            </h3>
            <p>
              ${this.mlFilter.expandedAllForProduct
                ? `Đang mở toàn bộ ${items.length}/${data.total} bài review gắn cho sản phẩm này.`
                : `Mặc định thu gọn ${size} bài review mỗi trang (Tổng khớp bộ lọc: ${data.total} bài). Muốn xem toàn bộ review của 1 sản phẩm, bấm vào đường dẫn dưới tên sản phẩm.`}
            </p>
          </div>
          ${this.mlFilter.productId ? `
            <button class="btn" type="button" data-action="clear-ml-product-filter">← Quay lại danh sách toàn sàn</button>
          ` : ''}
        </div>

        <div class="admin-card-body">
          <div class="admin-toolbar-stack">
            <div class="admin-toolbar-row">
              <div class="admin-filters">
                <select class="admin-control" data-change="ml-view">
                  <option value="pending" ${this.mlFilter.view === 'pending' ? 'selected' : ''}>Chờ Admin duyệt (Check sẵn)</option>
                  <option value="approved" ${this.mlFilter.view === 'approved' ? 'selected' : ''}>Đã phê duyệt & Gắn tag</option>
                  <option value="rejected" ${this.mlFilter.view === 'rejected' ? 'selected' : ''}>Đã từ chối quyết định ML</option>
                </select>

                <select class="admin-control" data-change="ml-category">
                  <option value="all" ${this.mlFilter.category === 'all' ? 'selected' : ''}>Tất cả 5 lớp phân loại</option>
                  ${Object.entries(TAG_META).map(([k, v]) => `
                    <option value="${k}" ${this.mlFilter.category === k ? 'selected' : ''}>${esc(v.label)}</option>
                  `).join('')}
                </select>

                <select class="admin-control" data-change="ml-batch">
                  <option value="">Tất cả các lô quét ML</option>
                  ${batches.map((b) => `
                    <option value="${b.id}" ${String(this.mlFilter.batchId) === String(b.id) ? 'selected' : ''}>
                      ${esc(b.batch_key)} (${b.review_count} bài)
                    </option>
                  `).join('')}
                </select>

                <input class="admin-control admin-search" type="search" data-input="ml-q"
                  value="${esc(this.mlFilter.q)}" placeholder="Tìm nội dung, Shop, sản phẩm, tên KH…" />
                <button class="btn" type="button" data-action="apply-ml-search">Lọc</button>
              </div>
            </div>

            ${isPendingView && items.length > 0 ? `
              <div class="admin-toolbar-row admin-selection-bar">
                <div class="admin-selection-info">
                  <button class="btn" type="button" data-action="toggle-page-checks">
                    ${allPageChecked ? 'Bỏ chọn tất cả trên trang' : 'Chọn tất cả trên trang'}
                  </button>
                  <span class="admin-selection-summary">
                    Trang này: <b>${checkedOnPage.length}</b> bài giữ check (Duyệt gắn tag) ·
                    <b class="is-danger-text">${uncheckedOnPage.length}</b> bài bỏ check (Từ chối quyết định ML)
                    ${this.excludedIds.size > 0 ? ` · Tổng bỏ check đã ghi nhớ: <b>${this.excludedIds.size}</b>` : ''}
                  </span>
                </div>
                <div class="admin-bulk-actions">
                  <button class="btn btn-primary" type="button" data-action="approve-current-page">
                    Phê duyệt ${pageIds.length} bài đang hiển thị
                  </button>
                  ${data.total > pageIds.length ? `
                    <button class="btn btn-accent-solid" type="button" data-action="approve-all-filtered">
                      Phê duyệt toàn bộ ${data.total} bài khớp bộ lọc
                    </button>
                  ` : ''}
                </div>
              </div>
            ` : ''}
          </div>

          ${items.length === 0 ? `
            <div class="admin-empty" style="margin-top:14px">
              ${isPendingView
                ? 'Hiện không có bài review nào chờ duyệt trong bộ lọc này. Hãy bấm "Quét sàn ngay" nếu có review mới chưa phân loại.'
                : 'Không có bài review nào khớp điều kiện lọc.'}
            </div>
          ` : `
            <div class="table-wrap" style="margin-top:14px">
              <table class="admin-table" data-ml-table>
                <thead>
                  <tr>
                    ${isPendingView ? '<th style="width:44px">Duyệt</th>' : ''}
                    <th>Bài Review & Lý do Mô hình ML</th>
                    <th>Shop & Sản phẩm được đánh giá</th>
                    <th>Khách hàng (Blockchain ID)</th>
                    <th>Dự đoán ML / Tag chính thức</th>
                    <th>Nguồn gốc</th>
                  </tr>
                </thead>
                <tbody>
                  ${items.map((item) => {
                    const isChecked = !this.excludedIds.has(item.id);
                    const probPct = item.ml_probability != null ? `${(item.ml_probability * 100).toFixed(1)}%` : '—';
                    return `
                      <tr class="${isPendingView && !isChecked ? 'is-unchecked-row' : ''}">
                        ${isPendingView ? `
                          <td>
                            <input type="checkbox" class="admin-row-check"
                              data-check-review="${item.id}" ${isChecked ? 'checked' : ''}
                              aria-label="Chọn duyệt bài review #${item.id}" />
                          </td>
                        ` : ''}
                        <td class="admin-cell-content">
                          <div class="admin-cell-title">
                            Review #${item.id} · <span class="admin-stars">${starsText(item.rating)}</span> (${item.rating}/5)
                          </div>
                          <p class="admin-review-snippet">${esc(item.content)}</p>
                          ${(item.reasons || []).length ? `
                            <small class="admin-cell-sub">Lý do ML: ${esc(item.reasons.join(' · '))}</small>
                          ` : ''}
                        </td>
                        <td>
                          <div class="admin-shop-tag">${esc(item.shop_name)}</div>
                          <div class="admin-cell-title">${esc(item.product_name)}</div>
                          ${item.product_id ? `
                            <button type="button" class="admin-product-all-link"
                              data-action="view-all-product-reviews-ml"
                              data-product-id="${item.product_id}">
                              Xem toàn bộ ${item.product_total_reviews} review gắn cho sản phẩm →
                            </button>
                          ` : ''}
                        </td>
                        <td>
                          <button type="button" class="admin-link-btn" data-action="inspect-user" data-user-id="${item.user_id || ''}">
                            ${esc(item.author)}
                          </button>
                          <span class="admin-cell-sub">Ví: <code>${esc(shortHex(item.author_wallet, 8, 6))}</code></span>
                        </td>
                        <td>
                          ${isPendingView
                            ? `
                              ${isChecked
                                ? tagBadge(item.ml_proposed_category, 'approved', 'Dự kiến')
                                : '<span class="admin-badge is-danger">Bỏ check → Từ chối quyết định ML</span>'}
                              <span class="admin-cell-sub">Xác suất nghi giả: <b>${probPct}</b></span>
                            `
                            : `
                              ${tagBadge(item.ml_category, item.moderation_status)}
                              <span class="admin-cell-sub">Dự đoán gốc: ${esc(item.ml_proposed_label)} (${probPct})</span>
                            `}
                        </td>
                        <td>
                          <div class="admin-row-actions">
                            <button class="admin-action" type="button" data-action="inspect-review" data-review-id="${item.id}">
                              Truy vấn #${item.id}
                            </button>
                          </div>
                          <span class="admin-cell-sub"><code>${esc(shortHex(item.normalized_hash, 8, 6))}</code></span>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
        ${pagerHtml}
      </article>
    `;
  }

  renderComplaintsTab(d) {
    const allComplaints = d.complaints || [];
    const filtered = allComplaints.filter((c) => {
      if (this.complaintFilter === 'all') return true;
      if (this.complaintFilter === 'open') return c.status === 'open' || c.status === 'reviewing';
      return c.status === this.complaintFilter;
    });

    const size = Math.max(1, Number(this.complaintPager.size) || 10);
    const totalPages = Math.max(1, Math.ceil(filtered.length / size));
    const page = Math.min(totalPages, Math.max(1, Number(this.complaintPager.page) || 1));
    this.complaintPager.page = page;
    const start = (page - 1) * size;
    const list = filtered.slice(start, start + size);

    const pagerHtml = filtered.length > 0
      ? taoThanhPhanTrang({
          trang: page,
          tongTrang: totalPages,
          batDau: start,
          tongKetQua: filtered.length,
          kichThuoc: size,
          nhan: 'report',
          khoa: 'admin-complaints',
          cacKichThuoc: [10, 20, 50],
        })
      : '';

    return `
      <article class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>Danh sách Report từ Khách hàng</h3>
            <p>Đối chiếu nguồn gốc bài review bị khiếu nại và phê duyệt xử lý có lưu vết Provenance</p>
          </div>
          <div class="admin-filters">
            <select class="admin-control" data-change="complaint-filter">
              <option value="open" ${this.complaintFilter === 'open' ? 'selected' : ''}>Chờ xử lý / Đang xác minh</option>
              <option value="resolved" ${this.complaintFilter === 'resolved' ? 'selected' : ''}>Đã chấp thuận Report</option>
              <option value="dismissed" ${this.complaintFilter === 'dismissed' ? 'selected' : ''}>Đã bác bỏ Report</option>
              <option value="all" ${this.complaintFilter === 'all' ? 'selected' : ''}>Tất cả Report</option>
            </select>
          </div>
        </div>
        <div class="admin-card-body">
          ${list.length === 0 ? '<div class="admin-empty">Không có report nào trong trạng thái này.</div>' : `
            <div class="table-wrap">
              <table class="admin-table" data-complaints-table>
                <thead>
                  <tr>
                    <th>Mã Report</th>
                    <th>Shop & Sản phẩm</th>
                    <th>Nội dung Review bị báo cáo</th>
                    <th>Lý do & Người gửi Report</th>
                    <th>Trạng thái</th>
                    <th>Thao tác quản trị</th>
                  </tr>
                </thead>
                <tbody>
                  ${list.map((c) => `
                    <tr>
                      <td>
                        <div class="admin-cell-title">Report #${c.id}</div>
                        <span class="admin-cell-sub">${esc(formatTime(c.created_at))}</span>
                      </td>
                      <td>
                        <div class="admin-shop-tag">${esc(c.shop_name)}</div>
                        <div class="admin-cell-title">${esc(c.product_name)}</div>
                        ${c.product_id ? `
                          <button type="button" class="admin-product-all-link" data-action="inspect-product" data-product-id="${c.product_id}">
                            Truy vấn sản phẩm →
                          </button>
                        ` : ''}
                      </td>
                      <td class="admin-cell-content">
                        <div class="admin-cell-title">Review #${c.review_id || '—'} · ${tagBadge(c.review_ml_category, c.review_moderation_status)}</div>
                        <p class="admin-review-snippet">${esc(c.content_snapshot)}</p>
                        <span class="admin-cell-sub">Hash: <code>${esc(shortHex(c.review_hash, 10, 8))}</code></span>
                      </td>
                      <td class="admin-cell-content">
                        <p class="admin-review-snippet"><b>Lý do:</b> ${esc(c.reason)}</p>
                        <span class="admin-cell-sub">
                          Người báo cáo:
                          ${c.submitted_by_id
                            ? `<button type="button" class="admin-link-btn" data-action="inspect-user" data-user-id="${c.submitted_by_id}">${esc(c.submitted_by)}</button>`
                            : esc(c.submitted_by)}
                          (${esc(shortHex(c.submitted_by_wallet, 8, 6))})
                        </span>
                        ${c.resolution_note ? `<span class="admin-cell-sub">Phản hồi Admin: ${esc(c.resolution_note)}</span>` : ''}
                      </td>
                      <td>
                        <span class="admin-badge ${c.status === 'resolved' ? 'is-ok' : (c.status === 'dismissed' ? 'is-muted' : 'is-warn')}">
                          ${esc(c.status)}
                        </span>
                      </td>
                      <td>
                        <div class="admin-row-actions">
                          ${c.review_id ? `
                            <button class="admin-action" type="button" data-action="inspect-review" data-review-id="${c.review_id}">
                              Nguồn gốc Review
                            </button>
                          ` : ''}
                          <button class="admin-action is-primary-link" type="button"
                            data-action="open-complaint-modal"
                            data-complaint-id="${c.id}"
                            data-current-cat="${esc(c.review_ml_category || '')}">
                            Phê duyệt Report
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
        ${pagerHtml}
      </article>
    `;
  }

  refreshComplaintsOnly() {
    const container = this.root?.querySelector('#admin-complaints-container');
    if (!container || !this.dashboard) return;
    container.innerHTML = this.renderComplaintsTab(this.dashboard);
    ganVienThuoc(container);
    kichHoatChuyenTrang(container.querySelector('[data-complaints-table]'), this.complaintPager.direction, true);
  }

  async runProvenanceQuery(overrides = {}, animate = true) {
    Object.assign(this.provQuery, overrides);
    const container = this.root?.querySelector('#admin-prov-container');
    if (container) {
      datTrangThaiTaiPhanTrang(container, '', true);
    }
    const qs = new URLSearchParams({
      limit: String(this.provQuery.limit || 10),
      offset: String(this.provQuery.offset || 0),
    });
    if (this.provQuery.reviewId) qs.set('review_id', String(this.provQuery.reviewId));
    else if (this.provQuery.productId) qs.set('product_id', String(this.provQuery.productId));
    else if (this.provQuery.userId) qs.set('user_id', String(this.provQuery.userId));
    else if (this.provQuery.q) qs.set('q', this.provQuery.q);

    this.provResult = await this.api(`/admin/provenance/query?${qs.toString()}`);
    if (container) {
      container.innerHTML = this.renderProvenanceInner();
      ganVienThuoc(container);
      if (animate) {
        kichHoatChuyenTrang(container.querySelector('[data-prov-table]'), this.provQuery.direction, true);
      }
    }
  }

  renderProvenanceInner() {
    const res = this.provResult;
    return `
      <article class="admin-card">
        <div class="admin-card-head">
          <div>
            <h3>Cổng Truy vấn Nguồn gốc Blockchain (Review · Shop+Sản phẩm · Tài khoản Khách hàng)</h3>
            <p>Nhập mã Review (#ID), chuỗi SHA-256, địa chỉ ví 0x..., tên Shop, sản phẩm hoặc tên khách hàng để truy vết toàn diện</p>
          </div>
          ${(this.provQuery.reviewId || this.provQuery.productId || this.provQuery.userId) ? `
            <button class="btn" type="button" data-action="reset-prov-search">← Mở trang tra cứu tổng hợp</button>
          ` : ''}
        </div>
        <div class="admin-card-body">
          <form class="admin-prov-searchbar" data-form="prov-search">
            <input class="admin-control" name="q" type="search" value="${esc(this.provQuery.q)}"
              placeholder="Ví dụ: #12, 0x8f..., tên khách hàng Trần Hoàng Nam, hoặc NovaCompute…" />
            <button class="btn btn-primary" type="submit">Truy vấn nguồn gốc</button>
          </form>

          <div style="margin-top:18px">
            ${!res ? '<div class="admin-empty">Nhập thông tin cần tra cứu hoặc chọn một mục bên dưới.</div>' : this.renderProvenanceBody(res)}
          </div>
        </div>
      </article>
    `;
  }

  renderProvenanceBody(res) {
    if (res.found === false) {
      return '<div class="admin-empty">Không tìm thấy bản ghi nguồn gốc khớp yêu cầu truy vấn.</div>';
    }

    if (res.mode === 'review') {
      const rv = res.review;
      const sp = res.shop_product || {};
      const cust = res.customer;
      const chain = res.provenance_chain || [];
      return `
        <div class="admin-prov-grid">
          <div class="admin-prov-box">
            <span class="admin-account-eyebrow">1. NGUỒN GỐC GIAN HÀNG (SHOP) & SẢN PHẨM</span>
            <h4>${esc(sp.shop_name)}</h4>
            <p class="admin-prov-highlight">Sản phẩm: <b>${esc(sp.product_name)}</b> (${esc(sp.category)}) · ${formatMoney(sp.price)}</p>
            <div class="admin-kv-list">
              <div><span>Mã gian hàng:</span><code>${esc(sp.shop_code || '—')}</code></div>
              <div><span>Ví Blockchain Shop:</span><code>${esc(sp.shop_wallet || '—')}</code></div>
              <div><span>Shop Identity Hash:</span><code>${esc(sp.shop_hash || '—')}</code></div>
            </div>
            ${sp.product_id ? `
              <button class="btn" type="button" data-action="inspect-product" data-product-id="${sp.product_id}">
                Xem các bài review gắn cho sản phẩm này →
              </button>
            ` : ''}
          </div>

          <div class="admin-prov-box">
            <span class="admin-account-eyebrow">2. ĐỊNH DANH BLOCKCHAIN KHÁCH HÀNG ĐĂNG REVIEW</span>
            ${cust ? `
              <h4>${esc(cust.user.display_name)}</h4>
              <p class="admin-prov-highlight">${esc(cust.user.email)} · Tổng <b>${cust.stats.total_reviews}</b> bài review mang tên khách hàng này</p>
              <div class="admin-kv-list">
                <div><span>Địa chỉ Ví (Wallet):</span><code>${esc(cust.user.wallet_address)}</code></div>
                <div><span>Identity SHA-256:</span><code>${esc(cust.user.identity_hash)}</code></div>
                <div><span>Thống kê uy tín:</span><span><b>${cust.stats.approved_useful_count}</b> hữu ích · <b>${cust.stats.approved_flagged_count}</b> bị gắn cờ</span></div>
              </div>
              <button class="btn" type="button" data-action="inspect-user" data-user-id="${cust.user.id}">
                Mở toàn bộ lịch sử tài khoản ${esc(cust.user.display_name)} →
              </button>
            ` : '<p class="admin-empty">Không có thông tin định danh người dùng.</p>'}
          </div>
        </div>

        <div class="admin-prov-box" style="margin-top:14px">
          <div class="admin-card-head" style="padding:0 0 12px;margin-bottom:12px">
            <div>
              <span class="admin-account-eyebrow">3. BÀI REVIEW #${rv.id} & QUYẾT ĐỊNH PHÂN LOẠI CỦA HỌC MÁY</span>
              <h4><span class="admin-stars">${starsText(rv.rating)}</span> (${rv.rating}/5) · ${tagBadge(rv.ml_category, rv.moderation_status, 'Tag chính thức')}</h4>
            </div>
            ${rv.batch_key ? `
              <a class="btn" href="../../Xac_Minh.html?batch=${encodeURIComponent(rv.batch_key)}&review=${rv.id}">
                Đối chiếu Merkle Proof trên trang Xác minh ↗
              </a>
            ` : ''}
          </div>
          <blockquote class="admin-review-quote">${esc(rv.content)}</blockquote>
          <div class="admin-kv-list">
            <div><span>SHA-256 nội dung chuẩn hóa:</span><code>${esc(rv.normalized_hash)}</code></div>
            <div><span>Trạng thái duyệt Admin:</span><span><b>${esc(rv.moderation_status)}</b> (Dự đoán ML gốc: ${esc(rv.ml_proposed_label || 'Chưa quét')} · Xác suất nghi giả: ${rv.ml_probability != null ? `${(rv.ml_probability * 100).toFixed(1)}%` : '—'})</span></div>
            <div><span>Lô Merkle & Root:</span><code>${esc(rv.batch_key || 'Chưa thuộc lô quét')} · ${esc(rv.merkle_root || '—')}</code></div>
            ${(rv.reasons || []).length ? `<div><span>Giải thích của ML:</span><span>${esc(rv.reasons.join(' · '))}</span></div>` : ''}
          </div>
        </div>

        <div class="admin-prov-box" style="margin-top:14px">
          <span class="admin-account-eyebrow">4. SỔ CÁI SỰ KIỆN HASH-CHAIN PROVENANCE CỦA REVIEW #${rv.id}</span>
          ${chain.length === 0 ? '<div class="admin-empty">Chưa có sự kiện provenance.</div>' : `
            <div class="admin-chain-list">
              ${chain.map((ev, idx) => `
                <div class="admin-chain-item">
                  <div class="admin-chain-step">#${idx + 1} · ${esc(ev.event_type)}</div>
                  <div class="admin-chain-detail">
                    <div>Tác nhân: <b>${esc(ev.actor)}</b> · Thời điểm: ${esc(formatTime(ev.recorded_at))}</div>
                    <div>Prev Hash: <code>${esc(ev.previous_record_hash || 'GENESIS (NULL)')}</code></div>
                    <div>Record Hash: <code>${esc(ev.record_hash)}</code></div>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        ${cust && (cust.reviews || []).length ? `
          <div class="admin-prov-box" style="margin-top:14px">
            <span class="admin-account-eyebrow">5. LỊCH SỬ REVIEW MANG TÊN KHÁCH HÀNG: ${esc(cust.user.display_name.toUpperCase())}</span>
            ${this.renderNamedReviewHistoryTable(cust.reviews)}
          </div>
        ` : ''}
      `;
    }

    if (res.mode === 'product') {
      const sp = res.shop_product;
      const list = res.reviews || [];
      const size = Math.max(1, Number(res.limit || this.provQuery.limit) || 10);
      const totalPages = Math.max(1, Math.ceil((res.total || 0) / size));
      const currentPage = Math.floor((res.offset || 0) / size) + 1;
      const pagerHtml = list.length > 0
        ? taoThanhPhanTrang({
            trang: currentPage,
            tongTrang: totalPages,
            batDau: res.offset || 0,
            tongKetQua: res.total || 0,
            kichThuoc: size,
            nhan: 'review của sản phẩm',
            khoa: 'admin-prov-product',
            cacKichThuoc: [10, 20, 50, 100],
          })
        : '';

      return `
        <div class="admin-prov-box">
          <span class="admin-account-eyebrow">HỒ SƠ GIAN HÀNG (SHOP) & SẢN PHẨM TRÊN SÀN</span>
          <h4>${esc(sp.shop_name)} · ${esc(sp.product_name)}</h4>
          <p class="admin-prov-highlight">Danh mục: ${esc(sp.category)} · Giá niêm yết: ${formatMoney(sp.price)} · Tổng cộng <b>${res.total}</b> bài review gắn cho sản phẩm này</p>
          <div class="admin-kv-list">
            <div><span>Mã định danh Shop:</span><code>${esc(sp.shop_code)}</code></div>
            <div><span>Ví Blockchain của Shop:</span><code>${esc(sp.shop_wallet)}</code></div>
            <div><span>Mã băm định danh Shop (SHA-256):</span><code>${esc(sp.shop_hash)}</code></div>
          </div>
        </div>

        <div class="admin-prov-box admin-prov-box--flush" style="margin-top:14px">
          <div class="admin-card-head">
            <div>
              <h4>Danh sách bài review gắn cho sản phẩm (${res.total} bài)</h4>
              <p>Hỗ trợ phân trang mượt hoặc mở toàn bộ trong một lần xem</p>
            </div>
            ${res.has_more ? `
              <button class="btn btn-primary" type="button" data-action="expand-prov-product" data-product-id="${sp.product_id}">
                Hiển thị toàn bộ ${res.total} bài review →
              </button>
            ` : ''}
          </div>
          <div class="table-wrap" style="padding:0 16px">
            <table class="admin-table" data-prov-table>
              <thead>
                <tr>
                  <th>Mã Review</th>
                  <th>Tên khách hàng & Ví Blockchain</th>
                  <th>Đánh giá & Nội dung</th>
                  <th>Tag ML chính thức</th>
                  <th>Truy vết</th>
                </tr>
              </thead>
              <tbody>
                ${list.map((r) => `
                  <tr>
                    <td><b>#${r.id}</b><span class="admin-cell-sub">${esc(formatTime(r.registered_at))}</span></td>
                    <td>
                      <button type="button" class="admin-link-btn" data-action="inspect-user" data-user-id="${r.user_id || ''}">
                        ${esc(r.author)}
                      </button>
                      <span class="admin-cell-sub"><code>${esc(shortHex(r.author_wallet, 8, 6))}</code></span>
                    </td>
                    <td class="admin-cell-content">
                      <span class="admin-stars">${starsText(r.rating)}</span>
                      <p class="admin-review-snippet">${esc(r.content)}</p>
                    </td>
                    <td>${tagBadge(r.ml_category, r.moderation_status)}</td>
                    <td>
                      <button class="admin-action" type="button" data-action="inspect-review" data-review-id="${r.id}">
                        Nguồn gốc #${r.id}
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${pagerHtml}
        </div>
      `;
    }

    if (res.mode === 'user') {
      const u = res.user;
      const st = res.stats;
      const size = Math.max(1, Number(res.limit || this.provQuery.limit) || 10);
      const totalPages = Math.max(1, Math.ceil((res.total || 0) / size));
      const currentPage = Math.floor((res.offset || 0) / size) + 1;
      const pagerHtml = (res.reviews || []).length > 0
        ? taoThanhPhanTrang({
            trang: currentPage,
            tongTrang: totalPages,
            batDau: res.offset || 0,
            tongKetQua: res.total || 0,
            kichThuoc: size,
            nhan: 'review của khách hàng',
            khoa: 'admin-prov-user',
            cacKichThuoc: [10, 20, 50, 100],
          })
        : '';

      return `
        <div class="admin-prov-box">
          <span class="admin-account-eyebrow">NGUỒN GỐC & ĐỊNH DANH BLOCKCHAIN TÀI KHOẢN KHÁCH HÀNG</span>
          <h4>${esc(u.display_name)}</h4>
          <p class="admin-prov-highlight">Email: ${esc(u.email)} · Loại tài khoản: <b>${esc(u.account_kind)}</b> · Ngày tạo: ${esc(formatTime(u.created_at))}</p>
          <div class="admin-kv-list">
            <div><span>Địa chỉ Ví Blockchain (Wallet Address):</span><code>${esc(u.wallet_address)}</code></div>
            <div><span>Mã băm định danh tài khoản (Identity SHA-256):</span><code>${esc(u.identity_hash)}</code></div>
            <div><span>Tổng quan hoạt động:</span><span><b>${st.total_reviews}</b> bài review · Đánh giá TB: <b>${st.avg_rating}★</b> · <b>${st.approved_useful_count}</b> bài hữu ích · <b>${st.approved_flagged_count}</b> bài cảnh báo · <b>${st.order_count}</b> đơn hàng</span></div>
          </div>
        </div>

        <div class="admin-prov-box admin-prov-box--flush" style="margin-top:14px">
          <div class="admin-card-head">
            <div>
              <h4>Lịch sử bài review mang tên khách hàng ${esc(u.display_name)} (${res.total} bài)</h4>
              <p>Mỗi bài đánh giá gắn liền với tên người dùng, ví Blockchain và Shop + Sản phẩm tương ứng</p>
            </div>
            ${res.has_more ? `
              <button class="btn btn-primary" type="button" data-action="expand-prov-user" data-user-id="${u.id}">
                Hiển thị toàn bộ ${res.total} review →
              </button>
            ` : ''}
          </div>
          <div style="padding:0 16px">
            ${this.renderNamedReviewHistoryTable(res.reviews, true)}
          </div>
          ${pagerHtml}
        </div>
      `;
    }

    return `
      <div class="admin-prov-search-results">
        <div class="admin-prov-box">
          <h4>Tài khoản khách hàng định danh Blockchain (${(res.users || []).length})</h4>
          ${(res.users || []).length === 0 ? '<div class="admin-empty">Không khớp khách hàng nào.</div>' : `
            <div class="admin-mini-list">
              ${res.users.map((u) => `
                <div class="admin-mini-item">
                  <div>
                    <strong>${esc(u.display_name)}</strong>
                    <small>Ví: <code>${esc(shortHex(u.wallet_address, 10, 6))}</code> · Identity: <code>${esc(shortHex(u.identity_hash, 10, 6))}</code> · <b>${u.review_count}</b> review</small>
                  </div>
                  <button class="admin-action is-primary-link" type="button" data-action="inspect-user" data-user-id="${u.id}">
                    Xem lịch sử KH →
                  </button>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        <div class="admin-prov-box">
          <h4>Gian hàng (Shop) & Sản phẩm (${(res.products || []).length})</h4>
          ${(res.products || []).length === 0 ? '<div class="admin-empty">Không khớp sản phẩm/shop nào.</div>' : `
            <div class="admin-mini-list">
              ${res.products.map((p) => `
                <div class="admin-mini-item">
                  <div>
                    <strong>${esc(p.shop_name)} · ${esc(p.product_name)}</strong>
                    <small>Ví Shop: <code>${esc(shortHex(p.shop_wallet, 10, 6))}</code> · <b>${p.review_count}</b> bài review</small>
                  </div>
                  <button class="admin-action is-primary-link" type="button" data-action="inspect-product" data-product-id="${p.id}">
                    Xem review SP →
                  </button>
                </div>
              `).join('')}
            </div>
          `}
        </div>

        ${(res.reviews || []).length ? `
          <div class="admin-prov-box" style="grid-column:1/-1">
            <h4>Bài Review khớp từ khóa / mã Hash (${res.reviews.length})</h4>
            <div class="table-wrap">
              <table class="admin-table">
                <thead>
                  <tr>
                    <th>Mã Review</th>
                    <th>Shop + Sản phẩm</th>
                    <th>Khách hàng</th>
                    <th>Nội dung & Hash</th>
                    <th>Tag ML</th>
                    <th>Chi tiết</th>
                  </tr>
                </thead>
                <tbody>
                  ${res.reviews.map((r) => `
                    <tr>
                      <td><b>#${r.id}</b></td>
                      <td><div class="admin-shop-tag">${esc(r.shop_name)}</div><b>${esc(r.product_name)}</b></td>
                      <td>${esc(r.author)}<span class="admin-cell-sub"><code>${esc(shortHex(r.author_wallet, 8, 6))}</code></span></td>
                      <td class="admin-cell-content">
                        <p class="admin-review-snippet">${esc(r.content)}</p>
                        <span class="admin-cell-sub"><code>${esc(shortHex(r.normalized_hash, 12, 8))}</code></span>
                      </td>
                      <td>${tagBadge(r.ml_category, r.moderation_status)}</td>
                      <td>
                        <button class="admin-action is-primary-link" type="button" data-action="inspect-review" data-review-id="${r.id}">
                          Truy vấn #${r.id} →
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  renderNamedReviewHistoryTable(reviews, attachProvAttr = false) {
    if (!reviews || reviews.length === 0) {
      return '<div class="admin-empty">Khách hàng này chưa có bài đánh giá nào.</div>';
    }
    return `
      <div class="table-wrap">
        <table class="admin-table" ${attachProvAttr ? 'data-prov-table' : ''}>
          <thead>
            <tr>
              <th>Review</th>
              <th>Người đánh giá (Blockchain)</th>
              <th>Thuộc Shop + Sản phẩm</th>
              <th>Nội dung đánh giá</th>
              <th>Tag ML chính thức</th>
              <th>Nguồn gốc</th>
            </tr>
          </thead>
          <tbody>
            ${reviews.map((rv) => `
              <tr>
                <td><b>#${rv.id}</b><span class="admin-cell-sub">${esc(formatTime(rv.registered_at))}</span></td>
                <td>
                  <div class="admin-cell-title">${esc(rv.customer_name)}</div>
                  <span class="admin-cell-sub"><code>${esc(shortHex(rv.customer_wallet, 8, 6))}</code></span>
                </td>
                <td>
                  <div class="admin-shop-tag">${esc(rv.shop_name)}</div>
                  <button type="button" class="admin-link-btn" data-action="inspect-product" data-product-id="${rv.product_id || ''}">
                    ${esc(rv.product_name)}
                  </button>
                </td>
                <td class="admin-cell-content">
                  <span class="admin-stars">${starsText(rv.rating)}</span>
                  <p class="admin-review-snippet">${esc(rv.content)}</p>
                </td>
                <td>${tagBadge(rv.ml_category, rv.moderation_status)}</td>
                <td>
                  <button class="admin-action" type="button" data-action="inspect-review" data-review-id="${rv.id}">
                    Chi tiết #${rv.id}
                  </button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  async handlePageGoto(owner, targetPage) {
    const page = Math.max(1, Number(targetPage) || 1);
    if (owner === 'admin-notices') {
      this.noticePager.direction = page >= this.noticePager.page ? 'next' : 'prev';
      this.noticePager.page = page;
      this.refreshNoticesCardOnly();
      return;
    }
    if (owner === 'admin-complaints') {
      this.complaintPager.direction = page >= this.complaintPager.page ? 'next' : 'prev';
      this.complaintPager.page = page;
      this.refreshComplaintsOnly();
      return;
    }
    if (owner === 'admin-ml') {
      const size = Math.max(1, Number(this.mlFilter.limit) || 10);
      const curPage = Math.floor((this.mlFilter.offset || 0) / size) + 1;
      this.mlFilter.direction = page >= curPage ? 'next' : 'prev';
      this.mlFilter.offset = (page - 1) * size;
      await this.loadPendingMl(true);
      return;
    }
    if (owner === 'admin-prov-product' || owner === 'admin-prov-user') {
      const size = Math.max(1, Number(this.provQuery.limit) || 10);
      const curPage = Math.floor((this.provQuery.offset || 0) / size) + 1;
      this.provQuery.direction = page >= curPage ? 'next' : 'prev';
      this.provQuery.offset = (page - 1) * size;
      await this.runProvenanceQuery({}, true);
    }
  }

  bindRootEvents() {
    this.root.addEventListener('submit', async (event) => {
      const jumpForm = event.target.closest('[data-page-jump-form]');
      if (jumpForm) {
        event.preventDefault();
        const owner = jumpForm.dataset.pgOwner || '';
        const input = jumpForm.querySelector('[data-page-jump]');
        const max = Math.max(1, Number(input?.dataset.max) || 1);
        const target = Math.min(max, Math.max(1, Number(input?.value) || 1));
        await this.handlePageGoto(owner, target);
        return;
      }

      const form = event.target;
      const formKind = form.dataset?.form;
      if (!formKind) return;
      event.preventDefault();

      if (formKind === 'admin-login') {
        const fd = new FormData(form);
        try {
          const res = await this.api('/auth/login', {
            method: 'POST',
            body: JSON.stringify({
              email: String(fd.get('email') || '').trim(),
              password: String(fd.get('password') || ''),
            }),
          });
          if (!res.user || res.user.role !== 'admin') {
            this.renderLogin('Tài khoản này không có quyền Quản trị sàn (Admin).');
            return;
          }
          this.token = res.token;
          localStorage.setItem(TOKEN_KEY, res.token);
          this.user = res.user;
          await this.refreshAll();
          this.syncTabFromHash();
        } catch (err) {
          this.renderLogin(err.message);
        }
        return;
      }

      if (formKind === 'resolve-complaint') {
        const fd = new FormData(form);
        try {
          await this.api('/admin/complaints/status', {
            method: 'POST',
            body: JSON.stringify({
              complaint_id: Number(fd.get('complaint_id')),
              status: String(fd.get('status') || 'resolved'),
              assign_ml_category: String(fd.get('assign_ml_category') || ''),
              remove_review: fd.get('remove_review') === '1',
              resolution_note: String(fd.get('resolution_note') || '').trim(),
            }),
          });
          dongDialog(this.root.querySelector('#admin-complaint-dialog'));
          await this.refreshAll();
          this.setFeedback('Đã phê duyệt Report của khách hàng và ghi nhận vào chuỗi Provenance.');
        } catch (err) {
          this.setFeedback(err.message, true);
        }
        return;
      }

      if (formKind === 'prov-search') {
        const fd = new FormData(form);
        const q = String(fd.get('q') || '').trim();
        await this.runProvenanceQuery({ q, reviewId: '', productId: '', userId: '', limit: 10, offset: 0, direction: 'next' });
      }
    });

    this.root.addEventListener('change', async (event) => {
      const target = event.target;

      if (target.matches('[data-pg-size]')) {
        const owner = target.dataset.pgOwner || '';
        const newSize = Math.max(1, Number(target.value) || 10);
        if (owner === 'admin-notices') {
          this.noticePager.size = newSize;
          this.noticePager.page = 1;
          this.noticePager.direction = 'next';
          this.refreshNoticesCardOnly();
        } else if (owner === 'admin-complaints') {
          this.complaintPager.size = newSize;
          this.complaintPager.page = 1;
          this.complaintPager.direction = 'next';
          this.refreshComplaintsOnly();
        } else if (owner === 'admin-ml') {
          this.mlFilter.limit = newSize;
          this.mlFilter.offset = 0;
          this.mlFilter.direction = 'next';
          await this.loadPendingMl(true);
        } else if (owner === 'admin-prov-product' || owner === 'admin-prov-user') {
          this.provQuery.limit = newSize;
          this.provQuery.offset = 0;
          this.provQuery.direction = 'next';
          await this.runProvenanceQuery({}, true);
        }
        return;
      }

      if (target.matches('[data-check-review]')) {
        const rid = Number(target.dataset.checkReview);
        if (target.checked) this.excludedIds.delete(rid);
        else this.excludedIds.add(rid);
        const container = this.root.querySelector('#admin-ml-container');
        if (container) {
          container.innerHTML = this.renderMlApprovalInner();
          ganVienThuoc(container);
        }
        return;
      }

      const changeKind = target.dataset?.change;
      if (!changeKind) return;

      if (changeKind === 'notice-filter') {
        this.noticeFilter = target.value;
        this.noticePager.page = 1;
        this.noticePager.direction = 'next';
        this.renderWorkspace();
      } else if (changeKind === 'complaint-filter') {
        this.complaintFilter = target.value;
        this.complaintPager.page = 1;
        this.complaintPager.direction = 'next';
        this.refreshComplaintsOnly();
      } else if (changeKind === 'ml-view') {
        this.mlFilter.view = target.value;
        this.mlFilter.offset = 0;
        this.mlFilter.direction = 'next';
        await this.loadPendingMl(true);
      } else if (changeKind === 'ml-category') {
        this.mlFilter.category = target.value;
        this.mlFilter.offset = 0;
        this.mlFilter.direction = 'next';
        await this.loadPendingMl(true);
      } else if (changeKind === 'ml-batch') {
        this.mlFilter.batchId = target.value;
        this.mlFilter.offset = 0;
        this.mlFilter.direction = 'next';
        await this.loadPendingMl(true);
      }
    });

    this.root.addEventListener('click', async (event) => {
      const pgBtn = event.target.closest('[data-trang]');
      if (pgBtn && !pgBtn.disabled) {
        if (event.detail > 0) pgBtn.blur();
        const owner = pgBtn.dataset.pgOwner || pgBtn.closest('.pagination-unified')?.dataset.pgKey || '';
        await this.handlePageGoto(owner, Number(pgBtn.dataset.trang) || 1);
        return;
      }

      const btn = event.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;

      try {
        if (action === 'toggle-collapse' || action === 'toggle-collapse-bar') {
          if (action === 'toggle-collapse-bar' && event.target.closest('button:not([data-action="toggle-collapse"])')) {
            return;
          }
          const key = btn.dataset.collapseKey;
          if (!key) return;
          this.toggleCollapse(key);
          if (key === 'scan-banner' && this.dashboard) {
            this.updateScanBannerDom(this.dashboard.scan_status);
          } else {
            this.renderWorkspace();
          }
          return;
        }

        if (action === 'toggle-model-droplist') {
          this.modelDroplistOpen = !this.modelDroplistOpen;
          const wrap = btn.closest('[data-model-droplist]');
          const banner = btn.closest('[data-scan-banner]');
          if (wrap) {
            wrap.classList.toggle('is-open', this.modelDroplistOpen);
            btn.setAttribute('aria-expanded', this.modelDroplistOpen ? 'true' : 'false');
          }
          if (banner) {
            banner.classList.toggle('has-model-open', this.modelDroplistOpen);
          }
          if (event.detail > 0) btn.blur();
          return;
        }

        if (action === 'select-model-version') {
          const nextVer = String(btn.dataset.version || '').trim().toUpperCase();
          this.modelDroplistOpen = false;
          const wrap = btn.closest('[data-model-droplist]');
          const banner = btn.closest('[data-scan-banner]');
          if (wrap) wrap.classList.remove('is-open');
          if (banner) banner.classList.remove('has-model-open');
          if (!nextVer || this.switchingModel) return;
          const currentVer = String(this.dashboard?.scan_status?.model_version || 'V1').toUpperCase();
          if (nextVer === currentVer) return;
          this.switchingModel = true;
          try {
            const res = await fetch('/api/models/activate', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ version_tag: nextVer }),
            });
            const payload = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
            await this.refreshAll();
            this.setFeedback(payload.message || `Đã chuyển mô hình quét sàn sang ${nextVer}.`);
          } catch (err) {
            this.setFeedback(`Không đổi được mô hình: ${err.message}`, true);
            await this.refreshAll();
          } finally {
            this.switchingModel = false;
          }
          return;
        }

        if (action === 'toggle-section-droplist') {
          this.droplistOpen = !this.droplistOpen;
          const wrap = btn.closest('[data-admin-droplist]');
          if (wrap) {
            wrap.classList.toggle('is-open', this.droplistOpen);
            btn.setAttribute('aria-expanded', this.droplistOpen ? 'true' : 'false');
          }
          if (event.detail > 0) btn.blur();
          return;
        }

        if (action === 'select-section-droplist' || action === 'switch-tab') {
          if (event.detail > 0) btn.blur();
          this.switchTab(btn.dataset.tab);
          return;
        }

        if (action === 'fill-demo-admin') {
          const form = this.root.querySelector('[data-form="admin-login"]');
          if (form) {
            form.elements.email.value = 'admin@marketplace.local';
            form.elements.password.value = 'Admin@123';
          }
          return;
        }

        if (action === 'logout') {
          await this.api('/auth/logout', { method: 'POST' }).catch(() => {});
          localStorage.removeItem(TOKEN_KEY);
          this.token = '';
          this.user = null;
          window.dispatchEvent(new CustomEvent('trustreview-auth-changed', { detail: { user: null } }));
          window.location.reload();
          return;
        }

        if (action === 'refresh-all') {
          await this.refreshAll();
          this.setFeedback('Đã đồng bộ dữ liệu mới nhất.');
          return;
        }

        if (action === 'sim-toggle') {
          const res = await this.api('/admin/simulation/toggle', { method: 'POST', body: {} });
          await this.refreshAll();
          this.setFeedback(res?.enabled ? 'Đã bật bộ giả lập 100 review/giờ.' : 'Đã tạm dừng bộ giả lập.');
          return;
        }

        if (action === 'sim-step-now') {
          const res = await this.api('/admin/simulation/step', { method: 'POST', body: { force_register: true } });
          await this.refreshAll();
          const ev = res?.entry;
          this.setFeedback(
            ev
              ? `Đã đăng ký ${ev.display_name} (${ev.wallet_address}), tạo Đơn #${ev.order_id} và Review #${ev.review_id} (chờ quét ML).`
              : 'Đã chạy 1 lượt giả lập.'
          );
          return;
        }

        if (action === 'goto-approve-ml') {
          this.mlFilter.view = 'pending';
          this.mlFilter.offset = 0;
          this.switchTab('reviews');
          return;
        }

        if (action === 'start-ml-scan') {
          const res = await this.api('/admin/ml/scan', {
            method: 'POST',
            body: JSON.stringify({ reset_all: false }),
          });
          if (this.dashboard) this.dashboard.scan_status = res.scan_status;
          this.updateScanBannerDom(res.scan_status);
          this.startScanPolling();
          this.setFeedback('Đã kích hoạt quét sàn chạy ngầm! Khi xong hệ thống sẽ gửi thông báo kèm danh sách check sẵn.');
          return;
        }

        if (action === 'open-reset-dialog' || action === 'confirm-reset-and-scan') {
          const dongY = await xacNhanNguyHiem({
            title: 'Gỡ & Tạo lại toàn bộ Review để quét mới',
            subtitle: 'Thao tác làm sạch dữ liệu phân loại trên sàn giả lập',
            html:
              '<p>Hệ thống sẽ <b>gỡ bỏ hoàn toàn các bài review, dự đoán và tag phân loại hiện có</b>, sau đó nạp lại toàn bộ bài review gốc ở trạng thái <code>not_processed</code> và kích hoạt <b>tiến trình quét ML chạy ngầm</b>.</p>' +
              '<p>Khi quét xong, danh sách check sẵn sẽ được gửi thông báo để Admin duyệt.</p>',
            typeToConfirm: 'RESET',
            confirmText: 'Xác nhận gỡ, tạo lại & quét ngầm',
          });
          if (!dongY) return;
          this.excludedIds.clear();
          const res = await this.api('/admin/ml/scan', {
            method: 'POST',
            body: JSON.stringify({ reset_all: true }),
          });
          if (this.dashboard) this.dashboard.scan_status = res.scan_status;
          this.updateScanBannerDom(res.scan_status);
          this.startScanPolling();
          this.setFeedback('Đang gỡ bỏ review cũ, tạo lại dữ liệu gốc và chạy quét ML ngầm toàn bộ sàn…');
          return;
        }

        if (action === 'close-dialog') {
          dongDialog(this.root.querySelector(`#${btn.dataset.dialog}`));
          return;
        }

        if (action === 'open-scan-summary-modal') {
          this.openScanSummaryModal();
          return;
        }

        if (action === 'filter-ml-by-cat') {
          this.mlFilter.category = btn.dataset.category || 'all';
          this.mlFilter.offset = 0;
          this.switchTab('reviews');
          window.requestAnimationFrame(() => {
            this.root?.querySelector('#admin-ml-container')?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          });
          return;
        }

        if (action === 'open-batch-approval') {
          this.mlFilter.batchId = btn.dataset.batchId || '';
          this.mlFilter.view = 'pending';
          this.mlFilter.offset = 0;
          this.switchTab('reviews');
          return;
        }

        if (action === 'mark-all-notices-read') {
          await this.api('/admin/notifications/read', { method: 'POST', body: '{}' });
          await this.refreshAll();
          return;
        }

        if (action === 'toggle-save-notice') {
          const nid = Number(btn.dataset.noticeId);
          const nextSaved = btn.dataset.saved !== '1';
          await this.api('/admin/notifications/state', {
            method: 'POST',
            body: JSON.stringify({ id: nid, saved: nextSaved }),
          });
          await this.refreshAll();
          return;
        }

        if (action === 'hide-notice') {
          const nid = Number(btn.dataset.noticeId);
          await this.api('/admin/notifications/state', {
            method: 'POST',
            body: JSON.stringify({ id: nid, hidden: true }),
          });
          await this.refreshAll();
          return;
        }

        if (action === 'follow-notice-link') {
          const nid = Number(btn.dataset.noticeId);
          const tab = btn.dataset.targetTab || 'overview';
          let params = {};
          try {
            params = JSON.parse(btn.dataset.linkParams || '{}');
          } catch (_e) {
            params = {};
          }
          await this.api('/admin/notifications/read', {
            method: 'POST',
            body: JSON.stringify({ id: nid }),
          }).catch(() => {});
          if (this.dashboard?.notifications) {
            const found = this.dashboard.notifications.find((x) => x.id === nid);
            if (found) found.is_read = true;
          }

          if (tab === 'reviews') {
            this.mlFilter.view = 'pending';
            this.mlFilter.batchId = params.batch_id ? String(params.batch_id) : '';
            this.mlFilter.offset = 0;
            this.switchTab('reviews');
          } else if (tab === 'complaints') {
            this.complaintFilter = 'open';
            this.complaintPager.page = 1;
            this.switchTab('complaints');
          } else if (tab === 'provenance') {
            this.provQuery = {
              q: '',
              reviewId: params.review_id ? String(params.review_id) : '',
              productId: params.product_id ? String(params.product_id) : '',
              userId: params.user_id ? String(params.user_id) : '',
              limit: 10,
              offset: 0,
              direction: 'next',
            };
            this.switchTab('provenance');
            if (params.order_id) {
              this.provResult = await this.api(`/admin/provenance/query?order_id=${encodeURIComponent(params.order_id)}`);
              const c = this.root.querySelector('#admin-prov-container');
              if (c) {
                c.innerHTML = this.renderProvenanceInner();
                ganVienThuoc(c);
              }
            } else {
              await this.runProvenanceQuery({}, true);
            }
          }
          return;
        }

        if (action === 'apply-ml-search') {
          const qInput = this.root.querySelector('[data-input="ml-q"]');
          this.mlFilter.q = qInput ? qInput.value.trim() : '';
          this.mlFilter.offset = 0;
          this.mlFilter.direction = 'next';
          await this.loadPendingMl(true);
          return;
        }

        if (action === 'view-all-product-reviews-ml') {
          this.mlFilter.productId = btn.dataset.productId || '';
          this.mlFilter.expandedAllForProduct = true;
          this.mlFilter.offset = 0;
          this.mlFilter.direction = 'next';
          await this.loadPendingMl(true);
          return;
        }

        if (action === 'clear-ml-product-filter') {
          this.mlFilter.productId = '';
          this.mlFilter.expandedAllForProduct = false;
          this.mlFilter.limit = 10;
          this.mlFilter.offset = 0;
          this.mlFilter.direction = 'prev';
          await this.loadPendingMl(true);
          return;
        }

        if (action === 'toggle-page-checks') {
          const pageIds = (this.mlData?.items || []).map((it) => it.id);
          const allChecked = pageIds.every((id) => !this.excludedIds.has(id));
          if (allChecked) {
            pageIds.forEach((id) => this.excludedIds.add(id));
          } else {
            pageIds.forEach((id) => this.excludedIds.delete(id));
          }
          const container = this.root.querySelector('#admin-ml-container');
          if (container) {
            container.innerHTML = this.renderMlApprovalInner();
            ganVienThuoc(container);
          }
          return;
        }

        if (action === 'approve-current-page') {
          const pageIds = (this.mlData?.items || []).map((it) => it.id);
          if (!pageIds.length || this.isApproving) return;
          const excludedOnPage = pageIds.filter((id) => this.excludedIds.has(id));
          await this.executeMlApproval({
            payload: {
              scope: 'page',
              candidate_ids: pageIds,
              excluded_ids: excludedOnPage,
            },
            countLabel: `${pageIds.length.toLocaleString('vi-VN')} review trên trang hiện tại`,
            afterApprove: () => {
              pageIds.forEach((id) => this.excludedIds.delete(id));
            },
          });
          return;
        }

        if (action === 'approve-all-filtered') {
          if (this.isApproving) return;
          const total = this.mlData?.total || 0;
          const rejCount = this.excludedIds.size;
          const ok = await xacNhan({
            title: `Phê duyệt toàn bộ ${total.toLocaleString('vi-VN')} review khớp bộ lọc?`,
            subtitle: 'Áp dụng quyết định phân loại ML chính thức lên sàn mua sắm',
            html:
              '<ul>' +
                '<li>Các bài đang giữ check sẽ <b>chính thức được gắn tag phân loại ML</b> trên trang đánh giá sản phẩm.</li>' +
                `<li><b>${rejCount.toLocaleString('vi-VN')}</b> bài bạn đã bỏ check sẽ được đánh dấu <b>Từ chối quyết định ML</b> và không bị quét lại.</li>` +
              '</ul>',
            confirmText: 'Phê duyệt danh sách',
          });
          if (!ok) return;
          await this.executeMlApproval({
            payload: {
              scope: 'all_filtered',
              batch_id: this.mlFilter.batchId || null,
              product_id: this.mlFilter.productId || null,
              category: this.mlFilter.category,
              q: this.mlFilter.q,
              excluded_ids: Array.from(this.excludedIds),
            },
            countLabel: `toàn bộ ${total.toLocaleString('vi-VN')} review khớp bộ lọc`,
            afterApprove: () => {
              this.excludedIds.clear();
              this.mlFilter.offset = 0;
            },
          });
          return;
        }

        if (action === 'open-complaint-modal') {
          const dlg = this.root.querySelector('#admin-complaint-dialog');
          const form = dlg?.querySelector('form');
          if (!dlg || !form) return;
          form.elements.complaint_id.value = btn.dataset.complaintId;
          form.elements.assign_ml_category.value = btn.dataset.currentCat || '';
          form.elements.remove_review.checked = false;
          form.elements.resolution_note.value = '';
          const title = dlg.querySelector('#complaint-dialog-title');
          if (title) title.textContent = `Phê duyệt Report #${btn.dataset.complaintId}`;
          moDialog(dlg);
          return;
        }

        if (action === 'inspect-review') {
          const rid = btn.dataset.reviewId;
          if (!rid) return;
          this.provQuery = { q: '', reviewId: rid, productId: '', userId: '', limit: 10, offset: 0, direction: 'next' };
          this.switchTab('provenance');
          await this.runProvenanceQuery({}, true);
          return;
        }

        if (action === 'inspect-product') {
          const pid = btn.dataset.productId;
          if (!pid) return;
          this.provQuery = { q: '', reviewId: '', productId: pid, userId: '', limit: 10, offset: 0, direction: 'next' };
          this.switchTab('provenance');
          await this.runProvenanceQuery({}, true);
          return;
        }

        if (action === 'expand-prov-product') {
          const pid = btn.dataset.productId;
          await this.runProvenanceQuery({ reviewId: '', productId: pid, userId: '', limit: 500, offset: 0, direction: 'next' }, true);
          return;
        }

        if (action === 'inspect-user') {
          const uid = btn.dataset.userId;
          if (!uid) return;
          this.provQuery = { q: '', reviewId: '', productId: '', userId: uid, limit: 10, offset: 0, direction: 'next' };
          this.switchTab('provenance');
          await this.runProvenanceQuery({}, true);
          return;
        }

        if (action === 'expand-prov-user') {
          const uid = btn.dataset.userId;
          await this.runProvenanceQuery({ reviewId: '', productId: '', userId: uid, limit: 200, offset: 0, direction: 'next' }, true);
          return;
        }

        if (action === 'reset-prov-search') {
          await this.runProvenanceQuery({ q: '', reviewId: '', productId: '', userId: '', limit: 10, offset: 0, direction: 'prev' }, true);
        }
      } catch (err) {
        this.setFeedback(err.message, true);
      }
    });
  }
}
