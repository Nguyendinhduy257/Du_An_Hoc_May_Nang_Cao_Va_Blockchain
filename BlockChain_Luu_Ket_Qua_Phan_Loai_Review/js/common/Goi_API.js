// Lớp gọi API duy nhất: mọi endpoint /api/* đi qua đây, không viết dữ liệu giả.

export const API_BASE = `${window.location.origin}/api/blockchain`;

async function xuLyPhanHoi(res, path) {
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

async function gui(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body) headers['Content-Type'] = 'application/json';

  let res;
  const method = String(options.method || 'GET').toUpperCase();
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...(method === 'GET' ? { cache: 'no-store' } : {}),
      headers,
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (e) {
    throw new Error(`Không kết nối được API tại ${API_BASE}`);
  }
  return xuLyPhanHoi(res, path);
}

async function guiFormData(path, formData) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      body: formData,
    });
  } catch (e) {
    throw new Error(`Không kết nối được API tại ${API_BASE}`);
  }
  return xuLyPhanHoi(res, path);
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
  themMucLucAuto: (body) => gui('/collections/auto/entries', { method: 'POST', body }),
  themMucLucBulk: (body) => gui('/collections/auto/entries/bulk', { method: 'POST', body }),
  suaMucLuc: (id, body) => gui(`/collections/entries/${id}`, { method: 'PATCH', body }),
  xoaMucLuc: (id) => gui(`/collections/entries/${id}`, { method: 'DELETE' }),

  tapDuLieu: () => gui('/dataset/list'),
  dangKyTapDuLieu: (formData) => guiFormData('/dataset/register', formData),
  thayCopyDataset: (id, formData) => guiFormData(`/dataset/${encodeURIComponent(id)}/copy`, formData),
  quetDataset: (id = null) => gui('/dataset/scan', { method: 'POST', body: id ? { dataset_id: id } : {} }),
  soSanhDataset: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return gui(`/dataset/${encodeURIComponent(id)}/diff${qs ? `?${qs}` : ''}`);
  },
  khoiPhucDataset: (id, body = {}) =>
    gui(`/dataset/${encodeURIComponent(id)}/restore`, { method: 'POST', body }),
  giuBanGocMoiDataset: (id, body = {}) =>
    gui(`/dataset/${encodeURIComponent(id)}/promote`, { method: 'POST', body }),
  loKetQua: () => gui('/results/list'),
  loKetQuaChiTiet: (id) => gui(`/results/${id}`),
  nguonGoc: () => gui('/provenance/list'),
  nguonGocChiTiet: (id) => gui(`/provenance/${encodeURIComponent(id)}`),
  xacMinh: (loId, reviewId) =>
    gui(`/verify/${encodeURIComponent(loId)}/${encodeURIComponent(reviewId)}`),
  timKiemHash: (hash) => gui(`/verify/hash?value=${encodeURIComponent(hash)}`),
  tamperStatus: () => gui('/demo/tamper/status'),
  taoTamper: () => gui('/demo/tamper', { method: 'POST', body: {} }),
  khoiPhucTamper: () => gui('/demo/restore', { method: 'POST', body: {} }),
  thongBao: () => gui('/notifications'),
  docThongBao: (id) => gui('/notifications/read', { method: 'POST', body: id ? { id } : {} }),
};
