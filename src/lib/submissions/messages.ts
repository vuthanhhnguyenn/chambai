export type SubmitError = 'too_large' | 'empty' | 'language_not_allowed' | 'no_tests' | 'not_assigned';

export const MAX_SOURCE_BYTES = 64 * 1024;

export const SUBMIT_ERROR_MESSAGES: Record<SubmitError, string> = {
  too_large: 'Code dài quá rồi (tối đa 64 KB).',
  empty: 'Em chưa viết code nào.',
  language_not_allowed: 'Bài này không dùng ngôn ngữ đó.',
  no_tests: 'Bài này chưa có test, em báo thầy nhé.',
  not_assigned: 'Bài này chưa được giao cho em.',
};

export const QUOTA_QUEUED_MESSAGE =
  'Hôm nay máy chấm hết lượt rồi. Bài của em sẽ được chấm vào sáng mai nhé.';
export const RUN_QUOTA_MESSAGE = 'Hôm nay hết lượt chạy thử, em vẫn nộp bài được nhé.';
export const SYSTEM_ERROR_MESSAGE = 'Máy chấm đang trục trặc. Bài của em sẽ được chấm lại sau nhé.';

/** Pure part of the validation: size first, then emptiness (order from the brief). */
export function checkSource(source: string): 'too_large' | 'empty' | null {
  if (new TextEncoder().encode(source).length > MAX_SOURCE_BYTES) return 'too_large';
  if (source.trim() === '') return 'empty';
  return null;
}
