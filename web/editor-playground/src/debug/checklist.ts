import { createSessionStore } from '../store';

export interface Check {
  id: string;
  title: string;
  how: string;
}

/** The device script (plan, Verification E). Each case: what to do, what must hold. */
export const CHECKS: Check[] = [
  {
    id: 'telex',
    title: 'Gõ Telex',
    how: 'Gõ "Tieesng Vieejt cos daaus": ra "Tiếng Việt có dấu", không lặp hay mất chữ.',
  },
  { id: 'vni', title: 'Gõ VNI', how: 'Gõ "Tie61ng Vie65t": ra "Tiếng Việt".' },
  {
    id: 'tone-move',
    title: 'Bỏ dấu lại',
    how: 'Gõ "hoa" rồi thêm "f" và "s": dấu đổi đúng chỗ, con trỏ không nhảy.',
  },
  { id: 'aa-dd', title: 'aa → â, dd → đ', how: 'Gõ "caanf ddi": ra "cần đi" (Telex).' },
  {
    id: 'bold-typing',
    title: 'Gõ khi bật In đậm',
    how: 'Bấm B rồi gõ tiếng Việt: chữ đậm, không lặp ký tự.',
  },
  {
    id: 'empty-line',
    title: 'Dòng trống có gợi ý',
    how: 'Xoá hết nội dung rồi gõ: chữ đầu tiên không mất.',
  },
  {
    id: 'enter-backspace',
    title: 'Enter / Backspace giữa từ',
    how: 'Enter giữa một từ đang gõ, rồi Backspace: tách và nối đúng.',
  },
  {
    id: 'shortcuts',
    title: 'Gõ tắt Markdown',
    how: '"# " tiêu đề, "- " gạch đầu dòng, "1. " đánh số, "[] " việc cần làm — cả khi gõ bằng bộ gõ.',
  },
  {
    id: 'mention',
    title: 'Nhắc tên',
    how: 'Gõ "@ngu": hiện "Nguyễn Văn An"; chạm để chọn. "@duc" tìm thấy "Đức".',
  },
  {
    id: 'select',
    title: 'Chọn nhiều đoạn',
    how: 'Giữ để chọn qua 2–3 đoạn: menu Sao chép/Dán của hệ thống hiện bình thường.',
  },
  { id: 'dictation', title: 'Đọc chính tả', how: 'Dùng micro trên bàn phím: chữ vào đúng chỗ.' },
  { id: 'paste', title: 'Dán từ chat', how: 'Dán một đoạn từ Zalo/Telegram: xuống dòng giữ đúng.' },
  {
    id: 'checkbox',
    title: 'Ô tích việc cần làm',
    how: 'Chạm ô tích: đổi trạng thái, bàn phím KHÔNG bật lên.',
  },
  { id: 'table', title: 'Bảng', how: 'Chèn bảng: cuộn ngang được, gõ trong ô bình thường.' },
  {
    id: 'dock',
    title: 'Thanh công cụ trên bàn phím',
    how: 'Thanh luôn nằm sát trên bàn phím, kể cả khi xoay màn hình. Nếu bị che: thử "Đặt thanh lên trên".',
  },
  {
    id: 'sheet',
    title: 'Nút + rồi chọn',
    how: 'Bấm +, chọn một mục: bàn phím mở lại ngay (quan trọng trên iOS).',
  },
  {
    id: 'undo',
    title: 'Hoàn tác / làm lại',
    how: 'Hoàn tác và làm lại vài thao tác: nội dung khớp.',
  },
];

export type CheckResult = 'pass' | 'fail';

export const checkResults = createSessionStore<Record<string, CheckResult>>(
  'playground:checks',
  {},
);
