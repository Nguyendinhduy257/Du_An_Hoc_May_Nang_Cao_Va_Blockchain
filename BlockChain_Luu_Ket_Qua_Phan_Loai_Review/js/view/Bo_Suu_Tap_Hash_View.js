// View Hash Collections: render lưới collection, drawer chi tiết với mục lục hash và form thêm thẻ hash.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, ngay } from '../common/Dinh_Dang.js';
import { hienLoiBieuMau } from '../common/Bieu_Mau.js';

const LOAI_MUC_LUC = ['batch', 'dataset', 'review', 'proof', 'other'];

export class BoSuuTapHashView {
  render({ duLieu, loi }) {
    const app = document.getElementById('app');
    if (!app) return;

    if (loi) {
      app.innerHTML = this.khungLoi(loi);
      return;
    }
    if (!duLieu) {
      app.innerHTML = this.khungDangTai();
      return;
    }
    app.innerHTML = this.khungDanhSach(duLieu);
  }

  khungDangTai() {
    const the = Array.from({ length: 3 })
      .map(() => `
        <div class="collection-card">
          <div class="skeleton skeleton-line w-70"></div>
          <div class="skeleton skeleton-line w-90"></div>
          <div class="skeleton skeleton-line w-40"></div>
        </div>`)
      .join('');

    return `<div class="collection-grid">${the}</div>`;
  }

  khungLoi(thongDiep) {
    return `
      <div class="card">
        <div class="state state-error">
          <span class="state-icon">${bieuTuong('canh_bao', 17)}</span>
          <p class="state-title">Không đọc được danh sách collection</p>
          <p class="state-text">${thoat(thongDiep)}</p>
          <p class="state-text">Kiểm tra Node API đang chạy, rồi thử lại.</p>
          <button class="btn btn-sm" data-hanh-dong="thu-lai">${bieuTuong('lam_moi', 14)} Thử lại</button>
        </div>
      </div>`;
  }

  khungDanhSach(danhSach) {
    const tongThe = danhSach.reduce((tong, muc) => tong + (Number(muc.entry_count) || 0), 0);
    const tomTat = `${so(danhSach.length)} collection · ${so(tongThe)} thẻ hash`;

    const noiDung = danhSach.length === 0
      ? `<div class="card">
           <div class="state">
             <span class="state-icon">${bieuTuong('trong', 17)}</span>
             <p class="state-title">Chưa có collection</p>
             <p class="state-text">Collection gom các hash theo mục đích: dataset gốc, batch kết quả hoặc proof cần đối chiếu.</p>
             <button class="btn btn-primary btn-sm" data-hanh-dong="mo-tao">${bieuTuong('them', 14)} Tạo collection</button>
           </div>
         </div>`
      : `<div class="collection-grid">${danhSach.map((muc, chiSo) => this.theCollection(muc, chiSo)).join('')}</div>`;

    return `
      <div class="toolbar hien-dan">
        <p class="toolbar-meta">${tomTat}</p>
        <button class="btn btn-primary" data-hanh-dong="mo-tao">${bieuTuong('them', 15)} Tạo collection</button>
      </div>

      ${noiDung}

      <div class="modal" id="modalTao">
        <div class="modal-backdrop" data-hanh-dong="dong-tao"></div>
        <div class="modal-panel">
          <div class="modal-head">
            <div>
              <h2 class="card-title" id="tieuDeModalCollection">Tạo collection</h2>
              <p class="card-sub" id="moTaModalCollection">Lớp tổ chức trên giao diện và PostgreSQL, không tạo stack riêng trên chain.</p>
            </div>
            <button class="icon-btn" data-hanh-dong="dong-tao" title="Đóng">${bieuTuong('dong', 16)}</button>
          </div>
          <form class="modal-body" data-bieu-mau="tao" data-che-do="tao" novalidate>
            <input type="hidden" id="idCollectionSua" name="id" value="" />
            <div class="field">
              <label class="label" for="tenCollection">Tên collection</label>
              <input class="input" id="tenCollection" name="name" placeholder="Batch đối chiếu tháng 11" required />
            </div>
            <div class="field">
              <label class="label" for="mucDichCollection">Mục đích</label>
              <input class="input" id="mucDichCollection" name="purpose" placeholder="Lưu trữ, kiểm chứng, đối chiếu" />
            </div>
            <div class="field">
              <label class="label" for="moTaCollection">Mô tả</label>
              <textarea class="textarea" id="moTaCollection" name="description" rows="3" placeholder="Ghi chú ngắn về nội dung collection"></textarea>
            </div>
            <p class="form-error" data-loi="tao" hidden></p>
            <div class="form-actions">
              <button type="button" class="btn" data-hanh-dong="dong-tao">Hủy</button>
              <button type="submit" class="btn btn-primary" id="nutLuuCollection">Tạo collection</button>
            </div>
          </form>
        </div>
      </div>

      <div class="drawer" id="drawerChiTiet"></div>`;
  }

  theCollection(muc, chiSo = 0) {
    return `
      <article class="collection-card hien-dan" role="button" tabindex="0" style="--tre:${60 + chiSo * 60}ms"
               data-hanh-dong="mo-chi-tiet" data-id="${thoat(muc.id)}" data-ten="${thoat(muc.name)}">
        <div class="collection-head">
          <h3 class="collection-name">${thoat(muc.name)}</h3>
          <div style="display:flex;gap:6px;align-items:center">
            <button class="icon-btn" data-hanh-dong="mo-sua-bo-suu-tap"
                    data-id="${thoat(muc.id)}" title="Sửa collection">
              ${bieuTuong('sua', 15)}
            </button>
            <button class="icon-btn is-danger" data-hanh-dong="xoa-bo-suu-tap"
                    data-id="${thoat(muc.id)}" data-ten="${thoat(muc.name)}" title="Xóa collection">
              ${bieuTuong('xoa', 15)}
            </button>
          </div>
        </div>
        <p class="collection-desc">${muc.description ? thoat(muc.description) : 'Không có mô tả.'}</p>
        <div class="collection-foot">
          <span class="chip chip-sm">${muc.purpose ? thoat(muc.purpose) : 'Chưa phân loại'}</span>
          <span class="spacer"></span>
          <span class="num">${so(muc.entry_count)} thẻ</span>
          <span>·</span>
          <span>${ngay(muc.created_at)}</span>
        </div>
      </article>`;
  }

  moFormTao(collection = null) {
    const modal = document.getElementById('modalTao');
    const form = modal?.querySelector('[data-bieu-mau="tao"]');
    if (!modal || !form) return;
    const sua = Boolean(collection?.id);
    form.dataset.cheDo = sua ? 'sua' : 'tao';
    form.querySelector('#idCollectionSua').value = sua ? String(collection.id) : '';
    form.querySelector('#tenCollection').value = collection?.name || '';
    form.querySelector('#mucDichCollection').value = collection?.purpose || '';
    form.querySelector('#moTaCollection').value = collection?.description || '';
    const tieuDe = document.getElementById('tieuDeModalCollection');
    const moTa = document.getElementById('moTaModalCollection');
    const nut = document.getElementById('nutLuuCollection');
    if (tieuDe) tieuDe.textContent = sua ? 'Sửa collection' : 'Tạo collection';
    if (moTa) moTa.textContent = sua
      ? 'Cập nhật thông tin collection. Các thẻ hash bên trong không bị thay đổi.'
      : 'Lớp tổ chức trên giao diện và PostgreSQL, không tạo stack riêng trên chain.';
    if (nut) nut.textContent = sua ? 'Lưu thay đổi' : 'Tạo collection';
    this.hienLoiForm('tao', '');
    modal.classList.add('is-open');
    document.getElementById('tenCollection')?.focus();
  }

  dongFormTao() {
    const modal = document.getElementById('modalTao');
    const form = modal?.querySelector('[data-bieu-mau="tao"]');
    if (!modal) return;
    modal.classList.remove('is-open');
    if (form) {
      form.reset();
      form.dataset.cheDo = 'tao';
      const id = form.querySelector('#idCollectionSua');
      if (id) id.value = '';
    }
    const tieuDe = document.getElementById('tieuDeModalCollection');
    const nut = document.getElementById('nutLuuCollection');
    if (tieuDe) tieuDe.textContent = 'Tạo collection';
    if (nut) nut.textContent = 'Tạo collection';
  }

  moDrawer() {
    const drawer = document.getElementById('drawerChiTiet');
    if (!drawer) return;
    // Ép trình duyệt ghi nhận trạng thái đóng trước, để panel trượt vào thay vì hiện sẵn.
    void drawer.offsetWidth;
    drawer.classList.add('is-open');
  }

  dongDrawer() {
    const drawer = document.getElementById('drawerChiTiet');
    if (!drawer) return;
    drawer.classList.remove('is-open');
    // Chờ hiệu ứng trượt ra xong rồi mới xóa nội dung.
    setTimeout(() => {
      if (!drawer.classList.contains('is-open')) drawer.innerHTML = '';
    }, 320);
  }

  renderChiTiet({ collection, mucLuc, loi, dangTai }) {
    const drawer = document.getElementById('drawerChiTiet');
    if (!drawer) return;

    if (loi) {
      drawer.innerHTML = `
        <div class="drawer-backdrop" data-hanh-dong="dong-chi-tiet"></div>
        <div class="drawer-panel">
          <div class="drawer-head">
            <h2 class="card-title">${thoat(collection?.name || 'Collection')}</h2>
            <button class="icon-btn" data-hanh-dong="dong-chi-tiet" title="Đóng">${bieuTuong('dong', 16)}</button>
          </div>
          <div class="drawer-body">
            <div class="state state-error state-inline">
              <span class="state-icon">${bieuTuong('canh_bao', 16)}</span>
              <p class="state-text">${thoat(loi)}</p>
              <button class="btn btn-sm" data-hanh-dong="tai-chi-tiet" data-id="${thoat(collection?.id)}">Thử lại</button>
            </div>
          </div>
        </div>`;
      this.moDrawer();
      return;
    }

    const danhSach = Array.isArray(mucLuc) ? mucLuc : [];

    drawer.innerHTML = `
      <div class="drawer-backdrop" data-hanh-dong="dong-chi-tiet"></div>
      <div class="drawer-panel">
        <div class="drawer-head">
          <div>
            <p class="addr-label">Hash collection</p>
            <h2 class="collection-name">${thoat(collection?.name || '')}</h2>
            <p class="card-sub">${collection?.description ? thoat(collection.description) : 'Không có mô tả.'}</p>
          </div>
          <button class="icon-btn" data-hanh-dong="dong-chi-tiet" title="Đóng">${bieuTuong('dong', 16)}</button>
        </div>

        <div class="drawer-body">
          <dl class="kv-3">
            <div class="kv-cell">
              <dt>Mục đích</dt>
              <dd>${collection?.purpose ? thoat(collection.purpose) : 'Chưa phân loại'}</dd>
            </div>
            <div class="kv-cell">
              <dt>Thẻ hash</dt>
              <dd class="num">${so(danhSach.length)}</dd>
            </div>
            <div class="kv-cell">
              <dt>Tạo lúc</dt>
              <dd>${ngay(collection?.created_at)}</dd>
            </div>
          </dl>

          <section>
            <div class="section-label"><span>Thẻ hash</span><span class="num">${so(danhSach.length)}</span></div>
            ${dangTai
              ? `<div class="skeleton" style="height:64px"></div>`
              : danhSach.length === 0
                ? `<div class="state state-inline">
                     <span class="state-icon">${bieuTuong('trong', 15)}</span>
                     <p class="state-text">Collection chưa có thẻ hash nào.</p>
                   </div>`
                : `<div class="entry-list">${danhSach.map((muc) => this.theMucLuc(muc)).join('')}</div>`}
          </section>

          <div class="divider"></div>

          <section>
            <div class="section-label"><span id="tieuDeFormMucLuc">Thêm thẻ hash</span></div>
            <form data-bieu-mau="muc-luc" data-che-do="tao" novalidate>
              <input type="hidden" id="idMucLucSua" name="id" value="" />
              <div class="field-grid">
                <div class="field">
                  <label class="label" for="loaiMucLuc">Loại</label>
                  <select class="select" id="loaiMucLuc" name="kind">
                    ${LOAI_MUC_LUC.map((loai) => `<option value="${loai}">${loai}</option>`).join('')}
                  </select>
                </div>
                <div class="field">
                  <label class="label" for="maThamChieu">Mã tham chiếu</label>
                  <input class="input" id="maThamChieu" name="ref_id" placeholder="batch-demo-001" required />
                </div>
                <div class="field field-span-2">
                  <label class="label" for="tieuDeMucLuc">Tiêu đề</label>
                  <input class="input" id="tieuDeMucLuc" name="title" placeholder="Tên ngắn để nhận diện" />
                </div>
                <div class="field field-span-2">
                  <label class="label" for="hashMucLuc">Hash value <span style="font-weight:400;color:var(--muted,#6b7280)">(tự tạo nếu để trống)</span></label>
                  <input class="input input-mono" id="hashMucLuc" name="hash_value" placeholder="Để trống để hệ thống tự tạo mã SHA-256" />
                </div>
                <div class="field field-span-2">
                  <label class="label" for="ghiChuMucLuc">Ghi chú</label>
                  <input class="input" id="ghiChuMucLuc" name="note" placeholder="Không bắt buộc" />
                </div>
              </div>
              <p class="form-error" data-loi="muc-luc" hidden></p>
              <div class="form-actions">
                <button type="button" class="btn" id="nutHuySuaMucLuc" data-hanh-dong="huy-sua-muc-luc" hidden>Hủy sửa</button>
                <button type="submit" class="btn btn-primary" id="nutLuuMucLuc">${bieuTuong('them', 14)} Thêm vào collection</button>
              </div>
            </form>
          </section>
        </div>
      </div>`;

    this.moDrawer();
  }

  theMucLuc(muc) {
    const duLieu = encodeURIComponent(JSON.stringify({
      id: muc.id,
      kind: muc.kind || 'other',
      ref_id: muc.ref_id || '',
      title: muc.title || '',
      hash_value: muc.hash_value || '',
      note: muc.note || '',
    }));
    return `
      <article class="entry">
        <div class="entry-top">
          <span class="chip chip-sm">${thoat(muc.kind || 'khác')}</span>
          <span class="entry-title">${thoat(muc.title || muc.ref_id)}</span>
          <div style="display:flex;gap:4px;align-items:center">
            <button class="icon-btn" data-hanh-dong="sua-muc-luc"
                    data-muc="${duLieu}" title="Sửa thẻ hash">
              ${bieuTuong('sua', 14)}
            </button>
            <button class="icon-btn is-danger" data-hanh-dong="xoa-muc-luc"
                    data-id="${thoat(muc.id)}" title="Xóa thẻ hash">
              ${bieuTuong('xoa', 14)}
            </button>
          </div>
        </div>
        <p class="entry-ref">${thoat(muc.ref_id)}${muc.note ? ` · ${thoat(muc.note)}` : ''}</p>
        ${muc.hash_value
          ? `<div class="entry-hash">
               <code class="hash">${thoat(muc.hash_value)}</code>
               <button class="icon-btn" data-hanh-dong="sao-chep" data-gia-tri="${thoat(muc.hash_value)}" title="Sao chép hash">
                 ${bieuTuong('sao_chep', 13)}
               </button>
             </div>`
          : ''}
      </article>`;
  }

  hienLoiForm(tenBieuMau, thongDiep) {
    const truongIds = [];
    if (tenBieuMau === 'tao') truongIds.push('tenCollection');
    if (tenBieuMau === 'muc-luc') truongIds.push('maThamChieu');
    hienLoiBieuMau(tenBieuMau, thongDiep, truongIds);
  }

  batSuaMucLuc(muc) {
    const form = document.querySelector('[data-bieu-mau="muc-luc"]');
    if (!form) return;
    form.dataset.cheDo = 'sua';
    form.querySelector('#idMucLucSua').value = String(muc.id || '');
    form.querySelector('#loaiMucLuc').value = muc.kind || 'other';
    form.querySelector('#maThamChieu').value = muc.ref_id || '';
    form.querySelector('#tieuDeMucLuc').value = muc.title || '';
    form.querySelector('#hashMucLuc').value = muc.hash_value || '';
    form.querySelector('#ghiChuMucLuc').value = muc.note || '';
    const tieuDe = document.getElementById('tieuDeFormMucLuc');
    const nutLuu = document.getElementById('nutLuuMucLuc');
    const nutHuy = document.getElementById('nutHuySuaMucLuc');
    if (tieuDe) tieuDe.textContent = 'Sửa thẻ hash';
    if (nutLuu) nutLuu.innerHTML = `${bieuTuong('sua', 14)} Lưu thay đổi`;
    if (nutHuy) nutHuy.hidden = false;
    this.hienLoiForm('muc-luc', '');
    form.querySelector('#maThamChieu')?.focus();
    form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  huySuaMucLuc() {
    const form = document.querySelector('[data-bieu-mau="muc-luc"]');
    if (!form) return;
    form.reset();
    form.dataset.cheDo = 'tao';
    const id = form.querySelector('#idMucLucSua');
    if (id) id.value = '';
    const tieuDe = document.getElementById('tieuDeFormMucLuc');
    const nutLuu = document.getElementById('nutLuuMucLuc');
    const nutHuy = document.getElementById('nutHuySuaMucLuc');
    if (tieuDe) tieuDe.textContent = 'Thêm thẻ hash';
    if (nutLuu) nutLuu.innerHTML = `${bieuTuong('them', 14)} Thêm vào collection`;
    if (nutHuy) nutHuy.hidden = true;
    this.hienLoiForm('muc-luc', '');
  }

  datTrangThaiNut(nut, dangChay) {
    if (!nut) return;
    nut.disabled = dangChay;
  }
}
