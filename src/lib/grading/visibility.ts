export const TEST_VISIBILITIES = ['sample', 'all', 'none'] as const;
export type TestVisibility = (typeof TEST_VISIBILITIES)[number];

/** Học sinh có được xem input/output của test này sau khi nộp không. */
export function canSeeTest(visibility: TestVisibility, isSample: boolean): boolean {
  if (visibility === 'all') return true;
  if (visibility === 'none') return false;
  return isSample;
}
