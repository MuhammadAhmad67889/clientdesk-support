"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

// Small nav across the admin pages, with sign-out. Hidden on the
// login page, where there is nothing to navigate to yet.
export default function AdminNav() {
  const pathname = usePathname();
  const router = useRouter();
  if (pathname === "/admin/login") return null;

  async function signOut() {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => null);
    router.push("/admin/login");
    router.refresh();
  }

  const linkClass =
    "text-sm text-zinc-600 underline dark:text-zinc-400";

  return (
    <nav className="mx-auto flex w-full max-w-2xl items-center gap-4 px-4 pt-6">
      <Link href="/admin" className={linkClass}>
        Tickets
      </Link>
      <Link href="/admin/analytics" className={linkClass}>
        Analytics
      </Link>
      <Link href="/admin/evals" className={linkClass}>
        Evals
      </Link>
      <button
        type="button"
        onClick={signOut}
        className={`${linkClass} ml-auto`}
      >
        Sign out
      </button>
    </nav>
  );
}
