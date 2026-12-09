"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ContributionTypeBadge,
  ProjectTypeBadge,
} from "@/components/StatusBadge";
import {
  apiClient,
  ApiClientError,
  CONTRIBUTION_TYPE_LABELS,
  formatDateRange,
  formatNeedAmount,
  type ContributionType,
  type ProjectSummaryDto,
  type ProjectType,
} from "@/lib/api-client";
import { CONTRIBUTION_TYPES, PROJECT_TYPES } from "@/lib/schemas";
import { TEST_IDS } from "@/lib/test-ids";

const PAGE_SIZE = 20;

export default function ProjectsFeedPage() {
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [typeFilter, setTypeFilter] = useState<ProjectType | "">("");
  const [contributionTypeFilter, setContributionTypeFilter] = useState<
    ContributionType | ""
  >("");
  const [searchQuery, setSearchQuery] = useState("");

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiClient.listProjects({
        type: typeFilter || undefined,
        contributionType: contributionTypeFilter || undefined,
        q: searchQuery.trim() || undefined,
        page,
        limit: PAGE_SIZE,
      });
      setProjects(data.items);
      setTotal(data.total);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Failed to load projects. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }, [typeFilter, contributionTypeFilter, searchQuery, page]);

  useEffect(() => {
    void fetchProjects();
  }, [fetchProjects]);

  function resetFilters() {
    setTypeFilter("");
    setContributionTypeFilter("");
    setSearchQuery("");
    setPage(1);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const hasFilters = Boolean(
    typeFilter || contributionTypeFilter || searchQuery.trim(),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Community Projects &amp; Events
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse verified NGO initiatives and offer pledges, swag, speakers,
            venues, in-kind goods, or tutoring.
          </p>
        </div>
        {!loading && !error && (
          <p className="text-sm text-slate-500">
            Showing <strong className="text-slate-900">{projects.length}</strong>{" "}
            of <strong className="text-slate-900">{total}</strong> published
          </p>
        )}
      </div>

      <section
        aria-label="Filter projects"
        className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div className="sm:col-span-2">
            <label
              htmlFor="feed-search"
              className="block text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              Search
            </label>
            <input
              id="feed-search"
              data-testid={TEST_IDS.feed.searchInput}
              type="search"
              placeholder="Search by title, description, or location…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div>
            <label
              htmlFor="feed-type"
              className="block text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              Project type
            </label>
            <select
              id="feed-type"
              data-testid={TEST_IDS.feed.typeFilter}
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as ProjectType | "");
                setPage(1);
              }}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All types</option>
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="feed-need-type"
              className="block text-xs font-medium uppercase tracking-wide text-slate-500"
            >
              Need category
            </label>
            <select
              id="feed-need-type"
              data-testid={TEST_IDS.feed.contributionTypeFilter}
              value={contributionTypeFilter}
              onChange={(e) => {
                setContributionTypeFilter(
                  e.target.value as ContributionType | "",
                );
                setPage(1);
              }}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">All needs</option>
              {CONTRIBUTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CONTRIBUTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {hasFilters && (
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={resetFilters}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
            >
              Reset filters
            </button>
          </div>
        )}
      </section>

      {error ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center"
        >
          <p className="text-sm font-medium text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => void fetchProjects()}
            className="mt-3 rounded-md bg-rose-600 px-4 py-2 text-sm font-medium text-white hover:bg-rose-700"
          >
            Try again
          </button>
        </div>
      ) : loading ? (
        <div
          aria-busy="true"
          aria-label="Loading projects"
          className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
        >
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white p-5"
            >
              <div className="h-5 w-20 rounded-full bg-slate-200" />
              <div className="mt-3 h-6 w-3/4 rounded bg-slate-200" />
              <div className="mt-2 h-14 w-full rounded bg-slate-100" />
              <div className="mt-6 h-3 w-full rounded-full bg-slate-100" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div
          data-testid={TEST_IDS.feed.emptyState}
          className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center"
        >
          <p className="text-base font-semibold text-slate-900">
            No projects found
          </p>
          <p className="mt-1 text-sm text-slate-600">
            {hasFilters
              ? "Try adjusting or clearing your search filters."
              : "Check back soon for upcoming community projects and events."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-md bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Reset filters
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => {
            const dateRange = formatDateRange(project.startsAt, project.endsAt);
            return (
              <article
                key={project.id}
                data-testid={TEST_IDS.feed.projectCard}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <ProjectTypeBadge type={project.type} />
                    <span className="truncate text-xs font-medium text-slate-500">
                      {project.organization.name}
                    </span>
                  </div>

                  <h2 className="mt-3 text-lg font-semibold text-slate-900">
                    <Link
                      href={`/projects/${project.id}`}
                      className="hover:text-indigo-600 focus:outline-none focus-visible:underline"
                    >
                      {project.title}
                    </Link>
                  </h2>

                  <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                    {project.description}
                  </p>

                  <div className="mt-3 space-y-1 text-xs text-slate-500">
                    <p>Location: {project.location}</p>
                    {dateRange && <p>Dates: {dateRange}</p>}
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3">
                    {project.needs.length === 0 ? (
                      <p className="text-xs italic text-slate-500">
                        Open for general contributions
                      </p>
                    ) : (
                      project.needs.slice(0, 3).map((need) => (
                        <div key={need.id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <ContributionTypeBadge type={need.type} />
                            <span className="font-medium text-slate-700">
                              {formatNeedAmount(
                                need.type,
                                need.progress.committed,
                                need.currency,
                              )}{" "}
                              /{" "}
                              {formatNeedAmount(
                                need.type,
                                need.progress.target,
                                need.currency,
                              )}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={`h-full rounded-full ${
                                need.progress.isCovered
                                  ? "bg-emerald-500"
                                  : "bg-indigo-600"
                              }`}
                              style={{
                                width: `${need.progress.percentCovered}%`,
                              }}
                            />
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="mt-5 pt-2">
                  <Link
                    href={`/projects/${project.id}`}
                    className="inline-flex w-full items-center justify-center rounded-md bg-slate-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                  >
                    View details &amp; contribute
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {!loading && !error && totalPages > 1 && (
        <nav
          aria-label="Project feed pagination"
          className="flex items-center justify-between border-t border-slate-200 pt-4"
        >
          <p className="text-sm text-slate-600">
            Page <strong className="text-slate-900">{page}</strong> of{" "}
            <strong className="text-slate-900">{totalPages}</strong>
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
