"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { gradeSubmission, type GradeResult } from "@/lib/grading/grade-submission";
import { createAdminSupabase } from "@/lib/supabase/admin";

const REJUDGEABLE = ["done", "compile_error", "system_error", "queued"];

/**
 * Đặt lại về hàng đợi rồi chấm lại. gradeSubmission giữ chỗ quota nguyên tử: hết lượt thì bài ở lại
 * `queued` (cron chấm sau), không bao giờ vượt giới hạn Judge0.
 */
export async function rejudgeSubmission(id: string): Promise<GradeResult> {
  await requireTeacher();
  if (!z.uuid().safeParse(id).success) throw new Error("invalid id");
  const db = createAdminSupabase();
  const { data: sub, error } = await db.from("submissions").select("status").eq("id", id).maybeSingle();
  if (error) throw new Error(`load submission failed: ${error.message}`);
  if (!sub) throw new Error("submission not found");
  if (!REJUDGEABLE.includes(sub.status)) {
    return gradeSubmission(id); // superseded / judging: để gradeSubmission báo trạng thái hiện tại
  }
  const { error: uErr } = await db.from("submissions").update({ status: "queued" }).eq("id", id);
  if (uErr) throw new Error(`requeue failed: ${uErr.message}`);
  const result = await gradeSubmission(id);
  revalidatePath(`/admin/bai-nop/${id}`);
  return result;
}
