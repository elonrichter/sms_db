"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui";
import type { AuthedUser } from "@/lib/auth/require";

const BASE_LINKS = [
  { href: "/admin/subscribers", label: "Subscribers" },
  { href: "/admin/status-update", label: "Status Update" },
];

const SUPER_LINKS = [
  { href: "/admin/brands", label: "Brands" },
  { href: "/admin/tokens", label: "Tokens" },
  { href: "/admin/users", label: "Users" },
];

export function AdminNav({ user }: { user: AuthedUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const links = [...BASE_LINKS, ...(user.role === "super_admin" ? SUPER_LINKS : [])];

  async function logout() {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <span className="font-semibold text-slate-900">Aggregator Admin</span>
          <nav className="flex flex-wrap gap-1">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className={cn(
                  "rounded-md px-3 py-1.5 text-sm font-medium",
                  pathname.startsWith(l.href)
                    ? "bg-slate-900 text-white"
                    : "text-slate-600 hover:bg-slate-100"
                )}
              >
                {l.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-500">
            {user.nickname} · {user.role}
          </span>
          <Button variant="secondary" onClick={logout}>
            Log out
          </Button>
        </div>
      </div>
    </header>
  );
}
