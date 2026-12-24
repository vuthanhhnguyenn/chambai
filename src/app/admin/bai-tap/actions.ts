"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import { deleteProblem, problemInputSchema, saveProblem } from "@/lib/admin/problems";

export async function saveProblemAction(
  id: string | null,
  input: unknown,
): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  await requireTeacher();
  if (id !== null && !z.uuid().safeParse(id).success) return { ok: false, message: "Bài không hợp lệ." };
  const parsed = problemInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: "Thông tin bài chưa hợp lệ: cần tiêu đề, ít nhất một ngôn ngữ, giới hạn thời gian 100-5000 ms và tối đa 20 test." };
  }
  const saved = await saveProblem(id, parsed.data);
  revalidatePath("/admin/bai-tap");
  return { ok: true, id: saved.id };
}

/** Tạo nhiều bài từ file. Trả về kết quả từng bài theo đúng thứ tự gửi lên. */
export async function importProblemsAction(inputs: unknown): Promise<{ title: string; ok: boolean }[]> {
  await requireTeacher();
  const list = z.array(z.unknown()).min(1).max(50).parse(inputs);
  const out: { title: string; ok: boolean }[] = [];
  for (const raw of list) {
    const parsed = problemInputSchema.safeParse(raw);
    const title = String((raw as { title?: unknown } | null)?.title ?? "?");
    if (!parsed.success) {
      out.push({ title, ok: false });
      continue;
    }
    try {
      await saveProblem(null, parsed.data);
      out.push({ title, ok: true });
    } catch (e) {
      console.error("import problem failed", e);
      out.push({ title, ok: false });
    }
  }
  revalidatePath("/admin/bai-tap");
  return out;
}

export async function deleteProblemAction(id: string): Promise<void> {
  await requireTeacher();
  if (!z.uuid().safeParse(id).success) throw new Error("invalid id");
  await deleteProblem(id);
  revalidatePath("/admin/bai-tap");
}
