import { connection } from "next/server";

import { adminAuthConfigured, safeAdminNextPath } from "@/lib/admin-auth";
import LoginForm from "./LoginForm";

// Rendered fresh on every request so the "not set up yet" note below
// reflects the environment as it is now. connection() opts this page
// out of static rendering, and `instant = false` allows the blocking
// (fully dynamic) route under Next 16's Cache Components.

export const instant = false;

export default async function AdminLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  await connection();
  const { next } = await searchParams;

  return (
    <main className="mx-auto w-full max-w-sm px-4 py-12">
      <h1 className="text-2xl font-bold">Admin sign-in</h1>
      <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
        The support inbox is for the admin only. Sign in to read tickets
        and reply as a human.
      </p>
      {adminAuthConfigured() ? (
        <LoginForm nextPath={safeAdminNextPath(next)} />
      ) : (
        <p className="mt-6 text-sm text-zinc-600 dark:text-zinc-400">
          Admin login is not set up yet — the{" "}
          <code>ADMIN_PASSWORD_HASH</code> environment variable is missing,
          so the inbox stays locked.
        </p>
      )}
    </main>
  );
}
