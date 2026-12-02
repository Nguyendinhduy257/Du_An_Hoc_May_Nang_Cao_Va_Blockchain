// Controller Sàn mua hàng: dựng lại storefront từ giao diện marketplace do máy chủ API phục vụ.
// Toàn bộ hành vi mua bán nằm trong app.js của marketplace; controller này chỉ lắp khung.
//
// Có hai nguồn giao diện để chạy được cả khi mở bằng máy chủ tĩnh và khi chạy api_server.py:
//   - /marketplace/            : api_server.py phục vụ (chế độ chuẩn)
//   - SanThuongMaiGiaLap/...   : bản tĩnh trong repo, dùng khi chỉ có http.server
// Nhưng dữ liệu vẫn phải do /api/marketplace cung cấp, nên nếu API không chạy thì
// trang báo rõ cách bật thay vì hiển thị một cửa hàng rỗng, không bấm được.

const NGUON_GIAO_DIEN = ['/marketplace/', '../../../SanThuongMaiGiaLap/index.html'];
const NGUON_APP = ['/marketplace/app.js', '../../../SanThuongMaiGiaLap/app.js'];

function thoatChuoi(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

export class ShopperController {
  constructor() {
    this.root = document.querySelector('#app');
  }

  async init() {
    document.querySelector('.page')?.classList.add('shopper-page');
    this.hienDangMo();
    try {
      await this.kiemTraApi();
      const source = await this.taiGiaoDien();
      this.renderGiaoDien(source);
      this.connectSideNavigation();
      await this.taiApp();
    } catch (error) {
      this.showGate(error.message);
    }
  }

  hienDangMo() {
    this.root.innerHTML = '<div class="state state-inline"><span class="state-title">Đang kết nối sàn mua hàng…</span><p class="state-text">Chờ phản hồi từ /api/marketplace/session.</p></div>';
  }

  async kiemTraApi() {
    let response;
    try {
      response = await fetch('/api/marketplace/session', { credentials: 'same-origin' });
    } catch {
      throw new Error('Chưa kết nối được API của sàn.');
    }
    if (response.status === 404 || response.status === 501) {
      throw new Error('Máy chủ hiện tại không phục vụ API của sàn.');
    }
  }

  async taiGiaoDien() {
    for (const url of NGUON_GIAO_DIEN) {
      try {
        const response = await fetch(url, { credentials: 'same-origin' });
        if (response.ok) return response.text();
      } catch {
        /* Thử nguồn kế tiếp. */
      }
    }
    throw new Error('Không tìm thấy giao diện sàn trong repo.');
  }

  async taiApp() {
    for (const url of NGUON_APP) {
      const daNap = await new Promise((resolve) => {
        const script = document.createElement('script');
        script.src = url;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.append(script);
      });
      if (daNap) return;
    }
  }

  renderGiaoDien(source) {
    const page = new DOMParser().parseFromString(source, 'text/html');
    const header = page.querySelector('header.topbar');
    const content = page.querySelector('main#main');
    const footer = page.querySelector('footer.footer');
    if (!header || !content || !footer) throw new Error('Giao diện sàn thiếu cấu trúc topbar/main/footer.');

    header.classList.add('store-topbar');
    header.querySelector('.brand')?.classList.add('store-brand');
    header.querySelector('.brand')?.setAttribute('href', './index.html');
    header.querySelectorAll('.nav-link').forEach((link) => link.classList.add('store-nav-link'));
    footer.classList.add('store-footer');

    const mainContent = document.createElement('div');
    mainContent.id = 'main';
    mainContent.className = 'store-main';
    mainContent.innerHTML = content.innerHTML;

    this.root.replaceChildren(
      page.querySelector('.skip-link') ? document.importNode(page.querySelector('.skip-link'), true) : document.createComment('storefront'),
      document.importNode(header, true),
      mainContent,
      document.importNode(footer, true),
      ...Array.from(page.querySelectorAll('dialog, #toast')).map((node) => document.importNode(node, true)),
    );
  }

  connectSideNavigation() {
    document.querySelectorAll('.sidebar .nav-link[href^="#"]').forEach((link) => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const view = link.getAttribute('href').includes('orders-view') ? 'orders' : 'store';
        this.root.querySelector(`.store-nav-link[data-view="${view}"]`)?.click();
        document.querySelectorAll('.sidebar .nav-link').forEach((item) => item.classList.remove('is-active'));
        link.classList.add('is-active');
        this.root.querySelector('.store-topbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }

  // Trạng thái "chưa có API": giải thích đúng nguyên nhân và cách chạy, không giả lập dữ liệu.
  showGate(message) {
    document.querySelector('.page')?.classList.remove('shopper-page');
    this.root.innerHTML = `
      <div class="stack">
        <section class="card">
          <div class="state state-inline state-error">
            <p class="state-title">Sàn mua hàng cần máy chủ API</p>
            <p class="state-text">${thoatChuoi(message)} Sàn dùng chung dữ liệu PostgreSQL với ứng dụng chính, nên phải chạy qua <code>api_server.py</code>.</p>
            <p class="state-text">Mở terminal tại thư mục gốc dự án và chạy <code>python MaNguon\\BlockChain\\api_server.py</code>, sau đó mở lại trang này tại cổng 8000.</p>
          </div>
        </section>
        <section class="card">
          <div class="card-head">
            <div>
              <h2 class="card-title">Vì sao không hiển thị dữ liệu mẫu?</h2>
              <p class="card-sub">Trang không tự sinh sản phẩm hay đơn hàng giả.</p>
            </div>
          </div>
          <div class="card-body">
            <ol class="checklist">
              <li class="checklist-item"><span class="checklist-mark">1</span><span><span class="checklist-title">Cần API đang chạy</span><span class="checklist-sub">Địa chỉ <code>/api/marketplace</code> do <code>MaNguon\\BlockChain\\api_server.py</code> phục vụ.</span></span></li>
              <li class="checklist-item"><span class="checklist-mark">2</span><span><span class="checklist-title">Cần PostgreSQL sẵn sàng</span><span class="checklist-sub">Container <code>fakereview_db</code> tại cổng 5434, khởi động bằng Docker Compose.</span></span></li>
              <li class="checklist-item"><span class="checklist-mark">3</span><span><span class="checklist-title">Đăng nhập bằng tài khoản khách</span><span class="checklist-sub">Sàn dùng phiên đăng nhập riêng, không dùng tài khoản Admin.</span></span></li>
            </ol>
          </div>
        </section>
      </div>`;
  }
}
