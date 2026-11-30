import type { OutcomeKey } from '@/lib/grading/outcome';

export const ENCOURAGEMENTS: Record<OutcomeKey, readonly string[]> = {
  all_passed: [
    'Chuẩn luôn! Qua hết test rồi.',
    'Xong bài này rồi. Làm bài tiếp nhé?',
    'Code chạy ngon lành. Giỏi đấy!',
    'Không sai test nào. Thầy xem chắc vui lắm.',
  ],
  partial: [
    'Qua {passed}/{total} test rồi, còn chút xíu nữa thôi.',
    'Gần đúng rồi. Có trường hợp nào em chưa tính tới không?',
    'Đúng được một nửa rồi đấy. Đọc lại đề thêm lượt nữa xem.',
  ],
  none_passed: [
    'Chưa đúng, nhưng không sao. Ai cũng phải sai vài lần mới ra.',
    'Thử chạy test mẫu rồi so từng dòng kết quả nhé.',
  ],
  compile_error: [
    'Máy chưa đọc được code của em. Xem lại dòng báo lỗi nhé, hay thiếu dấu ; lắm.',
    'Chắc thiếu dấu gì đó thôi. Tìm thử xem!',
  ],
  time_limit: ['Code chạy lâu quá rồi. Có vòng lặp nào quên dừng không nhỉ?'],
  many_attempts: [
    'Lần thứ {n} rồi, kiên trì ghê! Bí quá thì cứ để đấy, buổi sau mình cùng xem.',
    'Nghỉ năm phút rồi quay lại, nhiều khi nhìn lại là thấy lỗi ngay.',
  ],
};

export const LATE_ENCOURAGEMENT = 'Hơi muộn chút, nhưng vẫn làm là tốt rồi!';

export function pickEncouragement(
  key: OutcomeKey,
  ctx: { passed: number; total: number; attempt: number; late: boolean },
  rand: () => number = Math.random,
): string {
  const list = ENCOURAGEMENTS[key];
  const index = Math.min(list.length - 1, Math.floor(rand() * list.length));
  const text = list[index]
    .replaceAll('{passed}', String(ctx.passed))
    .replaceAll('{total}', String(ctx.total))
    .replaceAll('{n}', String(ctx.attempt));
  return ctx.late ? `${text} ${LATE_ENCOURAGEMENT}` : text;
}
