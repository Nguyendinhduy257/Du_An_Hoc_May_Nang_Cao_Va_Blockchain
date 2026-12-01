// Băm SHA-256 bằng Web Crypto, dùng cho trang đối chiếu proof và chi tiết entry.
// Chuẩn hoá giống MaNGuon/classify.py::normalize_text: chữ thường + gộp mọi khoảng trắng.
// crypto.subtle chỉ có trên secure context (localhost hoặc https).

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
