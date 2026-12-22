// View Hash Collections: render lưới collection, drawer chi tiết với mục lục hash và form thêm thẻ hash.
// Chỉ nhận dữ liệu từ Controller, không gọi API.

import { bieuTuong } from '../common/Bieu_Tuong.js';
import { thoat, so, ngay } from '../common/Dinh_Dang.js';
import { hienLoiBieuMau } from '../common/Bieu_Mau.js';
import { taoThanhPhanTrang, ganVienThuoc, kichHoatChuyenTrang } from '../common/Phan_Trang.js';
import { moDialog, dongDialog, moLop, dongLop } from '../common/Hop_Thoai.js';

const LOAI_MUC_LUC = ['batch', 'dataset', 'review', 'proof', 'other'];

export class BoSuuTapHashView {
  render({ duLieu, loi, trang = 1, kichThuoc = 6, huong = 'next', animatePage = false, daChon = new Set() }) {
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
    app.innerHTML = this.khungDanhSach(duLieu, trang, kichThuoc);
    ganVienThuoc(app);
    this.dongBoChonCollection(daChon);
    if (animatePage) {
      kichHoatChuyenTrang(app.querySelector('[data-collection-grid]'), huong, true);
    }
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

  khungDanhSach(danhSach, trang = 1, kichThuoc = 6) {
    const tongThe = danhSach.reduce((tong, muc) => tong + (Number(muc.entry_count) || 0), 0);
    const tomTat = `${so(danhSach.length)} collection · ${so(tongThe)} thẻ hash`;
    const size = Math.max(1, Number(kichThuoc) || 6);
    const tongTrang = Math.max(1, Math.ceil(danhSach.length / size));
    const trangHienTai = Math.min(tongTrang, Math.max(1, Number(trang) || 1));
    const batDau = (trangHienTai - 1) * size;
    const danhSachTrang = danhSach.slice(batDau, batDau + size);

    const noiDung = danhSach.length === 0
      ? `<div class="card">
           <div class="state">
             <span class="state-icon">${bieuTuong('trong', 17)}</span>
             <p class="state-title">Chưa có collection</p>
             <p class="state-text">Collection gom các hash theo mục đích: dataset gốc, batch kết quả hoặc proof cần đối chiếu.</p>
             <button class="btn btn-primary btn-sm" data-hanh-dong="mo-tao">${bieuTuong('them', 14)} Tạo collection</button>
           </div>
         </div>`
      : `<div class="collection-grid" data-collection-grid>${danhSachTrang.map((muc, chiSo) => this.theCollection(muc, chiSo)).join('')}</div>
         <div class="card" style="margin-top:16px">
           ${taoThanhPhanTrang({
             trang: trangHienTai,
             tongTrang,
             batDau,
             tongKetQua: danhSach.length,
             kichThuoc: size,
             nhan: 'collection',
             khoa: 'hash-collections',
             cacKichThuoc: [6, 12, 24],
           })}
         </div>`;

    return `
      <div class="toolbar hien-dan">
        <p class="toolbar-meta">${tomTat}</p>
        <div class="bulk-bar">
          ${danhSach.length > 0 ? `
            <button type="button" class="btn btn-sm" data-hanh-dong="chon-tat-ca-collection">Chọn tất cả</button>
            <button type="button" class="btn btn-sm" data-hanh-dong="bo-chon-collection">Bỏ chọn</button>
            <button type="button" class="btn btn-sm btn-danger-outline" data-hanh-dong="xoa-nhieu-collection" data-nut-xoa-nhieu-collection disabled>
              ${bieuTuong('xoa', 14)} Xóa đã chọn (0)
            </button>` : ''}
          <button class="btn btn-primary" data-hanh-dong="mo-tao">${bieuTuong('them', 15)} Tạo collection</button>
        </div>
      </div>

      ${noiDung}

      <dialog class="ui-modal ui-modal--md" id="modalTao" aria-labelledby="tieuDeModalCollection">
        <header class="ui-modal__head">
          <span class="ui-modal__icon" aria-hidden="true">#</span>
          <div class="ui-modal__titles">
            <p class="ui-modal__eyebrow">Hash Collections</p>
            <h2 class="ui-modal__title" id="tieuDeModalCollection">Tạo collection</h2>
            <p class="ui-modal__sub" id="moTaModalCollection">Lớp tổ chức trên giao diện và PostgreSQL, không tạo stack riêng trên chain.</p>
          </div>
          <button type="button" class="ui-modal__close" data-hanh-dong="dong-tao" aria-label="Đóng">&times;</button>
        </header>
        <form data-bieu-mau="tao" data-che-do="tao" novalidate>
          <div class="ui-modal__body ui-modal__body--flush" style="display:grid;gap:14px">
            <input type="hidden" id="idCollectionSua" name="id" value="" />
            <div class="field">
              <label class="label" for="tenCollection">Tên collection</label>
              <input class="input" id="tenCollection" name="name" placeholder="Batch đối chiếu tháng 11" required />
            </div>
            <div class="field">
              <label class="label" for="mucDichCollection">Loại bộ sưu tập (kind)</label>
              <select class="select" id="mucDichCollection" name="purpose">
                <option value="">Chưa phân loại</option>
                ${LOAI_MUC_LUC.map((loai) => `<option value="${loai}">${loai}</option>`).join('')}
              </select>
            </div>
            <div class="field">
              <label class="label" for="moTaCollection">Mô tả</label>
              <textarea class="textarea" id="moTaCollection" name="description" rows="3" placeholder="Ghi chú ngắn về nội dung collection"></textarea>
            </div>
            <p class="form-error" data-loi="tao" hidden></p>
          </div>
          <footer class="ui-modal__foot">
            <button type="button" class="ui-btn ui-btn--ghost" data-hanh-dong="dong-tao">Hủy</button>
            <button type="submit" class="ui-btn ui-btn--primary" id="nutLuuCollection">Tạo collection</button>
          </footer>
        </form>
      </dialog>

      <div class="drawer" id="drawerChiTiet"></div>`;
  }

  theCollection(muc, chiSo = 0) {
    return `
      <article class="collection-card hien-dan" role="button" tabindex="0" style="--tre:${60 + chiSo * 60}ms"
               data-hanh-dong="mo-chi-tiet" data-id="${thoat(muc.id)}" data-ten="${thoat(muc.name)}">
        <div class="collection-head">
          <div class="collection-title-wrap">
            <label class="bulk-check" title="Chọn collection để xóa hàng loạt">
              <input type="checkbox" data-chon-collection value="${thoat(muc.id)}" aria-label="Chọn ${thoat(muc.name)}" />
            </label>
            <h3 class="collection-name">${thoat(muc.name)}</h3>
          </div>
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
    moDialog(modal);
    window.requestAnimationFrame(() => document.getElementById('tenCollection')?.focus());
  }

  dongFormTao() {
    const modal = document.getElementById('modalTao');
    const form = modal?.querySelector('[data-bieu-mau="tao"]');
    if (!modal) return;
    dongDialog(modal);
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
    void drawer.offsetWidth;
    drawer.classList.add('is-open');
    moLop(drawer, {
      key: 'drawer-hash',
      dismiss: () => drawer.querySelector('[data-hanh-dong="dong-chi-tiet"]')?.click(),
    });
  }

  dongDrawer() {
    const drawer = document.getElementById('drawerChiTiet');
    if (!drawer) return;
    drawer.classList.remove('is-open');
    dongLop(drawer, { key: 'drawer-hash' });
    setTimeout(() => {
      if (!drawer.classList.contains('is-open')) drawer.innerHTML = '';
    }, 320);
  }

  veMucLucTrongDrawer(danhSach, trang = 1, kichThuoc = 8, huong = 'next', animate = false, daChon = new Set()) {
    const slot = document.querySelector('[data-collection-entries-slot]');
    if (!slot) return;
    if (danhSach.length === 0) {
      slot.innerHTML = `<div class="state state-inline">
        <span class="state-icon">${bieuTuong('trong', 15)}</span>
        <p class="state-text">Collection chưa có thẻ hash nào.</p>
      </div>`;
      return;
    }
    const size = Math.max(1, Number(kichThuoc) || 8);
    const tongTrang = Math.max(1, Math.ceil(danhSach.length / size));
    const safePage = Math.min(tongTrang, Math.max(1, Number(trang) || 1));
    const batDau = (safePage - 1) * size;
    const slice = danhSach.slice(batDau, batDau + size);
    slot.innerHTML = `
      <div class="bulk-bar bulk-bar--drawer">
        <button type="button" class="btn btn-sm" data-hanh-dong="chon-tat-ca-muc-luc">Chọn tất cả</button>
        <button type="button" class="btn btn-sm" data-hanh-dong="bo-chon-muc-luc">Bỏ chọn</button>
        <button type="button" class="btn btn-sm btn-danger-outline" data-hanh-dong="xoa-nhieu-muc-luc" data-nut-xoa-nhieu-muc-luc disabled>
          ${bieuTuong('xoa', 13)} Xóa đã chọn (0)
        </button>
      </div>
      <div class="entry-list" data-collection-entry-list>${slice.map((muc) => this.theMucLuc(muc)).join('')}</div>
      <div style="margin-top:10px">
        ${taoThanhPhanTrang({
          trang: safePage,
          tongTrang,
          batDau,
          tongKetQua: danhSach.length,
          kichThuoc: size,
          nhan: 'thẻ hash',
          khoa: 'hash-drawer-entries',
          cacKichThuoc: [8, 16, 32],
        })}
      </div>`;
    ganVienThuoc(slot);
    this.dongBoChonMucLuc(daChon);
    if (animate) {
      kichHoatChuyenTrang(slot.querySelector('[data-collection-entry-list]'), huong, false);
    }
  }

  renderChiTiet({ collection, mucLuc, loi, dangTai, trangDrawer = 1, kichThuocDrawer = 8, daChon = new Set() }) {
    const drawer = document.getElementById('drawerChiTiet');
    if (!drawer) return;
    const alreadyOpen = drawer.classList.contains('is-open');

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
            <div data-collection-entries-slot>
              ${dangTai ? `<div class="skeleton" style="height:64px"></div>` : ''}
            </div>
          </section>

          <div class="divider"></div>

          <section>
            <div class="section-label"><span id="tieuDeFormMucLuc">Thêm thẻ hash</span></div>
            <form data-bieu-mau="muc-luc" data-che-do="tao" novalidate>
              <input type="hidden" id="idMucLucSua" name="id" value="" />
              <input type="hidden" id="loaiMucLuc" name="kind" value="batch" />
              <input type="hidden" id="maThamChieu" name="ref_id" value="" />
              <input type="hidden" id="hashMucLuc" name="hash_value" value="" />
              <div class="field-grid">
                <div class="field field-span-2">
                  <label class="label">Dữ liệu có sẵn</label>
                  <div class="nguon-box">
                    <div class="nguon-toolbar">
                      <select class="select" id="locKindNguon" data-chon-loai style="max-width:220px">
                        ${LOAI_MUC_LUC.map((loai) => `<option value="${loai}">${loai}</option>`).join('')}
                      </select>
                      <button class="btn btn-sm" type="button" data-hanh-dong="chon-tat-ca-nguon">Chọn tất cả</button>
                      <button class="btn btn-sm" type="button" data-hanh-dong="bo-chon-nguon">Bỏ chọn</button>
                      <button class="btn btn-sm btn-primary" type="button" data-hanh-dong="them-nguon-da-chon">Thêm đã chọn</button>
                      <button class="btn btn-sm" type="button" data-hanh-dong="them-tat-ca-nguon">Thêm tất cả</button>
                    </div>
                    <div id="nguonMucLucList" data-nguon-muc-luc-list class="nguon-list">
                      <div class="field-hint nguon-hint">Chọn loại để tải dữ liệu.</div>
                    </div>
                    <p id="nguonMucLucMeta" class="field-hint nguon-meta">Hash được tạo tự động. Batch sẽ gồm thẻ batch + review của lô.</p>
                  </div>
                </div>
                <div class="field field-span-2" data-khi-sua hidden>
                  <label class="label" for="tieuDeMucLuc">Tiêu đề</label>
                  <input class="input" id="tieuDeMucLuc" name="title" placeholder="Tên ngắn để nhận diện" />
                </div>
                <div class="field field-span-2" data-khi-sua hidden>
                  <label class="label" for="ghiChuMucLuc">Ghi chú</label>
                  <input class="input" id="ghiChuMucLuc" name="note" placeholder="Không bắt buộc" />
                </div>
              </div>
              <p class="form-error" data-loi="muc-luc" hidden></p>
              <div class="form-actions" data-khi-sua hidden>
                <button type="button" class="btn" id="nutHuySuaMucLuc" data-hanh-dong="huy-sua-muc-luc">Hủy sửa</button>
                <button type="submit" class="btn btn-primary" id="nutLuuMucLuc">${bieuTuong('luu', 14)} Lưu thay đổi</button>
              </div>
            </form>
          </section>
        </div>
      </div>`;

    if (!dangTai) {
      this.veMucLucTrongDrawer(danhSach, trangDrawer, kichThuocDrawer, 'next', false, daChon);
    }
    if (!alreadyOpen) this.moDrawer();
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
      <article class="entry" data-hanh-dong="xem-muc-luc" data-muc="${duLieu}" style="cursor:pointer">
        <div class="entry-top">
          <label class="bulk-check" title="Chọn thẻ hash để xóa hàng loạt">
            <input type="checkbox" data-chon-muc-luc value="${thoat(muc.id)}" aria-label="Chọn thẻ ${thoat(muc.ref_id)}" />
          </label>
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
               <a class="icon-btn" href="Xac_Minh.html?hash=${encodeURIComponent(muc.hash_value)}" data-hanh-dong="mo-xac-minh-hash" data-hash="${thoat(muc.hash_value)}" title="Xác minh hash này" style="text-decoration:none">
                 ${bieuTuong('xac_minh', 13)}
               </a>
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
    form.querySelectorAll('[data-khi-sua]').forEach((el) => { el.hidden = false; });
    const box = form.querySelector('.nguon-box')?.closest('.field');
    if (box) box.hidden = true;
    const tieuDe = document.getElementById('tieuDeFormMucLuc');
    if (tieuDe) tieuDe.textContent = 'Sửa thẻ hash';
    this.hienLoiForm('muc-luc', '');
    form.querySelector('#tieuDeMucLuc')?.focus();
    form.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  huySuaMucLuc() {
    const form = document.querySelector('[data-bieu-mau="muc-luc"]');
    if (!form) return;
    form.reset();
    form.dataset.cheDo = 'tao';
    form.querySelectorAll('[data-khi-sua]').forEach((el) => { el.hidden = true; });
    const box = form.querySelector('.nguon-box')?.closest('.field');
    if (box) box.hidden = false;
    const id = form.querySelector('#idMucLucSua');
    if (id) id.value = '';
    const loai = form.querySelector('#loaiMucLuc');
    if (loai) loai.value = document.getElementById('locKindNguon')?.value || 'batch';
    const tieuDe = document.getElementById('tieuDeFormMucLuc');
    if (tieuDe) tieuDe.textContent = 'Thêm thẻ hash';
    this.datNguonMucLuc([], {});
    this.anNutBulk();
    this.hienLoiForm('muc-luc', '');
  }

  datTrangThaiNut(nut, dangChay) {
    if (!nut) return;
    nut.disabled = dangChay;
  }

  datNguonMucLuc(items, { dangTai = false, loi = '' } = {}) {
    this._nguonMucLuc = Array.isArray(items) ? items : [];
    const list = document.getElementById('nguonMucLucList');
    const meta = document.getElementById('nguonMucLucMeta');
    if (!list) return;
    if (dangTai) {
      list.innerHTML = '<div class="field-hint nguon-hint">Đang tải dữ liệu...</div>';
      if (meta) meta.textContent = 'Đang tải dữ liệu có sẵn...';
      return;
    }
    if (loi) {
      list.innerHTML = `<div class="field-hint nguon-hint is-error">${thoat(loi)}</div>`;
      if (meta) meta.textContent = 'Không tải được dữ liệu.';
      return;
    }
    if (!this._nguonMucLuc.length) {
      list.innerHTML = '<div class="field-hint nguon-hint">Không còn mục mới (đã thêm hết hoặc không có dữ liệu).</div>';
      if (meta) meta.textContent = 'Không có mục mới để thêm.';
      return;
    }
    list.innerHTML = this._nguonMucLuc.map((item, idx) => {
      const label = thoat(item.label || item.ref_id || `Mục ${idx + 1}`);
      const sub = thoat(item.ref_id || '');
      const kind = thoat(item.kind || '');
      const extra = item.kind === 'batch' && Array.isArray(item.reviews) ? ` • ${item.reviews.length} review` : '';
      return `
        <label class="nguon-item">
          <input type="checkbox" data-nguon-check value="${idx}" class="nguon-item__check">
          <span class="nguon-item__body">
            <span class="nguon-item__label">${label}</span>
            <span class="nguon-item__sub">${kind} • ${sub}${extra}</span>
          </span>
        </label>`;
    }).join('');
    if (meta) meta.textContent = `${this._nguonMucLuc.length} mục có sẵn. Chọn nhiều mục rồi bấm "Thêm đã chọn", hoặc bấm "Thêm tất cả".`;
  }

  layNguonMucLuc(idx) {
    const i = Number(idx);
    if (!Number.isInteger(i) || i < 0) return null;
    return (this._nguonMucLuc || [])[i] || null;
  }

  layNguonDaChon() {
    return Array.from(document.querySelectorAll('[data-nguon-check]:checked'))
      .map((el) => this.layNguonMucLuc(el.value))
      .filter(Boolean);
  }

  chonTatCaNguon(chon = true) {
    document.querySelectorAll('[data-nguon-check]').forEach((el) => { el.checked = Boolean(chon); });
  }

  dongBoChonCollection(daChon = new Set()) {
    document.querySelectorAll('[data-chon-collection]').forEach((el) => {
      const checked = daChon.has(Number(el.value));
      el.checked = checked;
      el.closest('.collection-card')?.classList.toggle('is-selected', checked);
    });
    const count = daChon.size;
    const nut = document.querySelector('[data-nut-xoa-nhieu-collection]');
    if (nut) {
      nut.disabled = count === 0;
      nut.innerHTML = `${bieuTuong('xoa', 14)} Xóa đã chọn (${count})`;
    }
  }

  dongBoChonMucLuc(daChon = new Set()) {
    document.querySelectorAll('[data-chon-muc-luc]').forEach((el) => {
      const checked = daChon.has(Number(el.value));
      el.checked = checked;
      el.closest('.entry')?.classList.toggle('is-selected', checked);
    });
    const count = daChon.size;
    const nut = document.querySelector('[data-nut-xoa-nhieu-muc-luc]');
    if (nut) {
      nut.disabled = count === 0;
      nut.innerHTML = `${bieuTuong('xoa', 13)} Xóa đã chọn (${count})`;
    }
  }

  datTrangThaiNutNguon(dang, nhanThemDaChon, nhanThemTatCa) {
    const nutChon = document.querySelector('[data-hanh-dong="them-nguon-da-chon"]');
    const nutTatCa = document.querySelector('[data-hanh-dong="them-tat-ca-nguon"]');
    if (nutChon) { nutChon.disabled = Boolean(dang); if (nhanThemDaChon) nutChon.textContent = nhanThemDaChon; }
    if (nutTatCa) { nutTatCa.disabled = Boolean(dang); if (nhanThemTatCa) nutTatCa.textContent = nhanThemTatCa; }
  }

  hienNutBulk() {}
  anNutBulk() {}
  datTrangThaiNutBulk() {}

  hienChiTietMucLuc(muc) {
    if (!muc) return;
    const cu = document.getElementById('modal-chi-tiet-hash');
    if (cu) cu.remove();
    const hash = String(muc.hash_value || '').trim();
    const hopLe = /^[a-f0-9]{64}$/i.test(hash);
    const modal = document.createElement('div');
    modal.id = 'modal-chi-tiet-hash';
    modal.className = 'hash-detail-backdrop';
    modal.innerHTML = `
      <div class="hash-detail-modal">
        <div class="hash-detail-head">
          <div>
            <div class="hash-detail-title">Chi tiết thẻ hash</div>
            <div class="hash-detail-sub">Xác minh nguồn gốc và tính toàn vẹn dữ liệu</div>
          </div>
          <button class="btn btn-sm" data-dong-modal-hash>Đóng</button>
        </div>
        <div class="hash-detail-body">
          <div><b>Loại (kind):</b> ${thoat(muc.kind || '—')}</div>
          <div><b>Mã tham chiếu:</b> ${thoat(muc.ref_id || '—')}</div>
          <div><b>Tiêu đề:</b> ${thoat(muc.title || '—')}</div>
          <div><b>Ghi chú:</b> ${thoat(muc.note || '—')}</div>
          <div><b>Tạo lúc:</b> ${thoat(ngay(muc.created_at))}</div>
          <div><b>Trạng thái toàn vẹn:</b> <span class="hash-detail-status ${hopLe ? 'is-ok' : 'is-err'}">${hopLe ? 'Hash hợp lệ (SHA-256)' : 'Cảnh báo: hash thiếu hoặc không đúng định dạng SHA-256'}</span></div>
          <div>
            <div class="hash-detail-val-head">
              <div class="hash-detail-val-label">Hash value</div>
              <div class="hash-detail-val-actions">
                ${hash ? `<button class="btn btn-sm" data-copy-hash="${thoat(hash)}">Sao chép</button>
                <a class="btn btn-sm" href="Xac_Minh.html?hash=${encodeURIComponent(hash)}" style="text-decoration:none">Xác minh hash</a>` : ''}
              </div>
            </div>
            <code class="hash hash-detail-code">${thoat(hash || '-')}</code>
          </div>
        </div>
      </div>`;
    modal.addEventListener('click', async (e) => {
      if (e.target === modal || e.target.closest('[data-dong-modal-hash]')) { modal.remove(); return; }
      const copyBtn = e.target.closest('[data-copy-hash]');
      if (copyBtn) {
        try { await navigator.clipboard.writeText(copyBtn.dataset.copyHash || ''); copyBtn.textContent = 'Đã chép'; setTimeout(() => { copyBtn.textContent = 'Sao chép'; }, 1200); } catch (_e) {}
      }
    });
    document.body.appendChild(modal);
  }
}
