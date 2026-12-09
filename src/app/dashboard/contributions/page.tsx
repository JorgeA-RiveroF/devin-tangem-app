"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ContributionStatusBadge,
  ContributionTypeBadge,
} from "@/components/StatusBadge";
import {
  apiClient,
  ApiClientError,
  formatNeedAmount,
  type ContributionStatus,
  type MeDto,
  type MyContributionDto,
} from "@/lib/api-client";
import { CONTRIBUTION_STATUSES } from "@/lib/schemas";
import { TEST_IDS } from "@/lib/test-ids";

export default function MyContributionsDashboardPage() {
  const [me, setMe] = useState<MeDto | null>(null);
  const [contributions, setContributions] = useState<MyContributionDto[]>([]);
  const [statusFilter, setStatusFilter] = useState<ContributionStatus | "">("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  // Sponsor profile editor state
  const [companyName, setCompanyName] = useState("");
  const [website, setWebsite] = useState("");
  const [description, setDescription] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const currentMe = await apiClient.getMe();
      setMe(currentMe);
      if (
        !currentMe ||
        (currentMe.user.role !== "SPONSOR" && currentMe.user.role !== "DONOR")
      ) {
        setLoading(false);
        return;
      }

      if (currentMe.sponsorProfile) {
        setCompanyName(currentMe.sponsorProfile.companyName);
        setWebsite(currentMe.sponsorProfile.website ?? "");
        setDescription(currentMe.sponsorProfile.description);
      }

      const res = await apiClient.listMyContributions({
        status: statusFilter || undefined,
      });
      setContributions(res.contributions);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load your contributions.",
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleSaveSponsorProfile(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setSavingProfile(true);
    try {
      await apiClient.upsertSponsorProfile({
        companyName: companyName.trim(),
        website: website.trim() || undefined,
        description: description.trim(),
      });
      setActionSuccess("Sponsor profile saved.");
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not save sponsor profile.",
      );
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCancel(contributionId: string) {
    setActionError(null);
    setActionSuccess(null);
    setCancellingId(contributionId);
    try {
      await apiClient.transitionContribution(contributionId, {
        status: "CANCELLED",
      });
      await loadData();
      setActionSuccess("Contribution cancelled.");
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not cancel contribution.",
      );
    } finally {
      setCancellingId(null);
    }
  }

  if (loading) {
    return (
      <div
        className="space-y-4"
        aria-busy="true"
        aria-label="Loading contributions"
      >
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="h-40 animate-pulse rounded-xl bg-white" />
        <div className="h-40 animate-pulse rounded-xl bg-white" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center"
      >
        <p className="text-sm font-medium text-rose-800">{error}</p>
        <button
          type="button"
          onClick={() => void loadData()}
          className="mt-3 rounded-md bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!me) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-lg font-semibold text-slate-900">
          Sign in required
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Sign in as a Sponsor or Donor to view and manage your contributions.
        </p>
        <Link
          href="/login"
          className="mt-4 inline-block rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
        >
          Sign in
        </Link>
      </div>
    );
  }

  if (me.user.role === "NGO_ADMIN") {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center"
      >
        <h1 className="text-lg font-semibold text-amber-900">
          Sponsor &amp; Donor view
        </h1>
        <p className="mt-1 text-sm text-amber-800">
          You are signed in as an <strong>NGO Admin</strong>. Manage your
          organization&apos;s projects in the NGO Dashboard.
        </p>
        <Link
          href="/dashboard/ngo"
          className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-600"
        >
          Go to NGO Dashboard
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            My Contributions
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Track the status of your pledges and offers across community
            projects.
          </p>
        </div>

        <Link
          href="/projects"
          className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          Browse projects
        </Link>
      </div>

      {actionError && (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {actionSuccess}
        </div>
      )}

      {me.user.role === "SPONSOR" && (
        <section
          aria-labelledby="sponsor-profile-heading"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2
            id="sponsor-profile-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Company Sponsor Profile
          </h2>
          <form
            onSubmit={handleSaveSponsorProfile}
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2"
          >
            <div>
              <label
                htmlFor="sp-company"
                className="block text-xs font-medium text-slate-700"
              >
                Company name
              </label>
              <input
                id="sp-company"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="sp-website"
                className="block text-xs font-medium text-slate-700"
              >
                Website (optional)
              </label>
              <input
                id="sp-website"
                type="url"
                placeholder="https://company.com"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label
                htmlFor="sp-desc"
                className="block text-xs font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="sp-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600 disabled:opacity-60"
              >
                {savingProfile ? "Saving…" : "Save sponsor profile"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section
        aria-labelledby="my-contribs-heading"
        data-testid={TEST_IDS.dashboard.myContributionsList}
        className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2
            id="my-contribs-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Your Offers ({contributions.length})
          </h2>

          <div className="flex items-center gap-2">
            <label
              htmlFor="my-status-filter"
              className="text-xs font-medium text-slate-600"
            >
              Status
            </label>
            <select
              id="my-status-filter"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as ContributionStatus | "")
              }
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
            >
              <option value="">All statuses</option>
              {CONTRIBUTION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
        </div>

        {contributions.length === 0 ? (
          <div className="mt-5 rounded-lg border border-dashed border-slate-300 p-8 text-center">
            <p className="text-sm font-semibold text-slate-900">
              You haven&apos;t offered any contributions yet
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Explore published NGO projects and offer a pledge or resource.
            </p>
            <Link
              href="/projects"
              className="mt-4 inline-block rounded-md bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
            >
              Explore projects
            </Link>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            {contributions.map((contrib) => {
              const canCancel =
                contrib.status === "OFFERED" || contrib.status === "ACCEPTED";
              const valueLabel =
                contrib.type === "MONEY"
                  ? formatNeedAmount(
                      "MONEY",
                      contrib.amountCents ?? 0,
                      contrib.currency,
                    )
                  : formatNeedAmount(contrib.type, contrib.quantity ?? 0, null);

              return (
                <div
                  key={contrib.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 p-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <ContributionTypeBadge type={contrib.type} />
                      <ContributionStatusBadge status={contrib.status} />
                      <span className="text-sm font-semibold text-slate-900">
                        {valueLabel}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-800">
                      <Link
                        href={`/projects/${contrib.projectId}`}
                        className="hover:text-indigo-600 hover:underline"
                      >
                        {contrib.projectTitle}
                      </Link>
                    </p>
                    <p className="text-xs text-slate-500">
                      {contrib.needDescription
                        ? `Need: ${contrib.needDescription}`
                        : "General project contribution"}
                    </p>
                    {contrib.notes && (
                      <p className="text-xs text-slate-600">
                        &ldquo;{contrib.notes}&rdquo;
                      </p>
                    )}
                  </div>

                  {canCancel && (
                    <button
                      type="button"
                      disabled={cancellingId === contrib.id}
                      data-testid={TEST_IDS.dashboard.cancelButton}
                      onClick={() => void handleCancel(contrib.id)}
                      className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                    >
                      {cancellingId === contrib.id ? "Cancelling…" : "Cancel"}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
