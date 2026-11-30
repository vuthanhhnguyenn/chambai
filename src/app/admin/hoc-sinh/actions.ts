"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireTeacher } from "@/lib/auth";
import * as students from "@/lib/admin/students";

const idSchema = z.uuid();

export async function createStudent(i: {
  username: string;
  displayName: string;
  password: string;
}): Promise<students.CreateStudentResult> {
  await requireTeacher();
  const r = await students.createStudent({
    username: String(i.username ?? "").trim(),
    displayName: String(i.displayName ?? ""),
    password: String(i.password ?? ""),
  });
  if (r.ok) revalidatePath("/admin/hoc-sinh");
  return r;
}

export async function resetStudentPassword(id: string, password: string) {
  await requireTeacher();
  if (!idSchema.safeParse(id).success) throw new Error("invalid id");
  return students.resetStudentPassword(id, String(password ?? ""));
}

export async function setStudentActive(id: string, active: boolean): Promise<void> {
  await requireTeacher();
  if (!idSchema.safeParse(id).success) throw new Error("invalid id");
  await students.setStudentActive(id, active === true);
  revalidatePath("/admin/hoc-sinh");
}
