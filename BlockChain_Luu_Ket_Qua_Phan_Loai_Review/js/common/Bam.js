// Băm SHA-256 phía trình duyệt bằng Web Crypto API để người dùng tự đối chiếu
// mà không cần tin tuyệt đối vào kết quả backend trả về.
// - Chuẩn hóa văn bản (chữ thường + gộp khoảng trắng) cho khớp pipeline Python.
// - Lưu ý: `crypto.subtle` chỉ hoạt động trên localhost hoặc HTTPS; các hàm dưới
//   đối chiếu `normalized_hash` nội dung, còn lá Merkle v2 ghép thêm nhãn/điểm AI
//   trong `MaNguon/BlockChain/marketplace_ml.py`.

export function chuanHoaNoiDung(text) {
  return String(text ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(' ');
}

export async function bamSha256(chuoi) {
  const duLieu = new TextEncoder().encode(String(chuoi ?? ''));
  const bam = await crypto.subtle.digest('SHA-256', duLieu);
  const mang = Array.from(new Uint8Array(bam));
  return mang.map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function bamNoiDung(text) {
  return bamSha256(chuanHoaNoiDung(text));
}
