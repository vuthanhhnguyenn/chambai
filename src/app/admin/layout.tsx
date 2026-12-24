import { Suspense } from "react";
import Link from "next/link";
import { AdminNav } from "@/components/AdminNav";
import { Toaster } from "@/components/ui/sonner";
import { Button } from "@/components/ui/button";
import { QuotaBadge } from "@/components/QuotaBadge";
import { requireTeacher } from "@/lib/auth";
import { getQuotaStatus } from "@/lib/judge/quota";
import { logout } from "../(hoc-sinh)/actions";

export const dynamic = "force-dynamic";

/** Tách riêng để số lượt chấm không chặn cả trang. */
async function Quota() {
  const quota = await getQuotaStatus();
  return <QuotaBadge remaining={quota.remaining} limit={quota.limit} />;
}

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireTeacher();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-4 border-b bg-card px-4 py-3">
        <Link href="/admin" className="font-bold text-primary">
          Quản lý
        </Link>
        <div className="ml-auto flex items-center gap-3">
          <Suspense fallback={null}>
            <Quota />
          </Suspense>
          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              Thoát
            </Button>
          </form>
        </div>
      </header>
      <div className="flex flex-1">
        <AdminNav />
        <main className="min-w-0 flex-1 p-6">{children}</main>
      </div>
      <Toaster richColors position="top-center" />
    </div>
  );
}
