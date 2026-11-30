"use server";

import { revalidatePath } from "next/cache";
import { requireTeacher } from "@/lib/auth";
import {
  deletePhysicsQuiz,
  savePhysicsAssignment,
  savePhysicsQuiz,
  type PhysicsAssignmentInput,
  type PhysicsQuizInput,
} from "@/lib/admin/physics";

export async function savePhysicsQuizAction(
  id: string | null,
  input: PhysicsQuizInput,
): Promise<{ id: string } | { error: string }> {
  await requireTeacher();
  try {
    const res = await savePhysicsQuiz(id, input);
    revalidatePath("/admin/ly/de-bai");
    revalidatePath("/admin/ly/giao-bai");
    return res;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Lưu đề Lý thất bại" };
  }
}

export async function deletePhysicsQuizAction(id: string): Promise<{ ok: true } | { error: string }> {
  await requireTeacher();
  try {
    await deletePhysicsQuiz(id);
    revalidatePath("/admin/ly/de-bai");
    return { ok: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Xóa đề Lý thất bại" };
  }
}

export async function savePhysicsAssignmentAction(
  id: string | null,
  input: PhysicsAssignmentInput,
): Promise<{ id: string } | { error: string }> {
  await requireTeacher();
  try {
    const res = await savePhysicsAssignment(id, input);
    revalidatePath("/admin/ly/giao-bai");
    revalidatePath("/ly");
    return res;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Lưu giao bài Lý thất bại" };
  }
}
