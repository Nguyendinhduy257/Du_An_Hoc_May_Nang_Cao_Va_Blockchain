// Điểm khởi tạo cho các trang theo vai trò: dựng khung + skeleton ngay lập tức rồi chỉ dynamic import đúng 1 Controller.

import { dungKhungVaiTro } from './common/Khung_Vai_Tro.js';
import { khoiDongHieuUng } from './common/Hieu_Ung.js';
import { ganXoaLoiKhiNhap } from './common/Bieu_Mau.js';

const TRANG = {
  'owner-tong-quan': {
    vaiTro: 'owner',
    load: () => import('./controller/Chu_So_Huu_Controller.js'),
    tenClass: 'ChuSoHuuController',
    tieuDe: 'Tổng quan chủ sở hữu',
    moTa: 'Phiên bản dữ liệu, quy mô mẫu và phân bố nhóm review của mô hình đang dùng.',
  },
  'owner-cau-hinh': {
    vaiTro: 'owner',
    load: () => import('./controller/Cau_Hinh_Controller.js'),
    tenClass: 'CauHinhController',
    tieuDe: 'Cấu hình hệ thống',
    moTa: 'Tham số TF-IDF, SGD, ngưỡng quyết định và hiệu chuẩn Platt đang áp dụng.',
  },
  'owner-trien-khai': {
    vaiTro: 'owner',
    load: () => import('./controller/Trien_Khai_Controller.js'),
    tenClass: 'TrienKhaiController',
    tieuDe: 'Triển khai sổ hash mô phỏng',
    moTa: 'Các bước đưa Merkle root của phiên bản dữ liệu lên contract và kiểm tra sau triển khai.',
  },
  'owner-chi-tiet-phien-ban': {
    vaiTro: 'owner',
    load: () => import('./controller/Chi_Tiet_Phien_Ban_Controller.js'),
    tenClass: 'ChiTietPhienBanController',
    tieuDe: 'Chi tiết phiên bản dữ liệu',
    moTa: 'Toàn bộ trường định danh phiên bản và thứ tự categoria mẫu.',
  },
  'owner-chi-tiet-trang-thai-onchain': {
    vaiTro: 'owner',
    load: () => import('./controller/Chi_Tiet_Trang_Thai_OnChain_Controller.js'),
    tenClass: 'ChiTietTrangThaiOnChainController',
    tieuDe: 'Chi tiết trạng thái sổ hash',
    moTa: 'Merkle root, transaction hash, địa chỉ contract và điều kiện để hiển thị.',
  },
  'owner-chi-tiet-trinh-tu-trienn-khai': {
    vaiTro: 'owner',
    load: () => import('./controller/Chi_Tiet_Trinh_Tu_Controller.js'),
    tenClass: 'ChiTietTrinhTuController',
    tieuDe: 'Chi tiết trình tự triển khai',
    moTa: 'Năm bước cố định và mô tả kỹ thuật từng bước.',
  },
  'auditor-tong-quan': {
    vaiTro: 'auditor',
    load: () => import('./controller/Kiem_Toan_Controller.js'),
    tenClass: 'KiemToanController',
    tieuDe: 'Tổng quan kiểm toán',
    moTa: 'Chỉ số trên tập test, ma trận nhầm lẫn và mức hiệu chuẩn xác suất.',
  },
  'auditor-chuoi': {
    vaiTro: 'auditor',
    load: () => import('./controller/Kiem_Toan_Chuoi_Controller.js'),
    tenClass: 'KiemToanChuoiController',
    tieuDe: 'Kiểm toán chuỗi dữ liệu',
    moTa: 'Phân bố nhóm review, histogram xác suất và bảng ngưỡng quyết định.',
  },
  'auditor-proof': {
    vaiTro: 'auditor',
    load: () => import('./controller/Doi_Chieu_Proof_Controller.js'),
    tenClass: 'DoiChieuProofController',
    tieuDe: 'Đối chiếu Merkle proof',
    moTa: 'Băm một review thật trong mẫu rồi đối chiếu với quy trình xác minh mô phỏng blockchain.',
  },
  'verifier-tong-quan': {
    vaiTro: 'verifier',
    load: () => import('./controller/Nguoi_Xac_Thuc_Controller.js'),
    tenClass: 'NguoiXacThucController',
    tieuDe: 'Tổng quan xác thực',
    moTa: 'Tình trạng kết quả phân loại trên mẫu review đang hiển thị.',
  },
  'verifier-ket-qua': {
    vaiTro: 'verifier',
    load: () => import('./controller/Xac_Thuc_Ket_Qua_Controller.js'),
    tenClass: 'XacThucKetQuaController',
    tieuDe: 'Xác minh kết quả ML',
    moTa: 'So nhãn thật với nhãn dự đoán của từng review, lọc theo nhóm và độ chính xác.',
  },
  'verifier-entry': {
    vaiTro: 'verifier',
    load: () => import('./controller/Chi_Tiet_Entry_Controller.js'),
    tenClass: 'ChiTietEntryController',
    tieuDe: 'Chi tiết entry',
    moTa: 'Toàn bộ trường của một review: nội dung, nhãn, xác suất, cờ và mã lý do.',
  },
  'admin-dashboard': {
    vaiTro: 'admin',
    load: () => import('./controller/Admin_Controller.js'),
    tenClass: 'AdminController',
    tieuDe: 'Tài khoản quản trị',
    moTa: 'Thông tin tài khoản, phiên đăng nhập và quyền quản trị sàn.',
  },
  'shopper-store': {
    vaiTro: 'shopper',
    load: () => import('./controller/Shopper_Controller.js'),
    tenClass: 'ShopperController',
    tieuDe: 'Mua sắm & review',
    moTa: 'Khám phá sản phẩm, quản lý đơn hàng và gửi review đã xác minh.',
  },
};

document.documentElement.classList.add('js');

const khoa = document.body.getAttribute('data-page') || '';
const trang = TRANG[khoa];

if (!trang) {
  console.error(`Không tìm thấy cấu hình vai trò cho data-page="${khoa}"`);
} else {
  dungKhungVaiTro({
    vaiTro: trang.vaiTro,
    active: khoa,
    tieuDe: trang.tieuDe,
    moTa: trang.moTa,
  });
  ganXoaLoiKhiNhap(document);
  khoiDongHieuUng(document.getElementById('app'));
  trang.load()
    .then((mod) => new mod[trang.tenClass]().init())
    .catch((err) => console.error(`Lỗi nạp controller vai trò "${khoa}":`, err));
}
