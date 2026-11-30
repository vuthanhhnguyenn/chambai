import { StarIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Một sao cho mỗi test; sao vàng = số test đã đúng. */
export function Stars({ total, filled, className }: { total: number; filled: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex flex-wrap items-center gap-0.5", className)}
      role="img"
      aria-label={`${filled}/${total} sao`}
      data-filled={filled}
    >
      {Array.from({ length: total }, (_, i) => (
        <StarIcon
          key={i}
          className={cn("size-5", i < filled ? "fill-star text-star" : "fill-transparent text-muted-foreground/40")}
        />
      ))}
    </span>
  );
}
