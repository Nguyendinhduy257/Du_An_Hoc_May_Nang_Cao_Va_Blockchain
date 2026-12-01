// Nhãn hiển thị dùng chung cho dữ liệu demo: nhóm review, cờ và mã lý do.
// Dữ liệu gốc là tiếng Anh (genuine, suspected_fake...), phần này chỉ đổi sang nhãn tiếng Việt.

const NHOM = {
  genuine: { ten: 'Thật', loai: 'ok' },
  suspected_fake: { ten: 'Nghi giả', loai: 'danger' },
  suspected_bot_boost: { ten: 'Nghi bot/boost', loai: 'warn' },
  low_content: { ten: 'Nội dung yếu', loai: 'idle' },
  spam_duplicate: { ten: 'Trùng lặp', loai: 'idle' },
};

export const THU_TU_NHOM = ['genuine', 'suspected_fake', 'suspected_bot_boost', 'low_content', 'spam_duplicate'];

export function nhom(khoa) {
  return NHOM[khoa] || { ten: khoa || '—', loai: 'idle' };
}

const CO = {
  five_star: '5 sao',
  low_rating: 'Điểm thấp',
  has_link: 'Có link',
  short_text: 'Quá ngắn',
  duplicate: 'Trùng lặp',
  bot_boost: 'Bot/boost',
  all_caps: 'Viết hoa',
  repeated_words: 'Lặp từ',
};

export function tenCo(co) {
  return CO[co] || String(co || '').replace(/_/g, ' ');
}

const LY_DO = {
  genuine: 'Model cho xác suất giả thấp',
  fake: 'Model cho xác suất giả cao',
  low_confidence: 'Ít token quen thuộc',
  low_content: 'Nội dung quá ngắn',
  duplicate: 'Trùng với review trước',
  bot_boost: 'Dấu hiệu bot/boost',
  has_link: 'Có đường dẫn trong nội dung',
  translation_borderline: 'Bản dịch sát ngưỡng',
  translation_inconsistent: 'Bản dịch lệch nghĩa',
};

export function tenLyDo(ma) {
  return LY_DO[ma] || String(ma || '').replace(/_/g, ' ');
}
