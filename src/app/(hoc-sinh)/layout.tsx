import { unstable_cache } from "next/cache";
import Link from "next/link";
import { StudentNav } from "@/components/StudentNav";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { requireStudent } from "@/lib/auth";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { logout } from "./actions";

/** Tên giáo viên đầu tiên (học sinh không đọc được profile người khác nên dùng service role). */
const classTitle = unstable_cache(async (): Promise<string> => {
  const { data } = await createAdminSupabase()
    .from("profiles")
    .select("display_name")
    .eq("role", "teacher")
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  const name = data?.display_name?.trim().split(/\s+/).pop();
  return name ? `Lớp thầy ${name}` : "Lớp học";
}, ["class-title"], { revalidate: 3600 });

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const [, title] = await Promise.all([requireStudent(), classTitle()]);

  return (
    <div className="flex min-h-screen flex-col text-lg">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <Link href="/" className="text-xl font-bold text-primary">
            {title}
          </Link>
          <StudentNav />
          <form action={logout}>
            <Button type="submit" variant="outline" className="rounded-full text-base">
              Thoát
            </Button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">{children}</main>
      <Toaster richColors position="top-center" />
    </div>
  );
}
