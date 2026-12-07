// Controller Hash Collections: nối Model và View, giữ danh sách collection, xử lý tạo/xóa collection và thẻ hash.

import { BoSuuTapHashModel } from '../model/Bo_Suu_Tap_Hash_Model.js';
import { BoSuuTapHashView } from '../view/Bo_Suu_Tap_Hash_View.js';
import { xacNhanNguyHiem, baoLoi, toast } from '../common/Hop_Thoai.js';
import { docCacheNhanh } from '../common/Goi_API.js';

export class BoSuuTapHashController {
  constructor() {
    this.model = new BoSuuTapHashModel();
    this.view = new BoSuuTapHashView();
    this.danhSach = [];
    this.trang = 1;
    this.kichThuoc = 6;
    this.huong = 'next';
    this.dangChon = null;
    this.mucLucCache = [];
    this.trangDrawer = 1;
    this.kichThuocDrawer = 8;
    this.daGanSuKien = false;
    this.canTaiLaiDanhSach = false;
  }

  async init() {
    this.ganSuKien();
    const cached = docCacheNhanh('/collections');
    if (Array.isArray(cached)) {
      this.danhSach = cached;
      this.veDanhSach(false);
    }
    await this.taiDanhSach();
  }

  async taiDanhSach() {
    try {
      const duLieu = await this.model.taiDanhSach();
      this.danhSach = Array.isArray(duLieu) ? duLieu : [];
      this.veDanhSach(false);
    } catch (loi) {
      if (!this.danhSach.length) this.view.render({ loi: loi.message });
    }
  }

  veDanhSach(animatePage = false) {
    this.view.render({
      duLieu: this.danhSach,
      trang: this.trang,
      kichThuoc: this.kichThuoc,
      huong: this.huong,
      animatePage,
    });
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('submit', (suKien) => this.xuLySubmit(suKien));
    app.addEventListener('change', (suKien) => this.xuLyChange(suKien));
    app.addEventListener('keydown', (suKien) => {
      if (suKien.key !== 'Enter' && suKien.key !== ' ') return;
      const the = suKien.target.closest('[data-hanh-dong="mo-chi-tiet"]');
      if (!the) return;
      suKien.preventDefault();
      this.moChiTiet(the.dataset.id);
    });
  }

  async xuLyClick(suKien) {
    const pgBtn = suKien.target.closest('[data-trang]');
    if (pgBtn && !pgBtn.disabled) {
      if (suKien.detail > 0) pgBtn.blur();
      const owner = pgBtn.dataset.pgOwner || pgBtn.closest('.pagination-unified')?.dataset.pgKey || '';
      const next = Math.max(1, Number(pgBtn.dataset.trang) || 1);
      if (owner === 'hash-drawer-entries') {
        const dir = next >= this.trangDrawer ? 'next' : 'prev';
        this.trangDrawer = next;
        this.view.veMucLucTrongDrawer(this.mucLucCache, this.trangDrawer, this.kichThuocDrawer, dir, true);
      } else {
        this.huong = next >= this.trang ? 'next' : 'prev';
        this.trang = next;
        this.veDanhSach(true);
      }
      return;
    }

    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'mo-tao':
        this.view.moFormTao(null);
        break;
      case 'mo-sua-bo-suu-tap':
        this.moSuaCollection(phanTu.dataset.id);
        break;
      case 'dong-tao':
        this.view.dongFormTao();
        this.view.hienLoiForm('tao', '');
        break;
      case 'mo-chi-tiet':
      case 'tai-chi-tiet':
        await this.moChiTiet(phanTu.dataset.id);
        break;
      case 'dong-chi-tiet':
        this.dongChiTiet();
        break;
      case 'xoa-bo-suu-tap':
        await this.xoaCollection(phanTu.dataset.id, phanTu.dataset.ten);
        break;
      case 'sua-muc-luc':
        this.moSuaMucLuc(phanTu.dataset.muc);
        break;
      case 'xem-muc-luc':
        this.xemMucLuc(phanTu.dataset.muc);
        break;
      case 'huy-sua-muc-luc':
        this.view.huySuaMucLuc();
        this.taiNguonMucLuc(document.getElementById('loaiMucLuc')?.value || 'batch');
        break;
      case 'xoa-muc-luc':
        await this.xoaMucLuc(phanTu.dataset.id);
        break;
      case 'sao-chep':
        await this.saoChep(phanTu);
        break;
      case 'mo-xac-minh-hash':
        // anchor href handles navigation
        break;
      case 'them-bulk-lo':
        await this.themBulkTuLo();
        break;
      case 'chon-tat-ca-nguon':
        this.view.chonTatCaNguon(true);
        break;
      case 'bo-chon-nguon':
        this.view.chonTatCaNguon(false);
        break;
      case 'them-nguon-da-chon':
        await this.themNguonDaChon();
        break;
      case 'them-tat-ca-nguon':
        await this.themTatCaNguon();
        break;
      case 'thu-lai':
        await this.taiDanhSach();
        break;
      default:
        break;
    }
  }

  async xuLySubmit(suKien) {
    const jumpForm = suKien.target.closest('[data-page-jump-form]');
    if (jumpForm) {
      suKien.preventDefault();
      const owner = jumpForm.dataset.pgOwner || '';
      const input = jumpForm.querySelector('[data-page-jump]');
      const max = Math.max(1, Number(input?.dataset.max) || 1);
      const next = Math.min(max, Math.max(1, Number(input?.value) || 1));
      if (owner === 'hash-drawer-entries') {
        const dir = next >= this.trangDrawer ? 'next' : 'prev';
        this.trangDrawer = next;
        this.view.veMucLucTrongDrawer(this.mucLucCache, this.trangDrawer, this.kichThuocDrawer, dir, true);
      } else {
        this.huong = next >= this.trang ? 'next' : 'prev';
        this.trang = next;
        this.veDanhSach(true);
      }
      return;
    }

    const bieuMau = suKien.target.closest('[data-bieu-mau]');
    if (!bieuMau) return;
    suKien.preventDefault();

    if (bieuMau.dataset.bieuMau === 'tao') {
      await this.luuCollection(bieuMau);
    } else if (bieuMau.dataset.bieuMau === 'muc-luc') {
      await this.luuMucLuc(bieuMau);
    }
  }

  moSuaCollection(id) {
    if (!id) return;
    const collection = this.danhSach.find((muc) => String(muc.id) === String(id));
    if (!collection) return;
    this.view.moFormTao(collection);
  }

  async luuCollection(bieuMau) {
    const duLieu = new FormData(bieuMau);
    const id = String(duLieu.get('id') || '').trim();
    const cheDoSua = bieuMau.dataset.cheDo === 'sua' && id;
    const body = {
      name: String(duLieu.get('name') || '').trim(),
      purpose: String(duLieu.get('purpose') || '').trim() || null,
      description: String(duLieu.get('description') || '').trim() || null,
    };

    if (!body.name) {
      this.view.hienLoiForm('tao', 'Nhập tên collection.');
      return;
    }

    const nut = bieuMau.querySelector('button[type="submit"]');
    this.view.datTrangThaiNut(nut, true);
    try {
      if (cheDoSua) {
        await this.model.suaCollection(id, body);
      } else {
        await this.model.taoCollection(body);
      }
      bieuMau.reset();
      this.view.dongFormTao();
      await this.taiDanhSach();
      if (this.dangChon && String(this.dangChon.id) === String(id)) {
        this.dangChon = this.danhSach.find((muc) => String(muc.id) === String(id)) || this.dangChon;
        await this.taiChiTiet();
      }
    } catch (loi) {
      this.view.hienLoiForm('tao', loi.message);
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async moChiTiet(id) {
    if (!id) return;
    const collection = this.danhSach.find((muc) => String(muc.id) === String(id)) || { id };
    this.dangChon = collection;
    this.view.renderChiTiet({ collection, mucLuc: [], dangTai: true });

    try {
      const mucLuc = await this.model.taiMucLuc(id);
      this.mucLucCache = Array.isArray(mucLuc) ? mucLuc : [];
      this.trangDrawer = 1;
      this.view.renderChiTiet({ collection, mucLuc: this.mucLucCache, trangDrawer: this.trangDrawer, kichThuocDrawer: this.kichThuocDrawer });
      this.taiNguonMucLuc(document.getElementById('loaiMucLuc')?.value || 'batch');
    } catch (loi) {
      this.view.renderChiTiet({ collection, loi: loi.message });
    }
  }

  async taiChiTiet() {
    if (!this.dangChon) return;
    try {
      const mucLuc = await this.model.taiMucLuc(this.dangChon.id);
      this.mucLucCache = Array.isArray(mucLuc) ? mucLuc : [];
      this.view.renderChiTiet({
        collection: this.dangChon,
        mucLuc: this.mucLucCache,
        trangDrawer: this.trangDrawer,
        kichThuocDrawer: this.kichThuocDrawer,
      });
    } catch (loi) {
      this.view.renderChiTiet({ collection: this.dangChon, loi: loi.message });
    }
  }

  dongChiTiet() {
    this.view.dongDrawer();
    this.dangChon = null;
    if (this.canTaiLaiDanhSach) {
      this.canTaiLaiDanhSach = false;
      this.taiDanhSach();
    }
  }

  moSuaMucLuc(chuoiMuc) {
    if (!chuoiMuc) return;
    try {
      const muc = JSON.parse(decodeURIComponent(chuoiMuc));
      this.view.batSuaMucLuc(muc);
      this.taiNguonMucLuc(muc.kind || document.getElementById('loaiMucLuc')?.value || 'batch');
    } catch (_e) {
      console.warn('Không đọc được dữ liệu thẻ hash để sửa.');
    }
  }

  xemMucLuc(chuoiMuc) {
    if (!chuoiMuc) return;
    try {
      const muc = JSON.parse(decodeURIComponent(chuoiMuc));
      this.view.hienChiTietMucLuc(muc);
      const hash = String(muc.hash_value || '').trim();
      if (!/^[a-f0-9]{64}$/i.test(hash)) {
        window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
      }
    } catch (_e) {
      console.warn('Không đọc được dữ liệu thẻ hash.');
    }
  }

  xuLyChange(suKien) {
    if (suKien.target.matches('[data-pg-size]')) {
      const owner = suKien.target.dataset.pgOwner || '';
      const newSize = Math.max(1, Number(suKien.target.value) || 6);
      if (owner === 'hash-drawer-entries') {
        this.kichThuocDrawer = newSize;
        this.trangDrawer = 1;
        this.view.veMucLucTrongDrawer(this.mucLucCache, 1, this.kichThuocDrawer, 'next', true);
      } else {
        this.kichThuoc = newSize;
        this.trang = 1;
        this.huong = 'next';
        this.veDanhSach(true);
      }
      return;
    }
    if (suKien.target.matches('[data-chon-loai]')) {
      this.taiNguonMucLuc(suKien.target.value || 'other');
    }
  }

  async taiRefDaCo() {
    const collections = Array.isArray(this.danhSach) ? this.danhSach : [];
    if (!collections.length) return new Set();
    const entries = await Promise.all(collections.map((c) => this.model.taiMucLuc(c.id).catch(() => [])));
    const set = new Set();
    entries.flat().forEach((e) => {
      const k = String(e?.kind || '').trim();
      const r = String(e?.ref_id || '').trim();
      if (k && r) set.add(`${k}::${r}`);
    });
    return set;
  }

  async taiNguonMucLuc(kind) {
    const token = (this._nguonToken || 0) + 1;
    this._nguonToken = token;
    this.view.anNutBulk();
    this.view.datNguonMucLuc([], { dangTai: true });
    try {
      const [items, daCo] = await Promise.all([
        this.model.taiNguonTheoLoai(kind),
        this.taiRefDaCo().catch(() => new Set()),
      ]);
      if (token !== this._nguonToken) return;
      const loc = (Array.isArray(items) ? items : []).filter((item) => {
        const k = String(item?.kind || kind || '').trim();
        const r = String(item?.ref_id || '').trim();
        if (!(k && r)) return false;
        return !daCo.has(`${k}::${r}`);
      });
      this.view.datNguonMucLuc(loc);
    } catch (_e) {
      if (token !== this._nguonToken) return;
      this.view.datNguonMucLuc([], { loi: 'Không tải được dữ liệu.' });
    }
  }

  taoItemsTuNguon(itemsNguon) {
    const out = [];
    for (const item of (Array.isArray(itemsNguon) ? itemsNguon : [])) {
      if (!item || !item.ref_id) continue;
      out.push({
        kind: item.kind || 'other',
        ref_id: item.ref_id,
        title: item.title || item.label || item.ref_id,
        hash_value: item.hash_value || item.hash || '',
        note: item.note || null,
      });
      if (item.kind === 'batch' && Array.isArray(item.reviews)) {
        item.reviews.forEach((r) => {
          if (!r?.ref_id) return;
          out.push({
            kind: 'review',
            ref_id: r.ref_id,
            title: r.title || null,
            hash_value: r.hash_value || '',
            note: r.note || `Batch: ${item.batch_id || item.ref_id}`,
          });
        });
      }
    }
    return out;
  }

  async themNguonDaChon() {
    const chon = this.view.layNguonDaChon();
    if (!chon.length) {
      this.view.hienLoiForm('muc-luc', 'Chọn ít nhất một mục để thêm.');
      return;
    }
    await this.themNhieuNguon(chon, 'đã chọn');
  }

  async themTatCaNguon() {
    const tatCa = Array.isArray(this.view._nguonMucLuc) ? this.view._nguonMucLuc : [];
    if (!tatCa.length) {
      this.view.hienLoiForm('muc-luc', 'Không có mục nào để thêm.');
      return;
    }
    await this.themNhieuNguon(tatCa, 'tất cả');
  }

  async themNhieuNguon(itemsNguon, nhan) {
    const items = this.taoItemsTuNguon(itemsNguon);
    if (!items.length) {
      this.view.hienLoiForm('muc-luc', 'Không có thẻ hash hợp lệ để thêm.');
      return;
    }
    this.view.datTrangThaiNutNguon(true, 'Đang thêm...', 'Đang thêm...');
    try {
      let created = 0;
      let skipped = 0;
      for (let i = 0; i < items.length; i += 400) {
        const chunk = items.slice(i, i + 400);
        const kq = await this.model.themMucLucBulk({ items: chunk });
        created += Number(kq?.created || 0);
        skipped += Number(kq?.skipped || 0);
      }
      this.view.hienLoiForm('muc-luc', '');
      this.view.datTrangThaiNutNguon(false, 'Thêm đã chọn', 'Thêm tất cả');
      const meta = document.getElementById('nguonMucLucMeta');
      if (meta) meta.textContent = `Đã thêm ${created} thẻ (${nhan}), bỏ qua ${skipped} thẻ trùng/không hợp lệ.`;
      await this.taiDanhSach();
      await this.taiChiTiet();
      this.taiNguonMucLuc(document.getElementById('loaiMucLuc')?.value || 'batch');
    } catch (loi) {
      this.view.hienLoiForm('muc-luc', loi.message);
      this.view.datTrangThaiNutNguon(false, 'Thêm đã chọn', 'Thêm tất cả');
    }
  }

  async themBulkTuLo() {
    await this.themNguonDaChon();
  }

  async luuMucLuc(bieuMau) {
    if (!this.dangChon) return;
    const duLieu = new FormData(bieuMau);
    const id = String(duLieu.get('id') || '').trim();
    const cheDoSua = bieuMau.dataset.cheDo === 'sua' && id;
    const body = {
      kind: String(duLieu.get('kind') || 'other'),
      ref_id: String(duLieu.get('ref_id') || '').trim(),
      title: String(duLieu.get('title') || '').trim() || null,
      hash_value: String(duLieu.get('hash_value') || '').trim(),
      note: String(duLieu.get('note') || '').trim() || null,
    };

    if (!body.ref_id) {
      this.view.hienLoiForm('muc-luc', 'Nhập mã tham chiếu. Hash value có thể để trống để hệ thống tự tạo.');
      return;
    }

    const nut = bieuMau.querySelector('button[type="submit"]');
    this.view.datTrangThaiNut(nut, true);
    try {
      if (cheDoSua) {
        await this.model.suaMucLuc(id, body);
        window.dispatchEvent(new CustomEvent('thong-bao-cap-nhat'));
      } else {
        await this.model.themMucLucAuto(body);
      }
      this.view.huySuaMucLuc();
      await this.taiDanhSach();
      await this.taiChiTiet();
    } catch (loi) {
      this.view.hienLoiForm('muc-luc', loi.message);
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async xoaCollection(id, ten) {
    if (!id) return;
    const dongY = await xacNhanNguyHiem({
      title: `Xóa collection "${ten || id}"?`,
      message: 'Toàn bộ thẻ hash bên trong collection cũng bị xóa khỏi giao diện và PostgreSQL. Bằng chứng đã ghi lên chain không bị ảnh hưởng.',
      confirmText: 'Xóa collection',
    });
    if (!dongY) return;

    try {
      await this.model.xoaCollection(id);
      await this.taiDanhSach();
      toast(`Đã xóa collection "${ten || id}".`, { variant: 'success' });
    } catch (loi) {
      baoLoi(loi, 'Không xóa được collection');
    }
  }

  async xoaMucLuc(id) {
    if (!id) return;
    const dongY = await xacNhanNguyHiem({
      title: 'Xóa thẻ hash khỏi collection?',
      message: 'Thẻ hash chỉ bị gỡ khỏi collection này; bản ghi gốc trên chain vẫn giữ nguyên.',
      confirmText: 'Xóa thẻ hash',
    });
    if (!dongY) return;

    try {
      await this.model.xoaMucLuc(id);
      this.canTaiLaiDanhSach = true;
      await this.taiChiTiet();
      toast('Đã gỡ thẻ hash khỏi collection.', { variant: 'success' });
    } catch (loi) {
      baoLoi(loi, 'Không xóa được thẻ hash');
    }
  }

  async saoChep(nut) {
    const giaTri = nut.dataset.giaTri || '';
    if (!giaTri) return;
    try {
      await navigator.clipboard.writeText(giaTri);
      nut.classList.add('is-copied');
      setTimeout(() => nut.classList.remove('is-copied'), 1200);
    } catch (loi) {
      console.warn('Không sao chép được:', loi);
    }
  }
}
