import { cn } from "@/lib/utils";

export function QuotaBadge({ remaining, limit }: { remaining: number; limit: number }) {
  const low = remaining < 10;
  return (
    <span
      data-testid="quota-badge"
      data-low={low}
      className={cn(
        "rounded-full px-3 py-1 text-sm font-medium",
        low ? "bg-red-100 text-red-700" : "bg-muted text-foreground",
      )}
    >
      Máy chấm hôm nay: còn {remaining}/{limit} lượt
    </span>
  );
}
