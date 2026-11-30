"use server";

import { redirect } from "next/navigation";
import { isValidUsername, usernameToEmail } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";

export type LoginState = { error?: string };

const WRONG = "Tên đăng nhập hoặc mật khẩu chưa đúng. Em thử lại nhé.";

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const username = String(formData.get("username") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  if (!isValidUsername(username) || password.length === 0) return { error: WRONG };

  const supabase = await createServerSupabase();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });
  if (error || !data.user) return { error: WRONG };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (!profile || !profile.is_active) {
    await supabase.auth.signOut();
    return { error: WRONG };
  }

  redirect(profile.role === "teacher" ? "/admin" : "/");
}
