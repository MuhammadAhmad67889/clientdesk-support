"use client";

import { useState } from "react";

// The admin sign-in form. On success the server sets the session
// cookie and the browser loads the page the admin first asked for.
export default function LoginForm({ nextPath }: { nextPath: string }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (!password || signingIn) return;
    setSigningIn(true);
    setError("");

    try {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as {
          error?: string;
        } | null;
        setError(data?.error ?? "Sign-in failed. Try again.");
        setSigningIn(false);
        return;
      }
      // Full load, so the new cookie is sent and no signed-out
      // copy of the admin page is reused.
      window.location.assign(nextPath);
    } catch {
      setError("Sign-in failed. Check your connection and try again.");
      setSigningIn(false);
    }
  }

  return (
    <form onSubmit={signIn} className="mt-6">
      <label
        htmlFor="admin-password"
        className="text-sm font-medium text-zinc-700 dark:text-zinc-300"
      >
        Admin password
      </label>
      <input
        id="admin-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-zinc-500/50 dark:border-zinc-700 dark:bg-zinc-900"
      />
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={signingIn || password.length === 0}
        className="mt-4 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {signingIn ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
