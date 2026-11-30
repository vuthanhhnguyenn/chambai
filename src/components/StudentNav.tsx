"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";

const LINKS = [
  { href: "/", label: "Tin học", match: (p: string) => p === "/" || p.startsWith("/bai") },
  { href: "/ly", label: "Học Lý", match: (p: string) => p.startsWith("/ly") },
  { href: "/lich-su", label: "Lịch sử", match: (p: string) => p.startsWith("/lich-su") },
];

export function StudentNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-1 items-center gap-2 text-base">
      {LINKS.map((l) => {
        const active = l.match(pathname);
        return (
          <Button
            key={l.href}
            asChild
            variant={active ? "secondary" : "ghost"}
            className="rounded-full text-base font-medium"
          >
            <Link href={l.href}>{l.label}</Link>
          </Button>
        );
      })}
    </nav>
  );
}
