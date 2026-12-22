// Model Hash Collections: đọc danh sách collection, đọc mục lục hash, tạo/xóa collection và thẻ hash.

import { api } from '../common/Goi_API.js';

export class BoSuuTapHashModel {
  async taiDanhSach() {
    return api.boSuuTap();
  }

  async taiMucLuc(id) {
    return api.mucLuc(id);
  }

  async taoCollection(body) {
    return api.taoBoSuuTap(body);
  }

  async suaCollection(id, body) {
    return api.suaBoSuuTap(id, body);
  }

  async xoaCollection(id) {
    return api.xoaBoSuuTap(id);
  }

  async xoaNhieuCollection(ids) {
    return api.xoaNhieuBoSuuTap(ids);
  }

  async themMucLuc(id, body) {
    return api.themMucLuc(id, body);
  }

  async themMucLucAuto(body) {
    return api.themMucLucAuto(body);
  }

  async themMucLucBulk(collectionId, body) {
    return api.themMucLucBulk(collectionId, body);
  }

  async suaMucLuc(id, body) {
    return api.suaMucLuc(id, body);
  }

  async xoaMucLuc(id) {
    return api.xoaMucLuc(id);
  }

  async xoaNhieuMucLuc(ids) {
    return api.xoaNhieuMucLuc(ids);
  }

  async taiNguonTheoLoai(kind) {
    const rutGon = (text, max = 56) => {
      const s = String(text || '').replace(/\s+/g, ' ').trim();
      return s.length > max ? `${s.slice(0, max - 1)}…` : s;
    };

    if (kind === 'dataset') {
      const ds = await api.tapDuLieu();
      return (Array.isArray(ds) ? ds : []).map((d) => {
        const version = d.version || d.id || '';
        return {
          kind: 'dataset',
          ref_id: `dataset:${version}`,
          title: `Dataset ${version}`,
          hash_value: d.root || d.merkle_root || '',
          label: `Dataset ${version} • ${Number(d.row_count || 0)} dòng`,
          note: d.note || null,
        };
      });
    }

    if (kind === 'batch') {
      const batches = await api.loKetQua();
      return (Array.isArray(batches) ? batches : []).map((b) => {
        const id = b.id || b.batch_id || b.ma_lo || '';
        const reviews = (Array.isArray(b.reviews) ? b.reviews : []).map((r) => {
          const rid = r.id ?? r.review_id;
          return {
            kind: 'review',
            ref_id: `review:${rid}`,
            title: rutGon(r.text || r.content || r.review_text || `Review ${rid}`),
            hash_value: r.hash || r.normalized_hash || '',
            note: `Batch: ${id}`,
          };
        }).filter((r) => r.ref_id && r.ref_id !== 'review:undefined' && r.ref_id !== 'review:null');
        return {
          kind: 'batch',
          ref_id: `batch:${id}`,
          title: `Lô ${id}`,
          hash_value: b.merkle_root || b.batch_root || b.root || '',
          label: `Lô ${id} • ${Number(b.review_count ?? b.reviews ?? 0) || 0} review • ${b.model_version || b.model || ''}`.trim(),
          note: b.source_file ? `Nguồn: ${b.source_file}` : null,
          batch_id: id,
          reviews,
        };
      });
    }

    if (kind === 'review') {
      const batches = await api.loKetQua();
      const rows = [];
      for (const b of (Array.isArray(batches) ? batches : [])) {
        const batchId = b.id || b.batch_id || '';
        for (const r of (Array.isArray(b.reviews) ? b.reviews : [])) {
          const rid = r.id ?? r.review_id;
          if (rid == null) continue;
          rows.push({
            kind: 'review',
            ref_id: `review:${rid}`,
            title: rutGon(r.text || r.content || r.review_text || `Review ${rid}`),
            hash_value: r.hash || r.normalized_hash || '',
            label: `Review #${rid} • batch ${batchId} • ${rutGon(r.text || r.content || '', 40)}`,
            note: batchId ? `Batch: ${batchId}` : null,
          });
          if (rows.length >= 300) return rows;
        }
        if (rows.length >= 300) break;
      }
      return rows;
    }

    if (kind === 'proof') {
      const events = await api.nguonGoc();
      return (Array.isArray(events) ? events.slice(0, 80) : []).map((e) => {
        const id = e.id ?? '';
        const review = e.review_id != null ? `review ${e.review_id}` : 'không review';
        return {
          kind: 'proof',
          ref_id: `proof:${id}`,
          title: `Proof #${id} • ${e.action || 'event'}`,
          hash_value: e.event_hash || e.hash || '',
          label: `Proof #${id} • ${e.action || 'event'} • ${review}`,
          note: e.actor ? `Tác nhân: ${e.actor}` : null,
        };
      });
    }

    return [];
  }
}
