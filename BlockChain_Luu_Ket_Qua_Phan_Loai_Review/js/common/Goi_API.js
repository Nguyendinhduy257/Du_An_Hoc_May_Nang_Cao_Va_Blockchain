// Lớp gọi API duy nhất: mọi endpoint /api/* đi qua đây, không viết dữ liệu giả.

export const API_BASE = `${window.location.origin}/api/blockchain`;

const OFFLINE_CACHE_PREFIX = 'tr_offline_api_v1:';
const MAX_OFFLINE_ENTRY_CHARS = 1_200_000;

function phatTrangThaiKetNoi(offline, savedAt = null) {
  try {
    window.dispatchEvent(new CustomEvent('ket-noi-trang-thai', {
      detail: { offline: Boolean(offline), savedAt },
    }));
  } catch (_e) {}
}

function docCacheNgoaiTuyen(path) {
  try {
    const raw = localStorage.getItem(`${OFFLINE_CACHE_PREFIX}${path}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !('data' in parsed)) return null;
    return parsed;
  } catch (_e) {
    return null;
  }
}

function donCacheCuNhat() {
  try {
    const entries = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!key || !key.startsWith(OFFLINE_CACHE_PREFIX)) continue;
      let savedAt = 0;
      try {
        savedAt = Number(JSON.parse(localStorage.getItem(key) || '{}').savedAt) || 0;
      } catch (_e) {}
      entries.push({ key, savedAt });
    }
    entries.sort((a, b) => a.savedAt - b.savedAt);
    const removeCount = Math.max(1, Math.ceil(entries.length / 3));
    entries.slice(0, removeCount).forEach((item) => localStorage.removeItem(item.key));
  } catch (_e) {}
}

function luuCacheNgoaiTuyen(path, data) {
  try {
    const serialized = JSON.stringify({ savedAt: Date.now(), data });
    if (serialized.length > MAX_OFFLINE_ENTRY_CHARS) return;
    localStorage.setItem(`${OFFLINE_CACHE_PREFIX}${path}`, serialized);
  } catch (err) {
    if (err && (err.name === 'QuotaExceededError' || err.code === 22)) {
      donCacheCuNhat();
      try {
        const serialized = JSON.stringify({ savedAt: Date.now(), data });
        if (serialized.length <= MAX_OFFLINE_ENTRY_CHARS) {
          localStorage.setItem(`${OFFLINE_CACHE_PREFIX}${path}`, serialized);
        }
      } catch (_e2) {}
    }
  }
}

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
    if (method === 'GET') {
      const cached = docCacheNgoaiTuyen(path);
      if (cached) {
        phatTrangThaiKetNoi(true, cached.savedAt);
        return cached.data;
      }
      phatTrangThaiKetNoi(true, null);
      throw new Error('Mất kết nối máy chủ và chưa có dữ liệu ngoại tuyến cho mục này.');
    }
    phatTrangThaiKetNoi(true, null);
    throw new Error('Đang ở chế độ ngoại tuyến (mất kết nối máy chủ) — chỉ xem được dữ liệu đã lưu trên máy.');
  }

  if (method === 'GET' && [502, 503, 504].includes(res.status)) {
    const cached = docCacheNgoaiTuyen(path);
    if (cached) {
      phatTrangThaiKetNoi(true, cached.savedAt);
      return cached.data;
    }
  }

  const data = await xuLyPhanHoi(res, path);
  if (method === 'GET') {
    luuCacheNgoaiTuyen(path, data);
    phatTrangThaiKetNoi(false, null);
  }
  return data;
}

export function docCacheNhanh(path) {
  const cached = docCacheNgoaiTuyen(path);
  return cached ? cached.data : null;
}

async function guiFormData(path, formData) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      body: formData,
    });
  } catch (e) {
    phatTrangThaiKetNoi(true, null);
    throw new Error('Đang ở chế độ ngoại tuyến (mất kết nối máy chủ) — chưa thể tải file lên server.');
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
  xoaNhieuBoSuuTap: (ids) => gui('/collections/bulk-delete', { method: 'POST', body: { ids } }),
  mucLuc: (id) => gui(`/collections/${id}/entries`),
  themMucLuc: (id, body) => gui(`/collections/${id}/entries`, { method: 'POST', body }),
  themMucLucAuto: (body) => gui('/collections/auto/entries', { method: 'POST', body }),
  themMucLucBulk: (collectionId, body) => {
    const target = collectionId ? encodeURIComponent(collectionId) : 'auto';
    return gui(`/collections/${target}/entries/bulk`, { method: 'POST', body });
  },
  suaMucLuc: (id, body) => gui(`/collections/entries/${id}`, { method: 'PATCH', body }),
  xoaMucLuc: (id) => gui(`/collections/entries/${id}`, { method: 'DELETE' }),
  xoaNhieuMucLuc: (ids) => gui('/collections/entries/bulk-delete', { method: 'POST', body: { ids } }),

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
  suaDutGayProvenance: (mode) => gui('/provenance/repair', { method: 'POST', body: { mode } }),
  suaDutGayMerkle: (batchId, mode = 'restore') =>
    gui('/merkle/repair', { method: 'POST', body: { batch_id: batchId, mode } }),
  boPhieuDangMo: () => gui('/governance/active'),
  taoBoPhieu: (body) => gui('/governance/proposals', { method: 'POST', body }),
  boPhieu: (id, body) => gui(`/governance/proposals/${encodeURIComponent(id)}/vote`, { method: 'POST', body }),
  moLaiBoPhieu: (id) => gui(`/governance/proposals/${encodeURIComponent(id)}/reopen`, { method: 'POST', body: {} }),
  dongBoPhieu: (id) => gui(`/governance/proposals/${encodeURIComponent(id)}/close`, { method: 'POST', body: {} }),
  thongBao: () => gui('/notifications'),
  docThongBao: (id) => gui('/notifications/read', { method: 'POST', body: id ? { id } : {} }),
};
