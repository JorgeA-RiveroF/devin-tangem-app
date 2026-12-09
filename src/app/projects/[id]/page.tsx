"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ContributeForm } from "@/components/ContributeForm";
import { NeedProgressBar } from "@/components/NeedProgressBar";
import {
  ProjectStatusBadge,
  ProjectTypeBadge,
} from "@/components/StatusBadge";
import {
  apiClient,
  ApiClientError,
  formatDateRange,
  type ProjectDetailDto,
} from "@/lib/api-client";
import { TEST_IDS } from "@/lib/test-ids";

export default function ProjectDetailPage() {
  const params = useParams<{ id: string }>();
  const projectId = params.id;

  const [project, setProject] = useState<ProjectDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedNeedId, setSelectedNeedId] = useState<string | null>(null);

  const loadProject = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!options.silent) {
        setLoading(true);
      }
      setError(null);
      try {
        const data = await apiClient.getProject(projectId);
        setProject(data.project);
      } catch (err) {
        if (!options.silent) {
          if (err instanceof ApiClientError) {
            setError(err.message);
          } else {
            setError("Failed to load project details.");
          }
        }
      } finally {
        if (!options.silent) {
          setLoading(false);
        }
      }
    },
    [projectId],
  );

  useEffect(() => {
    void loadProject();
  }, [loadProject]);

  if (loading) {
    return (
      <div className="space-y-6" aria-busy="true" aria-label="Loading project">
        <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
        <div className="h-36 animate-pulse rounded-xl border border-slate-200 bg-white p-6" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4 lg:col-span-2">
            <div className="h-28 animate-pulse rounded-xl bg-white" />
            <div className="h-28 animate-pulse rounded-xl bg-white" />
          </div>
          <div className="h-96 animate-pulse rounded-xl bg-white" />
        </div>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-8 text-center"
      >
        <h1 className="text-lg font-semibold text-rose-900">
          {error ?? "Project not found"}
        </h1>
        <Link
          href="/projects"
          className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-600"
        >
          Back to project feed
        </Link>
      </div>
    );
  }

  const dateRange = formatDateRange(project.startsAt, project.endsAt);

  return (
    <div className="space-y-6">
      <nav aria-label="Breadcrumb">
        <Link
          href="/projects"
          className="text-sm font-medium text-indigo-600 hover:text-indigo-800"
        >
          ← Back to all projects
        </Link>
      </nav>

      <header className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <ProjectTypeBadge type={project.type} />
          <ProjectStatusBadge status={project.status} />
          <span className="text-sm font-medium text-slate-500">
            Hosted by <strong className="text-slate-800">{project.organization.name}</strong>
          </span>
        </div>

        <h1 className="mt-3 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {project.title}
        </h1>

        <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-slate-700">
          {project.description}
        </p>

        <dl className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Location
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {project.location}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Schedule
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {dateRange ?? "Flexible / TBD"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Community activity
            </dt>
            <dd className="mt-0.5 font-medium text-slate-900">
              {project.contributionCounts.FULFILLED} fulfilled ·{" "}
              {project.contributionCounts.ACCEPTED} accepted ·{" "}
              {project.contributionCounts.OFFERED} pending
            </dd>
          </div>
        </dl>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <section
          aria-labelledby="needs-heading"
          className="space-y-4 lg:col-span-2"
        >
          <div className="flex items-center justify-between">
            <h2
              id="needs-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Project Needs ({project.needs.length})
            </h2>
          </div>

          {project.needs.length === 0 ? (
            <div
              data-testid={TEST_IDS.projectDetail.noNeedsState}
              className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center"
            >
              <p className="text-sm font-medium text-slate-800">
                No specific needs listed yet — general contributions are welcome
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Use the contribution form to offer support directly to this
                project.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {project.needs.map((need) => (
                <NeedProgressBar
                  key={need.id}
                  need={need}
                  selected={selectedNeedId === need.id}
                  onSelectForContribution={(n) => setSelectedNeedId(n.id)}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <ContributeForm
            projectId={project.id}
            projectStatus={project.status}
            needs={project.needs}
            selectedNeedId={selectedNeedId}
            onSelectNeedId={setSelectedNeedId}
            onSuccess={() => void loadProject({ silent: true })}
          />
        </aside>
      </div>
    </div>
  );
}
