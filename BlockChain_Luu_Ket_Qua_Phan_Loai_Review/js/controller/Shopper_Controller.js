export class ShopperController {
  constructor() {
    this.root = document.querySelector('#app');
  }

  async init() {
    document.querySelector('.page')?.classList.add('shopper-page');
    this.root.innerHTML = '<div class="state"><span class="state-title">Đang mở sàn mua hàng…</span></div>';
    try {
      const response = await fetch('/marketplace/');
      if (!response.ok) throw new Error(`Không tải được giao diện sàn (${response.status})`);
      const source = await response.text();
      const page = new DOMParser().parseFromString(source, 'text/html');
      const header = page.querySelector('header.topbar');
      const content = page.querySelector('main#main');
      const footer = page.querySelector('footer.footer');
      if (!header || !content || !footer) throw new Error('Thiếu cấu trúc giao diện sàn');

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

      this.connectSideNavigation();
      const script = document.createElement('script');
      script.src = '/marketplace/app.js';
      script.onerror = () => this.showError('Không tải được chức năng sàn. Hãy tải lại trang.');
      document.body.append(script);
    } catch (error) {
      this.showError(error.message);
    }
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

  showError(message) {
    this.root.innerHTML = `<section class="card"><div class="state state-error"><p class="state-title">Không mở được sàn mua hàng</p><p class="state-text">${String(message).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])}</p><a class="btn" href="../../Trang_Chinh.html">Về ứng dụng chính</a></div></section>`;
  }
}
