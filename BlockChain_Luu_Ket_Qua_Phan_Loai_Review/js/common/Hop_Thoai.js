// Đường dẫn: BlockChain_Luu_Ket_Qua_Phan_Loai_Review/js/common/Hop_Thoai.js
// Cầu nối ES module tới thư viện modal dùng chung toàn dự án (/ui_modal.js,
// được nạp bằng thẻ <script> thường trong <head> của mọi trang).
// Controller/View chỉ import từ đây, không gọi alert/confirm/prompt gốc.

function lib() {
  return window.UiModal || null;
}

/** Hộp xác nhận. Trả Promise<boolean>. */
export function xacNhan(tuyChon) {
  const ui = lib();
  if (ui) return ui.confirm(tuyChon);
  return Promise.resolve(window.confirm(typeof tuyChon === 'string' ? tuyChon : (tuyChon?.message || tuyChon?.title || '')));
}

/** Xác nhận thao tác phá huỷ: nút đỏ, focus vào Hủy, không đóng khi click nền. */
export function xacNhanNguyHiem(tuyChon) {
  return xacNhan({ variant: 'danger', confirmText: 'Xóa', ...tuyChon });
}

/** Thông báo cần người dùng đọc (lỗi chặn thao tác...). Trả Promise<void>. */
export function thongBao(tuyChon) {
  const ui = lib();
  if (ui) return ui.alert(tuyChon);
  window.alert(typeof tuyChon === 'string' ? tuyChon : (tuyChon?.message || ''));
  return Promise.resolve();
}

/** Thông báo lỗi chuẩn từ một Error/chuỗi. */
export function baoLoi(loi, tieuDe = 'Không thực hiện được') {
  const message = loi?.message || String(loi || 'Đã xảy ra lỗi không xác định.');
  return thongBao({ title: tieuDe, message, variant: 'danger' });
}

/** Hộp nhập ghi chú. Trả Promise<string|null>. */
export function nhapGhiChu(tuyChon) {
  const ui = lib();
  if (ui) return ui.prompt(tuyChon);
  return Promise.resolve(window.prompt(tuyChon?.message || tuyChon?.title || '', tuyChon?.value || ''));
}

/** Toast tự ẩn cho thông báo thành công/tiến trình. */
export function toast(noiDung, tuyChon = {}) {
  const ui = lib();
  if (ui) return ui.toast(noiDung, tuyChon);
  console.info('[toast]', noiDung);
  return { close() {} };
}

/** Hộp thoại Loading quay tròn hiện đại (khóa thao tác trùng, chạy mượt trên GPU). */
export function hienThiTai(tuyChon = {}) {
  const ui = lib();
  if (ui && typeof ui.loading === 'function') return ui.loading(tuyChon);
  return { update() {}, close() {} };
}

/** Mở <dialog class="ui-modal"> có sẵn với hiệu ứng chung. */
export function moDialog(el) {
  const ui = lib();
  if (!el) return;
  if (ui) ui.show(el);
  else if (!el.open) el.showModal();
}

/** Đóng <dialog class="ui-modal"> có hiệu ứng. */
export function dongDialog(el, giaTri) {
  const ui = lib();
  if (!el) return;
  if (ui) ui.hide(el, giaTri);
  else if (el.open) el.close();
}

/** Lõi lớp phủ chung cho Drawer / overlay tự vẽ (khoá cuộn, Esc, bẫy focus). */
export function moLop(el, tuyChon) {
  lib()?.layer.open(el, tuyChon);
}

export function dongLop(el, tuyChon) {
  lib()?.layer.close(el, tuyChon);
}
