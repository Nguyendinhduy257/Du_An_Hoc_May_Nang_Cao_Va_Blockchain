import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, thoiDiem } from '../common/Dinh_Dang.js';
import { taoThanhPhanTrang, ganVienThuoc } from '../common/Phan_Trang.js';
import { moLop, dongLop } from '../common/Hop_Thoai.js';

export class TrangChinhView {
  render({ duLieu, loi, soDanhMuc = 10, soReview = 10, danhMucMoRong = false, reviewMoRong = false }) {
    const app = document.getElementById('app');
    if (!app) return;
    if (loi) { app.innerHTML = this.khungLoi(loi); return; }
    if (!duLieu) { app.innerHTML = '<div class="card hien-dan"><div class="card-body">Đang tải dữ liệu tổng quan…</div></div>'; return; }
    app.innerHTML = this.khungTongQuan(duLieu, { soDanhMuc, soReview, danhMucMoRong, reviewMoRong });
  }

  khungLoi(loi) {
    return `<div class="card hien-dan"><div class="state state-error"><span class="state-icon">${bieuTuong('canh_bao',17)}</span><p class="state-title">Không đọc được dữ liệu tổng quan</p><p class="state-text">${thoat(loi)}</p><button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi',14)} Thử lại</button></div></div>`;
  }

  khungTongQuan(d, state) {
    const cats = [...(d.co || [])].sort((a,b) => Number(b.n)-Number(a.n) || String(a.category).localeCompare(String(b.category)));
    const shownCats = state.danhMucMoRong ? cats.length : Math.min(state.soDanhMuc,cats.length);
    const reviews = d.flagged_reviews || [];
    const shownReviews = state.reviewMoRong ? reviews.length : Math.min(state.soReview,reviews.length);
    const maxCategory = Math.max(1, Number(cats[0]?.n) || 0);
    const catRows = cats.slice(0,shownCats).map((m,i) => `<button class="dashboard-category" data-modal-type="flagged" data-category="${thoat(m.category || 'Khác')}"><span class="bar-top"><span class="bar-label">${thoat(m.category || 'Khác')}</span><span class="bar-value">${so(m.n)}</span></span><span class="bar-track"><span class="bar-fill" data-muc="${Math.round((Number(m.n)/maxCategory)*100)}" style="--tre:${240+i*35}ms"></span></span></button>`).join('');
    const reviewRows = reviews.slice(0,shownReviews).map((r,i) => `<article class="flagged-review hien-dan" style="--tre:${Math.min(i,8)*45}ms"><div class="flagged-review-top"><span class="chip chip-sm">${thoat(r.category || 'Khác')}</span><span class="flagged-score">${r.fake_probability == null ? 'Chưa có điểm' : Math.round(Number(r.fake_probability)*100)+'%'} điểm mô hình</span></div><p class="flagged-review-text">${thoat(r.content || '')}</p><div class="flagged-review-meta"><span>${thoat(r.product_name || 'Sản phẩm')}</span><span>${Number(r.rating)||0}/5 ★</span></div></article>`).join('');
    const controls = (kind, count, shown, expanded) => count <= 10 ? '' : `<div class="dashboard-list-actions"><button class="btn btn-sm btn-quiet" data-hanh-dong="more-${kind}">${bieuTuong('mo_lo',15)} Xem thêm 10 ${kind === 'category' ? 'danh mục mới' : 'review mới'}</button><button class="btn btn-sm btn-quiet" data-hanh-dong="all-${kind}">${bieuTuong('tong_quan',15)} ${expanded ? 'Thu gọn' : kind === 'category' ? 'Xem toàn bộ danh mục' : 'Xem toàn bộ review'}</button><span>${shown}/${count}</span></div>`;
    const batches = (d.gan_day || []).map(b => `<tr tabindex="0" role="button" data-modal-type="flagged" data-batch="${thoat(b.batch_id || b.id || '')}"><td class="cell-strong">${thoat(b.batch_id || b.id || '—')}</td><td class="cell-muted">${thoat(b.source_file || 'Dữ liệu đã nhập')}</td><td class="cell-muted">${thoat(b.model_version || '—')}</td><td class="cell-num">${so(b.review_count)}</td><td class="cell-muted cell-num">${thoat(thoiDiem(b.created_at || b.registered_at))}</td></tr>`).join('') || '<tr><td colspan="5">Chưa có batch đăng ký.</td></tr>';
    return `<div class="stack"><div class="stat-grid dashboard-stat-grid">
      ${this.stat('Batch',d.batches,'Batch đã phân loại','batches',0)}${this.stat('Review phân loại',d.predicted_reviews,'Kết quả từ mô hình','predictions',55)}${this.stat('Hash Collection',d.collections,'Bộ sưu tập hash','collections',110)}${this.stat('Nguồn gốc',d.provenance,'Lịch sử review','provenance',165)}${this.stat('Khách gửi',d.customer_reviews,'Review từ khách hàng','customer_reviews',220)}${this.stat('Đang bán',d.active_product_reviews,'Review của sản phẩm mở bán','active_product_reviews',275)}
      </div><div class="stat-breathing" aria-hidden="true"><span class="stat-breathing__line"></span></div><section class="card dashboard-flagged hien-dan" style="--tre:340ms" data-collapse-card="dashboard-flagged" data-collapse-summary="${so(cats.length)} danh mục · ${so(Number(d.flagged_total || reviews.length))} review gắn cờ"><div class="card-head"><div><h2 class="card-title">Review bị gắn cờ</h2><p class="card-sub">Nhóm theo danh mục sản phẩm. Điểm mô hình là tín hiệu dự đoán.</p></div><button class="btn btn-sm" data-modal-type="flagged">${bieuTuong('ket_qua',15)} Xem tất cả review</button></div><div class="card-body flagged-review-body"><h3 class="dashboard-subtitle">Danh mục sản phẩm</h3><div class="category-scroll"><div class="bars">${catRows || '<p class="state-text">Chưa có review bị gắn cờ.</p>'}</div></div>${controls('category',cats.length,shownCats,state.danhMucMoRong)}<h3 class="dashboard-subtitle">Review nổi bật / mới nhất</h3><div class="flagged-review-scroll"><div class="flagged-review-grid">${reviewRows || '<p class="state-text">Chưa có review bị gắn cờ.</p>'}</div></div>${controls('review',Number(d.flagged_total || reviews.length),shownReviews,state.reviewMoRong)}</div></section>
      <section class="card hien-dan" style="--tre:430ms" data-collapse-card="dashboard-batches" data-collapse-summary="${so((d.gan_day || []).length)} lô gần đây"><div class="card-head"><div><h2 class="card-title">Batch gần đây</h2><p class="card-sub">Chọn một batch để xem review bị gắn cờ thuộc batch đó.</p></div><a class="link" href="Ket_Qua_ML.html">Xem tất cả</a></div><div class="table-wrap"><table class="table"><thead><tr><th>Mã batch</th><th>Nguồn</th><th>Model</th><th>Review đã phân loại</th><th>Thời điểm</th></tr></thead><tbody>${batches}</tbody></table></div></section></div><div id="dashboard-modal-root"></div>`;
  }

  stat(label,value,note,type,delay=0) { return `<button class="stat stat-action hien-dan" style="--tre:${delay}ms" title="${thoat(label)}" data-modal-type="${type}"><span class="stat-label">${thoat(label)}</span><span class="stat-value">${so(value)}</span><span class="stat-meta">${thoat(note)}</span></button>`; }

  dongModal() {
    const root = document.getElementById('dashboard-modal-root');
    if (root) root.innerHTML = '';
    dongLop(null, { key: 'dashboard-modal' });
  }

  modal({ title, rows = [], total = 0, offset = 0, limit = 10, loading = false, error = '', direction = 'next' }) {
    const body = loading
      ? `<div class="pagination-skeleton" aria-label="Đang tải dữ liệu">${Array.from({length:7},()=>'<div class="skeleton-row"><i></i><i></i><i></i></div>').join('')}</div>`
      : error ? `<p class="state-text">${thoat(error)}</p>`
      : rows.length ? `<div class="dashboard-modal-list" data-direction="${direction}">${rows.map((r,i) => `<article class="dashboard-modal-review" style="--row-delay:${Math.min(i,11)*32}ms"><div><strong>#${so(r.id)} · ${thoat(r.product_name || 'Sản phẩm')}</strong><span>${thoat(r.category || 'Khác')} · ${so(r.rating)}/5 · ${thoat(r.author || 'Tài khoản ẩn danh')}</span></div><p>${thoat(r.content || '')}</p><small>${thoat(r.ml_status || '')} · ${r.fake_probability == null ? 'Chưa có điểm' : Math.round(Number(r.fake_probability)*100)+'%'} · ${thoat(r.batch_id || 'Không có batch')} · ${thoat(thoiDiem(r.registered_at))}</small></article>`).join('')}</div>`
      : '<p class="state-text">Không có review phù hợp.</p>';
    const root = document.getElementById('dashboard-modal-root');
    if (!root) return;
    const wasOpen = Boolean(root.querySelector('[data-dashboard-modal]'));
    const page = Math.floor(offset / limit) + 1;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const pager = taoThanhPhanTrang({trang:page,tongTrang:totalPages,batDau:offset,tongKetQua:total,kichThuoc:limit,nhan:'kết quả',khoa:'dashboard-modal'});
    root.innerHTML = `
      <div class="ui-overlay${wasOpen ? '' : ' is-entering'}" data-dashboard-modal>
        <button type="button" class="ui-overlay__backdrop" data-modal-close aria-label="Đóng"></button>
        <section class="ui-modal ui-modal--lg" role="dialog" aria-modal="true" aria-labelledby="dashboard-modal-title">
          <header class="ui-modal__head">
            <span class="ui-modal__icon" aria-hidden="true">&#9776;</span>
            <div class="ui-modal__titles">
              <p class="ui-modal__eyebrow">Tổng quan &middot; Chi tiết danh sách</p>
              <h2 class="ui-modal__title" id="dashboard-modal-title">${thoat(title)}</h2>
            </div>
            <button type="button" class="ui-modal__close" data-modal-close aria-label="Đóng">&times;</button>
          </header>
          <div class="ui-modal__body ui-modal__body--flush">${body}</div>
          <footer class="ui-modal__foot" style="justify-content:stretch">${pager}</footer>
        </section>
      </div>`;
    if (!loading) ganVienThuoc(root);
    if (loading) root.querySelector('.pagination-unified')?.classList.add('is-processing');
    const overlay = root.querySelector('[data-dashboard-modal]');
    moLop(overlay, {
      key: 'dashboard-modal',
      autoFocus: !wasOpen,
      dismiss: () => overlay?.querySelector('[data-modal-close]')?.click(),
    });
  }
}
