import Link from "next/link";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { QuotaBadge } from "@/components/QuotaBadge";
import { requireTeacher } from "@/lib/auth";
import { getQuotaStatus } from "@/lib/judge/quota";
import { logout } from "../(hoc-sinh)/actions";

export const dynamic = "force-dynamic";

const NAV = [
  { href: "/admin/bai-tap", label: "Bài tập" },
  { href: "/admin/giao-bai", label: "Giao bài" },
  { href: "/admin/hoc-sinh", label: "Học sinh" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireTeacher();
  const quota = await getQuotaStatus();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-3">
        <Link href="/admin" className="font-bold text-primary">
          Quản lý
        </Link>
        <div className="ml-auto flex items-center gap-3">
          <QuotaBadge remaining={quota.remaining} limit={quota.limit} />
          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              Thoát
            </Button>
          </form>
        </div>
      </header>
      <div className="flex flex-1">
        <nav className="w-44 shrink-0 space-y-1 border-r bg-card p-3">
          {NAV.map((n) => (
            <Button key={n.href} asChild variant="ghost" className="w-full justify-start">
              <Link href={n.href}>{n.label}</Link>
            </Button>
          ))}
        </nav>
        <main className="min-w-0 flex-1 p-6">{children}</main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}
