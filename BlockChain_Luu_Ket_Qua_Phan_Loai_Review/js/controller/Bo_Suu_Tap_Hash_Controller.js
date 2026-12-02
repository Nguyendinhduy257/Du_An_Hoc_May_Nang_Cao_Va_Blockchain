// Controller Hash Collections: nối Model và View, giữ danh sách collection, xử lý tạo/xóa collection và thẻ hash.

import { BoSuuTapHashModel } from '../model/Bo_Suu_Tap_Hash_Model.js';
import { BoSuuTapHashView } from '../view/Bo_Suu_Tap_Hash_View.js';

export class BoSuuTapHashController {
  constructor() {
    this.model = new BoSuuTapHashModel();
    this.view = new BoSuuTapHashView();
    this.danhSach = [];
    this.dangChon = null;
    this.daGanSuKien = false;
    this.canTaiLaiDanhSach = false;
  }

  async init() {
    await this.taiDanhSach();
    this.ganSuKien();
  }

  async taiDanhSach() {
    try {
      const duLieu = await this.model.taiDanhSach();
      this.danhSach = Array.isArray(duLieu) ? duLieu : [];
      this.view.render({ duLieu: this.danhSach });
    } catch (loi) {
      this.view.render({ loi: loi.message });
    }
  }

  ganSuKien() {
    if (this.daGanSuKien) return;
    const app = document.getElementById('app');
    if (!app) return;
    this.daGanSuKien = true;

    app.addEventListener('click', (suKien) => this.xuLyClick(suKien));
    app.addEventListener('submit', (suKien) => this.xuLySubmit(suKien));
    app.addEventListener('keydown', (suKien) => {
      if (suKien.key !== 'Enter' && suKien.key !== ' ') return;
      const the = suKien.target.closest('[data-hanh-dong="mo-chi-tiet"]');
      if (!the) return;
      suKien.preventDefault();
      this.moChiTiet(the.dataset.id);
    });
  }

  async xuLyClick(suKien) {
    const phanTu = suKien.target.closest('[data-hanh-dong]');
    if (!phanTu) return;

    switch (phanTu.dataset.hanhDong) {
      case 'mo-tao':
        this.view.hienLoiForm('tao', '');
        this.view.moFormTao();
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
      case 'xoa-muc-luc':
        await this.xoaMucLuc(phanTu.dataset.id);
        break;
      case 'sao-chep':
        await this.saoChep(phanTu);
        break;
      case 'thu-lai':
        await this.taiDanhSach();
        break;
      default:
        break;
    }
  }

  async xuLySubmit(suKien) {
    const bieuMau = suKien.target.closest('[data-bieu-mau]');
    if (!bieuMau) return;
    suKien.preventDefault();

    if (bieuMau.dataset.bieuMau === 'tao') {
      await this.taoCollection(bieuMau);
    } else if (bieuMau.dataset.bieuMau === 'muc-luc') {
      await this.themMucLuc(bieuMau);
    }
  }

  async taoCollection(bieuMau) {
    const duLieu = new FormData(bieuMau);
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
      await this.model.taoCollection(body);
      bieuMau.reset();
      this.view.dongFormTao();
      await this.taiDanhSach();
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
      this.view.renderChiTiet({ collection, mucLuc: Array.isArray(mucLuc) ? mucLuc : [] });
    } catch (loi) {
      this.view.renderChiTiet({ collection, loi: loi.message });
    }
  }

  async taiChiTiet() {
    if (!this.dangChon) return;
    try {
      const mucLuc = await this.model.taiMucLuc(this.dangChon.id);
      this.view.renderChiTiet({
        collection: this.dangChon,
        mucLuc: Array.isArray(mucLuc) ? mucLuc : [],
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

  async themMucLuc(bieuMau) {
    if (!this.dangChon) return;
    const duLieu = new FormData(bieuMau);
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
      await this.model.themMucLuc(this.dangChon.id, body);
      bieuMau.reset();
      this.view.hienLoiForm('muc-luc', '');
      this.canTaiLaiDanhSach = true;
      await this.taiChiTiet();
    } catch (loi) {
      this.view.hienLoiForm('muc-luc', loi.message);
    } finally {
      this.view.datTrangThaiNut(nut, false);
    }
  }

  async xoaCollection(id, ten) {
    if (!id) return;
    if (!confirm(`Xóa collection "${ten || id}"? Các thẻ hash bên trong cũng bị xóa.`)) return;

    try {
      await this.model.xoaCollection(id);
      await this.taiDanhSach();
    } catch (loi) {
      alert(loi.message);
    }
  }

  async xoaMucLuc(id) {
    if (!id) return;
    if (!confirm('Xóa thẻ hash này khỏi collection?')) return;

    try {
      await this.model.xoaMucLuc(id);
      this.canTaiLaiDanhSach = true;
      await this.taiChiTiet();
    } catch (loi) {
      alert(loi.message);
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
