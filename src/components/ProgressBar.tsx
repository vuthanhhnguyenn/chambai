import { CountUpBar } from "@/components/motion/CountUpBar";

/** Thanh tiến độ màu xanh ngọc (màu nhấn), chạy từ 0 khi tải trang. */
export function ProgressBar({ done, total }: { done: number; total: number }) {
  return <CountUpBar value={done} max={total} barClassName="bg-accent" />;
}
