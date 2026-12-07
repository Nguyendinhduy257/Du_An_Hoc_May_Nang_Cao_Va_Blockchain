// Service Worker: Stale-While-Revalidate cho CSS/JS tĩnh (mở trang tức thì) + hỗ trợ ngoại tuyến.
const CACHE_NAME = 'trustreview-offline-shell-v30';

const APP_SHELL = [
  './Trang_Chinh.html',
  './Bo_Suu_Tap_Hash.html',
  './Tap_Du_Lieu.html',
  './Ket_Qua_ML.html',
  './Nguon_Goc.html',
  './Xac_Minh.html',
  './Thong_Bao.html',
  './roles/admin/index.html',
  './roles/admin/admin.css',
  './roles/shopper/index.html',
  './roles/shopper/shopper.css',
  './css/Giao_Dien.css',
  './css/pages/Trang_Chinh.css',
  './css/pages/Bo_Suu_Tap_Hash.css',
  './css/pages/Tap_Du_Lieu.css',
  './css/pages/Ket_Qua_ML.css',
  './css/pages/Nguon_Goc.css',
  './css/pages/Xac_Minh.css',
  './css/pages/Thong_Bao.css',
  './js/Khoi_Tao.js',
  './js/Khoi_Tao_Vai_Tro.js',
  './js/common/Bieu_Mau.js',
  './js/common/Bieu_Tuong.js',
  './js/common/Dinh_Dang.js',
  './js/common/Goi_API.js',
  './js/common/Hieu_Ung.js',
  './js/common/Hop_Thoai.js',
  './js/common/Khung_Giao_Dien.js',
  './js/common/Khung_Vai_Tro.js',
  './js/common/Phan_Trang.js',
  './js/controller/Admin_Controller.js',
  './js/controller/Shopper_Controller.js',
  './js/controller/Trang_Chinh_Controller.js',
  './js/controller/Bo_Suu_Tap_Hash_Controller.js',
  './js/controller/Tap_Du_Lieu_Controller.js',
  './js/controller/Ket_Qua_ML_Controller.js',
  './js/controller/Nguon_Goc_Controller.js',
  './js/controller/Xac_Minh_Controller.js',
  './js/controller/Thong_Bao_Controller.js',
  './js/model/Trang_Chinh_Model.js',
  './js/model/Bo_Suu_Tap_Hash_Model.js',
  './js/model/Tap_Du_Lieu_Model.js',
  './js/model/Ket_Qua_ML_Model.js',
  './js/model/Nguon_Goc_Model.js',
  './js/model/Xac_Minh_Model.js',
  './js/model/Thong_Bao_Model.js',
  './js/view/Trang_Chinh_View.js',
  './js/view/Bo_Suu_Tap_Hash_View.js',
  './js/view/Tap_Du_Lieu_View.js',
  './js/view/Ket_Qua_ML_View.js',
  './js/view/Nguon_Goc_View.js',
  './js/view/Xac_Minh_View.js',
  './js/view/Thong_Bao_View.js',
  // Thư viện modal/toast dùng chung toàn dự án (phục vụ từ Web/ qua server).
  '/ui_modal.js',
  '/ui_modal.css',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.allSettled(APP_SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  if (request.mode !== 'navigate' && /\.(?:js|css|svg|png|jpg|jpeg|webp|ico)$/i.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(request, { ignoreSearch: true });
        const networkFetch = fetch(request)
          .then((response) => {
            if (response && response.ok) {
              cache.put(request, response.clone()).catch(() => {});
            }
            return response;
          })
          .catch(() => null);
        if (cached) {
          event.waitUntil(networkFetch);
          return cached;
        }
        const fresh = await networkFetch;
        if (fresh) return fresh;
        return new Response('Ngoại tuyến: chưa có bản lưu cho tài nguyên này.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
    );
    return;
  }

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;
        if (request.mode === 'navigate') {
          const fallback = await caches.match('./Trang_Chinh.html');
          if (fallback) return fallback;
        }
        return new Response('Ngoại tuyến: chưa có bản lưu cho tài nguyên này.', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
  );
});
