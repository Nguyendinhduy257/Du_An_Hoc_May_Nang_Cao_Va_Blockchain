import { thoat, so, thoiDiem } from '../common/Dinh_Dang.js';

const API = '/api/marketplace';
const TEN_TRANG_THAI = {
  active: 'Đang bán', deleted: 'Đã ẩn', placed: 'Đang chuẩn bị', shipped: 'Đang giao',
  delivered: 'Đã giao', cancelled: 'Đã hủy', processed_real: 'Có vẻ đáng tin',
  processed_suspected_fake: 'Cần rà soát', not_processed: 'Chưa phân loại',
  open: 'Chờ xử lý', resolved: 'Đã xử lý', dismissed: 'Đã đóng', csv: 'Nguồn CSV',
  simulation: 'Mô phỏng', user: 'Khách mua',
};

function escape(value) { return thoat(value); }
function money(value) {
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(Number(value) || 0);
}
function statusBadge(status) {
  const label = TEN_TRANG_THAI[status] || status || 'Chưa cập nhật';
  const kind = ['active', 'delivered', 'processed_real', 'resolved'].includes(status) ? 'is-ok'
    : ['deleted', 'cancelled', 'processed_suspected_fake', 'open'].includes(status) ? 'is-warn' : 'is-muted';
  return `<span class="admin-badge ${kind}">${escape(label)}</span>`;
}
function empty(message) { return `<div class="admin-empty">${escape(message)}</div>`; }

export class AdminController {
  constructor() {
    this.root = document.querySelector('#app');
    this.data = null;
    this.busy = false;
    this.refreshTimer = null;
  }

  async init() {
    document.querySelector('.page')?.classList.add('admin-page');
    this.root.addEventListener('submit', (event) => this.onSubmit(event));
    this.root.addEventListener('click', (event) => this.onClick(event));
    this.root.addEventListener('input', (event) => this.onFilter(event));
    this.root.addEventListener('change', (event) => this.onChange(event));
    document.querySelectorAll('.sidebar .nav-link[href^="#"]').forEach((link) => {
      link.addEventListener('click', () => {
        document.querySelectorAll('.sidebar .nav-link').forEach((item) => item.classList.remove('is-active'));
        link.classList.add('is-active');
      });
    });
    await this.loadSession();
  }

  async request(path, options = {}) {
    let response;
    try {
      response = await fetch(`${API}${path}`, {
        credentials: 'same-origin',
        headers: options.body ? { 'Content-Type': 'application/json' } : {},
        ...options,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });
    } catch {
      throw new Error('Chưa kết nối được API sàn. Chạy python MaNguon\\BlockChain\\api_server.py rồi tải lại.');
    }
    let payload = {};
    try { payload = await response.json(); } catch { /* Empty response. */ }
    if (!response.ok) throw new Error(payload.error || `Yêu cầu thất bại (${response.status})`);
    return payload;
  }

  async loadSession(message = '') {
    try {
      const session = await this.request('/session');
      if (!session.user || session.user.role !== 'admin') {
        this.renderLogin(message || (session.user ? 'Tài khoản hiện tại không có quyền quản trị.' : ''));
        return;
      }
      this.user = session.user;
      this.renderDashboard();
      await this.refresh();
    } catch (error) {
      this.renderLogin(message || error.message);
    }
  }

  renderLogin(message = '') {
    this.root.innerHTML = `
      <section class="admin-card admin-login" aria-labelledby="admin-login-title">
        <div class="admin-card-head"><div><h2 id="admin-login-title">Đăng nhập quản trị</h2><p>Dùng tài khoản Admin của sàn để tiếp tục.</p></div></div>
        <div class="admin-card-body">
          <form class="admin-login-form" id="admin-login-form">
            <label>Email<input name="email" type="email" autocomplete="username" required></label>
            <label>Mật khẩu<input name="password" type="password" autocomplete="current-password" required></label>
            <p class="admin-login-error" id="admin-login-error" aria-live="polite">${escape(message)}</p>
            <button class="btn btn-primary" type="submit">Đăng nhập</button>
          </form>
        </div>
      </section>`;
  }

  renderDashboard() {
    this.root.innerHTML = `
      <div class="admin-dashboard">
        <header class="admin-intro" id="overview">
          <div><p class="nav-label" style="padding:0;margin:0 0 5px;color:var(--accent)">TRUSTREVIEW · MARKETPLACE</p><h2>Bảng điều hành sàn</h2><p>Theo dõi review, đơn hàng và nguồn gốc trong cùng một không gian.</p></div>
          <div class="admin-actions"><span class="admin-badge is-ok">Đã kết nối</span><button class="btn" type="button" data-refresh>↻ Làm mới</button><button class="btn btn-quiet" type="button" data-signout>Đăng xuất</button></div>
        </header>
        <p class="admin-feedback" id="admin-feedback" role="status" aria-live="polite"></p>
        <section class="admin-stats" id="admin-stats" aria-label="Chỉ số sàn"></section>
        <div class="admin-grid">
          <section class="admin-card admin-span-4">
            <div class="admin-card-head"><div><h3>Trình mô phỏng</h3><p>Bật hoặc tạm dừng chu kỳ tự động.</p></div></div>
            <div class="admin-card-body">
              <div class="admin-sim-row"><div><strong id="simulation-label">Đang kiểm tra…</strong><small>Thao tác chạy tuần tự, cách nhau 5 giây.</small></div><label class="admin-switch" aria-label="Bật mô phỏng"><input id="simulation-toggle" type="checkbox"><span></span></label></div>
              <div class="admin-sim-meta"><div><span>Số chu kỳ</span><b id="simulation-cycles">—</b></div><div><span>Giới hạn</span><b id="simulation-limits">—</b></div><div><span>Chu kỳ gần nhất</span><b id="simulation-last">—</b></div><div><span>Quét trùng gần nhất</span><b id="simulation-scan">—</b></div></div>
            </div>
          </section>
          <section class="admin-card admin-span-4">
            <div class="admin-card-head"><div><h3>Phân loại review gần đây</h3><p>Từ 40 review mới nhất đang hoạt động.</p></div></div>
            <div class="admin-card-body"><div class="admin-bars" id="review-breakdown"></div></div>
          </section>
          <section class="admin-card admin-span-4" id="notifications">
            <div class="admin-card-head"><div><h3>Thông báo mới</h3><p>Cập nhật hoạt động của sàn.</p></div><button class="admin-action" type="button" data-read-all>Đánh dấu đã đọc</button></div>
            <div class="admin-card-body"><div class="admin-notices" id="admin-notices"></div></div>
          </section>
          <section class="admin-card admin-span-12" id="reviews">
            <div class="admin-card-head"><div><h3>Kiểm duyệt review</h3><p>Review mới, nhãn nguồn và trạng thái phân loại ML.</p></div><span class="admin-badge is-muted" id="review-count"></span></div>
            <div class="admin-card-body">
              <div class="admin-toolbar"><div class="admin-filters"><input class="admin-control admin-search" id="review-search" type="search" placeholder="Tìm trong nội dung review…"><select class="admin-control" id="review-status"><option value="">Mọi trạng thái ML</option><option value="processed_suspected_fake">Cần rà soát</option><option value="processed_real">Có vẻ đáng tin</option><option value="not_processed">Chưa phân loại</option></select><select class="admin-control" id="review-source"><option value="">Mọi nguồn</option><option value="csv">CSV</option><option value="user">Khách mua</option><option value="simulation">Mô phỏng</option></select></div></div>
              <div class="table-wrap is-scroll"><table class="admin-table"><thead><tr><th>Mã / thời gian</th><th>Nội dung review</th><th>Nguồn</th><th>Trạng thái ML</th><th>Thao tác</th></tr></thead><tbody id="admin-reviews"></tbody></table></div>
            </div>
          </section>
          <section class="admin-card admin-span-7" id="catalog">
            <div class="admin-card-head"><div><h3>Sản phẩm</h3><p>Sản phẩm đã ẩn được lưu trong 30 ngày trước khi xóa vĩnh viễn.</p></div></div>
            <div class="admin-card-body">
              <form class="admin-form" id="admin-product-form">
                <label>Tên sản phẩm<input name="name" maxlength="160" required placeholder="Ví dụ: Bình giữ nhiệt"></label>
                <label>Danh mục<input name="category" maxlength="100" placeholder="Đồ gia dụng"></label>
                <label>Giá (₫)<input name="price" type="number" min="0" step="1000" value="199000" required></label>
                <button class="btn btn-primary" type="submit">Thêm sản phẩm</button>
              </form>
              <p class="admin-inline-note">Danh sách hiển thị tối đa 50 sản phẩm mới nhất.</p>
              <div class="table-wrap is-scroll" style="margin-top:12px"><table class="admin-table"><thead><tr><th>Sản phẩm</th><th>Giá</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody id="admin-products"></tbody></table></div>
            </div>
          </section>
          <section class="admin-card admin-span-5" id="orders">
            <div class="admin-card-head"><div><h3>Đơn hàng gần đây</h3><p>Các đơn hàng mới nhất trong sàn.</p></div></div>
            <div class="admin-card-body"><div class="table-wrap is-scroll"><table class="admin-table"><thead><tr><th>Đơn / người mua</th><th>Sản phẩm</th><th>Trạng thái</th></tr></thead><tbody id="admin-orders"></tbody></table></div></div>
          </section>
          <section class="admin-card admin-span-6" id="complaints">
            <div class="admin-card-head"><div><h3>Khiếu nại review</h3><p>Phản hồi cần Admin xem xét.</p></div></div>
            <div class="admin-card-body"><div class="admin-complaints" id="admin-complaints"></div></div>
          </section>
          <section class="admin-card admin-span-6" id="provenance">
            <div class="admin-card-head"><div><h3>Nguồn gốc & kiểm toán</h3><p>Đối chiếu hash-chain trong PostgreSQL.</p></div><button class="btn btn-sm" type="button" data-verify>Kiểm tra chuỗi</button></div>
            <div class="admin-card-body"><p id="provenance-status" class="admin-feedback">Chưa chạy kiểm tra trong phiên này.</p><div class="table-wrap is-scroll" style="margin-top:10px"><table class="admin-table"><thead><tr><th>Sự kiện</th><th>Mã</th><th>Thời điểm</th><th>Trạng thái</th></tr></thead><tbody id="admin-audit"></tbody></table></div></div>
          </section>
        </div>
        <dialog class="admin-dialog" id="edit-product-dialog">
          <form class="admin-dialog-form" id="edit-product-form">
            <div class="admin-card-head"><div><h3>Chỉnh sửa sản phẩm</h3><p>Cập nhật thông tin đang hiển thị.</p></div><button class="icon-btn" type="button" data-close-edit aria-label="Đóng">×</button></div>
            <input name="product_id" type="hidden">
            <label>Tên sản phẩm<input name="name" maxlength="160" required></label>
            <label>Giá (₫)<input name="price" type="number" min="0" step="1000" required></label>
            <div class="admin-dialog-actions"><button class="btn" type="button" data-close-edit>Hủy</button><button class="btn btn-primary" type="submit">Lưu thay đổi</button></div>
          </form>
        </dialog>
      </div>`;
  }

  announce(message, isError = false) {
    const node = this.root.querySelector('#admin-feedback');
    if (!node) return;
    node.textContent = message;
    node.classList.toggle('is-error', isError);
  }

  async refresh() {
    if (this.busy || !this.root.querySelector('.admin-dashboard')) return;
    this.busy = true;
    this.announce('Đang đồng bộ dữ liệu…');
    try {
      const [dashboard, complaints, audit] = await Promise.all([
        this.request('/admin/dashboard'),
        this.request('/admin/complaints'),
        this.request('/admin/audit'),
      ]);
      this.data = { ...dashboard, complaints: complaints.complaints || [], events: audit.events || [] };
      this.renderData();
      this.announce(`Cập nhật lúc ${thoiDiem(new Date())}.`);
      this.scheduleRefresh();
    } catch (error) {
      if (/chỉ dành cho Admin|Admin/i.test(error.message)) {
        this.renderLogin('Phiên Admin đã hết hạn. Đăng nhập lại để tiếp tục.');
      } else {
        this.announce(error.message, true);
      }
      this.scheduleRefresh();
    } finally {
      this.busy = false;
    }
  }

  scheduleRefresh() {
    clearTimeout(this.refreshTimer);
    if (this.root.querySelector('.admin-dashboard')) {
      this.refreshTimer = setTimeout(() => this.refresh(), 30000);
    }
  }

  renderData() {
    const data = this.data;
    const stats = [
      ['Tài khoản', data.stats.users, 'Tài khoản ngoài tập dữ liệu'],
      ['Sản phẩm đang bán', data.stats.products, 'Danh mục đang hoạt động'],
      ['Đơn hàng', data.stats.orders, 'Đơn được lưu trong sàn'],
      ['Review hoạt động', data.stats.reviews, 'Bao gồm CSV và khách gửi'],
      ['Cần rà soát', data.stats.suspected, 'Được ML gắn cờ'],
      ['Chưa đọc', data.stats.unread, 'Thông báo vận hành'],
    ];
    this.root.querySelector('#admin-stats').innerHTML = stats.map(([label, value, note]) => `
      <article class="admin-stat"><p class="admin-stat-label">${escape(label)}</p><p class="admin-stat-value">${so(value)}</p><p class="admin-stat-meta">${escape(note)}</p></article>`).join('');

    const sim = data.simulation;
    this.root.querySelector('#simulation-toggle').checked = sim.enabled;
    this.root.querySelector('#simulation-label').textContent = sim.enabled ? 'Mô phỏng đang bật' : 'Mô phỏng đang tạm dừng';
    this.root.querySelector('#simulation-cycles').textContent = so(sim.cycle_count);
    this.root.querySelector('#simulation-limits').textContent = `${sim.limits.users} tài khoản · ${sim.limits.products} sản phẩm`;
    this.root.querySelector('#simulation-last').textContent = thoiDiem(sim.last_cycle_at);
    this.root.querySelector('#simulation-scan').textContent = thoiDiem(sim.last_scan_at);
    this.renderBreakdown(data.reviews || []);
    this.renderNotices(data.notifications || []);
    this.renderReviews();
    this.renderProducts();
    this.renderOrders(data.orders || []);
    this.renderComplaints(data.complaints);
    this.renderAudit(data.events);
  }

  renderBreakdown(reviews) {
    const total = Math.max(reviews.length, 1);
    const groups = [
      { label: 'Cần rà soát', value: reviews.filter((r) => r.ml_status === 'processed_suspected_fake').length, className: 'is-warn' },
      { label: 'Có vẻ đáng tin', value: reviews.filter((r) => r.ml_status === 'processed_real').length, className: '' },
      { label: 'Chưa phân loại', value: reviews.filter((r) => r.ml_status === 'not_processed').length, className: 'is-muted' },
      { label: 'Nguồn CSV', value: reviews.filter((r) => r.source === 'csv').length, className: 'is-muted' },
      { label: 'Khách / mô phỏng', value: reviews.filter((r) => r.source !== 'csv').length, className: '' },
    ];
    this.root.querySelector('#review-breakdown').innerHTML = groups.map((item) => `
      <div class="admin-bar-line"><span>${escape(item.label)}</span><div class="admin-bar-track"><div class="admin-bar-fill ${item.className}" style="width:${Math.round(item.value / total * 100)}%"></div></div><span class="admin-bar-value">${so(item.value)}</span></div>`).join('');
  }

  renderNotices(notices) {
    const node = this.root.querySelector('#admin-notices');
    const recent = notices.slice(0, 7);
    node.innerHTML = recent.length ? recent.map((item) => `
      <article class="admin-notice ${item.read ? '' : 'is-unread'}"><span class="admin-mark">${escape((item.type || '•').slice(0, 1).toUpperCase())}</span><div class="admin-notice-main"><strong>${escape(item.title)}</strong><p>${escape(item.message)}</p><time>${thoiDiem(item.created_at)}</time></div>${item.read ? '' : `<button class="admin-action" type="button" data-read-id="${item.id}">Đã đọc</button>`}</article>`).join('') : empty('Chưa có thông báo mới.');
  }

  renderReviews() {
    if (!this.data) return;
    const query = (this.root.querySelector('#review-search')?.value || '').trim().toLocaleLowerCase('vi');
    const status = this.root.querySelector('#review-status')?.value || '';
    const source = this.root.querySelector('#review-source')?.value || '';
    const rows = (this.data.reviews || []).filter((review) =>
      (!status || review.ml_status === status) && (!source || review.source === source) &&
      (!query || review.content.toLocaleLowerCase('vi').includes(query) || String(review.id).includes(query)));
    this.root.querySelector('#review-count').textContent = `${rows.length} review`;
    this.root.querySelector('#admin-reviews').innerHTML = rows.length ? rows.map((review) => `
      <tr><td><span class="admin-cell-title">#${review.id}</span><span class="admin-cell-sub">${thoiDiem(review.registered_at)}</span></td>
      <td class="admin-cell-content">${escape(review.content.slice(0, 260))}${review.content.length > 260 ? '…' : ''}</td>
      <td>${statusBadge(review.source)}${review.source_label ? `<span class="admin-cell-sub">Nhãn nguồn: ${escape(review.source_label)}</span>` : ''}</td>
      <td>${statusBadge(review.ml_status)}</td><td>${review.ml_status === 'processed_suspected_fake' ? '<span class="admin-cell-sub">Đã gắn cờ</span>' : `<button class="admin-action is-danger" type="button" data-flag-review="${review.id}">Đánh dấu cần rà soát</button>`}</td></tr>`).join('') : `<tr><td colspan="5">${empty('Không có review phù hợp bộ lọc.')}</td></tr>`;
  }

  renderProducts() {
    if (!this.data) return;
    const rows = this.data.products || [];
    this.root.querySelector('#admin-products').innerHTML = rows.length ? rows.map((product) => `
      <tr><td><span class="admin-cell-title">${escape(product.name)}</span><span class="admin-cell-sub">${escape(product.category)}${product.simulated ? ' · Mô phỏng' : ''}</span></td>
      <td>${money(product.price)}</td><td>${statusBadge(product.status)}</td><td>${product.status === 'active' ? `<div class="admin-row-actions"><button class="admin-action" type="button" data-edit-product="${product.id}" data-name="${escape(product.name)}" data-price="${product.price}">Sửa</button><button class="admin-action is-danger" type="button" data-delete-product="${product.id}">Ẩn</button></div>` : '<span class="admin-cell-sub">Dọn sau 30 ngày</span>'}</td></tr>`).join('') : `<tr><td colspan="4">${empty('Chưa có sản phẩm.')}</td></tr>`;
  }

  renderOrders(orders) {
    this.root.querySelector('#admin-orders').innerHTML = orders.length ? orders.map((order) => `
      <tr><td><span class="admin-cell-title">#${order.id} · ${escape(order.buyer)}</span><span class="admin-cell-sub">${thoiDiem(order.placed_at)} · SL ${order.quantity}</span></td><td class="admin-cell-content">${escape(order.product)}<span class="admin-cell-sub">${money(order.total)}</span></td><td>${statusBadge(order.status)}</td></tr>`).join('') : `<tr><td colspan="3">${empty('Chưa có đơn hàng.')}</td></tr>`;
  }

  renderComplaints(complaints) {
    const node = this.root.querySelector('#admin-complaints');
    node.innerHTML = complaints.length ? complaints.slice(0, 10).map((item) => `
      <article class="admin-complaint"><span class="admin-mark">!</span><div class="admin-complaint-main"><strong class="admin-cell-title">Review #${item.review_id} · ${escape(item.submitted_by)}</strong><p><b>${escape(item.reason)}</b></p><p>${escape(item.content.slice(0, 220))}${item.content.length > 220 ? '…' : ''}</p><small>${thoiDiem(item.created_at)}</small></div>${statusBadge(item.status)}</article>`).join('') : empty('Chưa có khiếu nại cần xử lý.');
  }

  renderAudit(events) {
    const rows = events.slice(0, 35);
    this.root.querySelector('#admin-audit').innerHTML = rows.length ? rows.map((event) => `
      <tr><td><span class="admin-cell-title">${escape(event.type.replaceAll('_', ' '))}</span><span class="admin-cell-sub">${event.review_id ? `Review #${event.review_id}` : event.product_id ? `Sản phẩm #${event.product_id}` : ''}</span></td><td>#${event.id}</td><td>${thoiDiem(event.at)}</td><td>${statusBadge(event.new || 'active')}</td></tr>`).join('') : `<tr><td colspan="4">${empty('Chưa có sự kiện.')}</td></tr>`;
  }

  async onSubmit(event) {
    const form = event.target;
    if (form.id === 'admin-login-form') {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      try {
        const result = await this.request('/login', { method: 'POST', body: values });
        if (result.user?.role !== 'admin') {
          await this.request('/logout', { method: 'POST', body: {} });
          this.root.querySelector('#admin-login-error').textContent = 'Tài khoản này không có quyền quản trị.';
          return;
        }
        this.user = result.user;
        this.renderDashboard();
        await this.refresh();
      } catch (error) {
        this.root.querySelector('#admin-login-error').textContent = error.message;
      }
      return;
    }
    if (form.id === 'admin-product-form') {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      try {
        await this.request('/admin/products/create', { method: 'POST', body: values });
        form.reset();
        this.announce('Đã thêm sản phẩm.');
        await this.refresh();
      } catch (error) { this.announce(error.message, true); }
      return;
    }
    if (form.id === 'edit-product-form') {
      event.preventDefault();
      const values = Object.fromEntries(new FormData(form).entries());
      try {
        await this.request('/admin/products/update', { method: 'POST', body: values });
        this.root.querySelector('#edit-product-dialog').close();
        this.announce('Đã cập nhật sản phẩm.');
        await this.refresh();
      } catch (error) { this.announce(error.message, true); }
    }
  }

  async onClick(event) {
    const button = event.target.closest('button');
    if (!button) return;
    try {
      if (button.matches('[data-refresh]')) { await this.refresh(); return; }
      if (button.matches('[data-signout]')) {
        await this.request('/logout', { method: 'POST', body: {} });
        clearTimeout(this.refreshTimer);
        this.renderLogin('Bạn đã đăng xuất khỏi trang quản trị.');
        return;
      }
      if (button.matches('[data-close-edit]')) { this.root.querySelector('#edit-product-dialog').close(); return; }
      if (button.matches('[data-read-all]')) {
        await this.request('/admin/notifications/read', { method: 'POST', body: {} });
        await this.refresh(); return;
      }
      if (button.matches('[data-read-id]')) {
        await this.request('/admin/notifications/read', { method: 'POST', body: { id: button.dataset.readId } });
        await this.refresh(); return;
      }
      if (button.matches('[data-flag-review]')) {
        await this.request('/admin/reviews/flag', { method: 'POST', body: { review_id: button.dataset.flagReview } });
        this.announce(`Review #${button.dataset.flagReview} đã được đưa vào diện rà soát.`);
        await this.refresh(); return;
      }
      if (button.matches('[data-edit-product]')) {
        const form = this.root.querySelector('#edit-product-form');
        form.elements.product_id.value = button.dataset.editProduct;
        form.elements.name.value = button.dataset.name;
        form.elements.price.value = button.dataset.price;
        this.root.querySelector('#edit-product-dialog').showModal(); return;
      }
      if (button.matches('[data-delete-product]')) {
        if (!window.confirm('Ẩn sản phẩm này? Sản phẩm sẽ được xóa vĩnh viễn sau 30 ngày.')) return;
        await this.request('/admin/products/delete', { method: 'POST', body: { product_id: button.dataset.deleteProduct } });
        this.announce('Đã ẩn sản phẩm; lịch sử được giữ lại trong thời gian lưu trữ.');
        await this.refresh(); return;
      }
      if (button.matches('[data-verify]')) {
        button.disabled = true;
        button.textContent = 'Đang kiểm tra…';
        const result = await this.request('/admin/provenance/verify', { method: 'POST', body: {} });
        const status = this.root.querySelector('#provenance-status');
        status.textContent = result.valid ? `Chuỗi hợp lệ · ${so(result.records_checked)} bản ghi đã kiểm tra.` : `Phát hiện bản ghi không hợp lệ: ${(result.invalid_record_ids || []).join(', ')}`;
        status.classList.toggle('is-error', !result.valid);
        button.disabled = false;
        button.textContent = 'Kiểm tra lại'; return;
      }
    } catch (error) {
      this.announce(error.message, true);
    }
  }

  onFilter(event) {
    if (['review-search', 'review-status', 'review-source'].includes(event.target.id)) this.renderReviews();
  }

  async onChange(event) {
    if (event.target.id !== 'simulation-toggle') return;
    const input = event.target;
    input.disabled = true;
    try {
      const result = await this.request('/admin/simulation', { method: 'POST', body: { enabled: input.checked } });
      this.announce(result.enabled ? 'Đã bật mô phỏng.' : 'Đã tạm dừng mô phỏng.');
      await this.refresh();
    } catch (error) {
      input.checked = !input.checked;
      this.announce(error.message, true);
    } finally { input.disabled = false; }
  }
}
