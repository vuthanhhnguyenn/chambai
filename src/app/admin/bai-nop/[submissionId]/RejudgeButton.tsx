"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { rejudgeSubmission } from "../actions";

export function RejudgeButton({ submissionId, total }: { submissionId: string; total: number }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <Button
        type="button"
        variant="outline"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            try {
              const r = await rejudgeSubmission(submissionId);
              if (r.status === "queued" || r.status === "system_error") toast.error(r.message ?? "Chưa chấm được.");
              else toast.success("Đã chấm lại");
              router.refresh();
            } catch {
              toast.error("Có lỗi xảy ra, thử lại nhé.");
            }
          })
        }
      >
        Chấm lại
      </Button>
      <span className="text-sm text-muted-foreground">Tốn {total} lượt</span>
    </div>
  );
}
