import type { TestVisibility } from "@/lib/grading/visibility";

export const VISIBILITY_OPTIONS: { id: TestVisibility; label: string }[] = [
  { id: "sample", label: "Input/output của test mẫu" },
  { id: "all", label: "Input/output của tất cả test" },
  { id: "none", label: "Chỉ đúng/sai từng test" },
];
