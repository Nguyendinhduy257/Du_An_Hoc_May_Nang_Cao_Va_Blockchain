// Lớp gọi API duy nhất: mọi endpoint /api/* đi qua đây, không viết dữ liệu giả.

export const API_BASE = `${window.location.origin}/api/blockchain`;

async function gui(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body) headers['Content-Type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      headers,
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (e) {
    throw new Error(`Không kết nối được API tại ${API_BASE}`);
  }
  if (!res.ok) {
    let chiTiet = '';
    try {
      const loi = await res.json();
      chiTiet = loi && (loi.error || loi.message) ? ` — ${loi.error || loi.message}` : '';
    } catch (e) {
      chiTiet = '';
    }
    throw new Error(`API ${path} trả về ${res.status}${chiTiet}`);
  }
  if (res.status === 204) return null;
  return res.json();
}

export const api = {
  tongQuan: () => gui('/overview'),
  dashboardDetails: (params = {}) => gui(`/overview/details?${new URLSearchParams(params)}`),
  chuoi: () => gui('/chain'),

  boSuuTap: () => gui('/collections'),
  taoBoSuuTap: (body) => gui('/collections', { method: 'POST', body }),
  suaBoSuuTap: (id, body) => gui(`/collections/${id}`, { method: 'PATCH', body }),
  xoaBoSuuTap: (id) => gui(`/collections/${id}`, { method: 'DELETE' }),
  mucLuc: (id) => gui(`/collections/${id}/entries`),
  themMucLuc: (id, body) => gui(`/collections/${id}/entries`, { method: 'POST', body }),
  suaMucLuc: (id, body) => gui(`/collections/entries/${id}`, { method: 'PATCH', body }),
  xoaMucLuc: (id) => gui(`/collections/entries/${id}`, { method: 'DELETE' }),

  tapDuLieu: () => gui('/dataset/list'),
  dangKyTapDuLieu: (body) => gui('/dataset/register', { method: 'POST', body }),
  loKetQua: () => gui('/results/list'),
  loKetQuaChiTiet: (id) => gui(`/results/${id}`),
  nguonGoc: () => gui('/provenance/list'),
  nguonGocChiTiet: (id) => gui(`/provenance/${encodeURIComponent(id)}`),
  xacMinh: (loId, reviewId) =>
    gui(`/verify/${encodeURIComponent(loId)}/${encodeURIComponent(reviewId)}`),
  tamperStatus: () => gui('/demo/tamper/status'),
  taoTamper: () => gui('/demo/tamper', { method: 'POST', body: {} }),
  khoiPhucTamper: () => gui('/demo/restore', { method: 'POST', body: {} }),
};
