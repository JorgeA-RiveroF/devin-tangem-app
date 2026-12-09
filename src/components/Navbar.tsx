"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiClient, type MeDto } from "@/lib/api-client";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<MeDto | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient
      .getMe()
      .then((data) => {
        if (active) {
          setMe(data);
          setLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setMe(null);
          setLoaded(true);
        }
      });
    return () => {
      active = false;
    };
  }, [pathname]);

  async function handleSignOut() {
    await apiClient.signOut();
    setMe(null);
    router.push("/projects");
    router.refresh();
  }

  const dashboardHref =
    me?.user.role === "NGO_ADMIN"
      ? "/dashboard/ngo"
      : "/dashboard/contributions";

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
      <nav
        aria-label="Primary navigation"
        className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6"
      >
        <div className="flex items-center gap-6">
          <Link
            href="/projects"
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded"
          >
            <span
              aria-hidden="true"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white"
            >
              SF
            </span>
            <span>shien-friends</span>
          </Link>

          <div className="flex items-center gap-1 sm:gap-2">
            <Link
              href="/projects"
              className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                pathname.startsWith("/projects")
                  ? "bg-indigo-50 text-indigo-700"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              Projects
            </Link>

            {me && (
              <Link
                href={dashboardHref}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  pathname.startsWith("/dashboard")
                    ? "bg-indigo-50 text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                {me.user.role === "NGO_ADMIN"
                  ? "NGO Dashboard"
                  : "My Contributions"}
              </Link>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3">
          {!loaded ? (
            <div
              aria-hidden="true"
              className="h-8 w-28 animate-pulse rounded-md bg-slate-200"
            />
          ) : me ? (
            <div className="flex items-center gap-3">
              <div className="hidden text-right sm:block">
                <p className="text-sm font-medium text-slate-900 leading-tight">
                  {me.user.name}
                </p>
                <p className="text-xs text-slate-500">{me.user.role}</p>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
              >
                Sign out
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="rounded-md px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="rounded-md bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white shadow-sm hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                Register
              </Link>
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
