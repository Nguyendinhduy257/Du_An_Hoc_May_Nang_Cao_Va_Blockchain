// Điểm khởi tạo: đọc data-page trên <body>, dựng khung rồi chạy Controller của trang đó.
// Không chứa nghiệp vụ, chỉ chọn Controller và tiêu đề.

document.documentElement.classList.add('js');

import { dungKhung } from './common/Khung_Giao_Dien.js';
import { khoiDongHieuUng } from './common/Hieu_Ung.js';
import { ganXoaLoiKhiNhap } from './common/Bieu_Mau.js';
import { TrangChinhController } from './controller/Trang_Chinh_Controller.js';
import { BoSuuTapHashController } from './controller/Bo_Suu_Tap_Hash_Controller.js';
import { TapDuLieuController } from './controller/Tap_Du_Lieu_Controller.js';
import { KetQuaMLController } from './controller/Ket_Qua_ML_Controller.js';
import { NguonGocController } from './controller/Nguon_Goc_Controller.js';
import { XacMinhController } from './controller/Xac_Minh_Controller.js';
import { ThongBaoController } from './controller/Thong_Bao_Controller.js';

const TRANG = {
  'trang-chinh': {
    Controller: TrangChinhController,
    tieuDe: 'Tổng quan',
    moTa: 'Tính toàn vẹn của dataset, kết quả phân loại và nguồn gốc review.',
  },
  'bo-suu-tap': {
    Controller: BoSuuTapHashController,
    tieuDe: 'Hash Collections',
    moTa: 'Gom nhóm hash theo mục đích: dataset gốc, batch kết quả, proof cần đối chiếu.',
  },
  'tap-du-lieu': {
    Controller: TapDuLieuController,
    tieuDe: 'Dataset',
    moTa: 'Đăng ký CSV, tạo bản copy làm việc và quét tính toàn vẹn bằng SHA-256.',
  },
  'ket-qua': {
    Controller: KetQuaMLController,
    tieuDe: 'ML Results',
    moTa: 'Batch kết quả phân loại và Merkle root tương ứng.',
  },
  'nguon-goc': {
    Controller: NguonGocController,
    tieuDe: 'Provenance',
    moTa: 'Nguồn gốc review, lịch sử sự kiện và chuỗi liên kết hash.',
  },
  'xac-minh': {
    Controller: XacMinhController,
    tieuDe: 'Xác minh',
    moTa: 'Đối chiếu Merkle proof trong mô phỏng blockchain nội bộ.',
  },
  'thong-bao': {
    Controller: ThongBaoController,
    tieuDe: 'Thông báo',
    moTa: 'Lịch sử thông báo, cảnh báo toàn vẹn và xác minh hệ thống.',
  }
};

const khoa = document.body.getAttribute('data-page') || 'trang-chinh';
const trang = TRANG[khoa];

if (!trang) {
  console.error(`Không tìm thấy cấu hình trang cho data-page="${khoa}"`);
} else {
  dungKhung({ active: khoa, tieuDe: trang.tieuDe, moTa: trang.moTa });
  ganXoaLoiKhiNhap(document);
  khoiDongHieuUng(document.getElementById('app'));
  new trang.Controller().init();
}
