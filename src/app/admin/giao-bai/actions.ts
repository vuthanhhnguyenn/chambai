"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { assignmentInputSchema, saveAssignment } from "@/lib/admin/assignments";

export async function saveAssignmentAction(
  id: string | null,
  input: unknown,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  await requireTeacher();
  if (id !== null && !z.uuid().safeParse(id).success) return { ok: false, message: "Bài giao không hợp lệ." };
  const parsed = assignmentInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Cần có tiêu đề, hạn nộp, ít nhất một bài và một học sinh." };
  }
  const saved = await saveAssignment(id, parsed.data);
  revalidatePath("/admin/giao-bai");
  return { ok: true, id: saved.id };
}
