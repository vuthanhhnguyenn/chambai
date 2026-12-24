"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  match: (pathname: string) => boolean;
};

const NAV_INFORMATICS: NavItem[] = [
  {
    href: "/admin/bai-tap",
    label: "Bài tập Tin",
    match: (p) => p.startsWith("/admin/bai-tap"),
  },
  {
    href: "/admin/giao-bai",
    label: "Giao bài Tin",
    match: (p) => p.startsWith("/admin/giao-bai") || p.startsWith("/admin/theo-doi"),
  },
  {
    href: "/admin/bai-nop",
    label: "Bài nộp",
    match: (p) => p.startsWith("/admin/bai-nop"),
  },
];

const NAV_PHYSICS: NavItem[] = [
  {
    href: "/admin/ly/de-bai",
    label: "Đề Lý",
    match: (p) => p.startsWith("/admin/ly/de-bai"),
  },
  {
    href: "/admin/ly/giao-bai",
    label: "Giao bài Lý",
    match: (p) => p.startsWith("/admin/ly/giao-bai") || p.startsWith("/admin/ly/theo-doi"),
  },
];

const NAV_COMMON: NavItem[] = [
  {
    href: "/admin/hoc-sinh",
    label: "Học sinh",
    match: (p) => p.startsWith("/admin/hoc-sinh"),
  },
];

function NavGroup({
  title,
  items,
  pathname,
  bordered = false,
}: {
  title?: string;
  items: NavItem[];
  pathname: string;
  bordered?: boolean;
}) {
  return (
    <div className={cn("space-y-1", bordered && "border-t pt-3")}>
      {title ? (
        <p className="px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          {title}
        </p>
      ) : null}
      {items.map((item) => {
        const active = item.match(pathname);
        return (
          <Button
            key={item.href}
            asChild
            variant={active ? "secondary" : "ghost"}
            className={cn("w-full justify-start", active && "font-semibold")}
          >
            <Link href={item.href}>{item.label}</Link>
          </Button>
        );
      })}
    </div>
  );
}

export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav className="w-48 shrink-0 space-y-4 border-r bg-card p-3">
      <NavGroup title="Tin học" items={NAV_INFORMATICS} pathname={pathname} />
      <NavGroup title="Vật lý" items={NAV_PHYSICS} pathname={pathname} />
      <NavGroup items={NAV_COMMON} pathname={pathname} bordered />
    </nav>
  );
}
