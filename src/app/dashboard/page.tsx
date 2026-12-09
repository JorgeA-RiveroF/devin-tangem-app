"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { apiClient } from "@/lib/api-client";

export default function DashboardRedirectPage() {
  const router = useRouter();

  useEffect(() => {
    apiClient
      .getMe()
      .then((me) => {
        if (!me) {
          router.replace("/login");
          return;
        }
        router.replace(
          me.user.role === "NGO_ADMIN"
            ? "/dashboard/ngo"
            : "/dashboard/contributions",
        );
      })
      .catch(() => {
        router.replace("/login");
      });
  }, [router]);

  return (
    <div
      aria-busy="true"
      className="flex min-h-[40vh] items-center justify-center text-sm text-slate-600"
    >
      Loading your dashboard…
    </div>
  );
}
