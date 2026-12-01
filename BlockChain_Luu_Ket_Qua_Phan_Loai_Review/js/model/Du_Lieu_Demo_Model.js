// Model dữ liệu demo: đọc trực tiếp hai tệp do export_web_data.py sinh trong DuLieuDemo/.
// Không sửa tay hai tệp đó; trang chỉ đọc window.WEB_DATA_META và window.WEB_DATA_REVIEWS.

const LOI_THIEU =
  'Chưa tải được DuLieuDemo/data_meta.js và data_reviews.js. ' +
  'Mở trang bằng server ở thư mục gốc dự án (python -m http.server 8000) để hai tệp này được phục vụ.';

function chuanHoaReview(muc) {
  return {
    chiSo: Number(muc.row_index) || 0,
    text: muc.text || '',
    rating: muc.rating === null || muc.rating === undefined ? null : Number(muc.rating),
    nhom: muc.category || '',
    nhomTheo: muc.category_basis || '',
    nhanThat: muc.true_label === 1 ? 'Giả' : 'Thật',
    nhanDuDoan: muc.predicted_label === 1 ? 'Giả' : 'Thật',
    xacSuat: Number(muc.prob_fake) || 0,
    dung: Boolean(muc.is_correct),
    tinCay: Boolean(muc.is_reliable),
    huuIch: Boolean(muc.is_useful),
    soTu: Number(muc.word_count) || 0,
    sanPham: muc.product_category || '',
    co: Array.isArray(muc.flags) ? muc.flags : [],
    lyDo: Array.isArray(muc.reason_codes) ? muc.reason_codes : [],
  };
}

export class DuLieuDemoModel {
  async taiMeta() {
    if (!window.WEB_DATA_META || !window.WEB_DATA_META.meta) throw new Error(LOI_THIEU);
    const kyThuat = window.WEB_DATA_META.technical || {};
    return {
      info: window.WEB_DATA_META.meta,
      tongHop: window.WEB_DATA_META.summary || {},
      kyThuat,
      // Histogram và đường ngưỡng nằm trong technical, không phải ở gốc tệp.
      histogram: kyThuat.histogram || {},
      duongNguong: Array.isArray(kyThuat.threshold_curve) ? kyThuat.threshold_curve : [],
    };
  }

  async taiReview() {
    if (!Array.isArray(window.WEB_DATA_REVIEWS)) throw new Error(LOI_THIEU);
    return window.WEB_DATA_REVIEWS.map(chuanHoaReview);
  }

  async taiCaHai() {
    const [meta, review] = await Promise.all([this.taiMeta(), this.taiReview()]);
    return { meta, review };
  }
}
