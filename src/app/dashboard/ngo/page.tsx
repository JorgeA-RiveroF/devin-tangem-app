"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ContributionStatusBadge,
  ContributionTypeBadge,
  ProjectStatusBadge,
  ProjectTypeBadge,
} from "@/components/StatusBadge";
import {
  apiClient,
  ApiClientError,
  CONTRIBUTION_TYPE_LABELS,
  formatNeedAmount,
  type ContributionStatus,
  type ContributionType,
  type MeDto,
  type OrganizationDto,
  type ProjectContributionForNgoDto,
  type ProjectStatus,
  type ProjectSummaryDto,
  type ProjectType,
} from "@/lib/api-client";
import { CONTRIBUTION_TYPES, PROJECT_TYPES } from "@/lib/schemas";
import { TEST_IDS } from "@/lib/test-ids";

interface DraftNeedRow {
  type: ContributionType;
  description: string;
  targetQuantity: string;
  targetAmountMajor: string;
  currency: string;
}

export default function NgoDashboardPage() {
  const [me, setMe] = useState<MeDto | null>(null);
  const [orgs, setOrgs] = useState<OrganizationDto[]>([]);
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(
    null,
  );
  const [contributions, setContributions] = useState<
    ProjectContributionForNgoDto[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [contribsLoading, setContribsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Create org form
  const [orgName, setOrgName] = useState("");
  const [orgSlug, setOrgSlug] = useState("");
  const [orgEmail, setOrgEmail] = useState("");
  const [orgDesc, setOrgDesc] = useState("");
  const [creatingOrg, setCreatingOrg] = useState(false);

  // Create project form
  const [projOrgId, setProjOrgId] = useState("");
  const [projType, setProjType] = useState<ProjectType>("EVENT");
  const [projStatus, setProjStatus] = useState<ProjectStatus>("PUBLISHED");
  const [projTitle, setProjTitle] = useState("");
  const [projDesc, setProjDesc] = useState("");
  const [projLocation, setProjLocation] = useState("");
  const [projStartsAt, setProjStartsAt] = useState("");
  const [projEndsAt, setProjEndsAt] = useState("");
  const [draftNeeds, setDraftNeeds] = useState<DraftNeedRow[]>([
    {
      type: "MONEY",
      description: "",
      targetQuantity: "10",
      targetAmountMajor: "1000",
      currency: "USD",
    },
  ]);
  const [creatingProject, setCreatingProject] = useState(false);

  // Quick add need form for selected project
  const [newNeedType, setNewNeedType] = useState<ContributionType>("SWAG");
  const [newNeedDesc, setNewNeedDesc] = useState("");
  const [newNeedQty, setNewNeedQty] = useState("20");
  const [newNeedAmount, setNewNeedAmount] = useState("500");
  const [newNeedCurrency, setNewNeedCurrency] = useState("USD");
  const [addingNeed, setAddingNeed] = useState(false);

  const [transitioningId, setTransitioningId] = useState<string | null>(null);
  const [updatingProjectId, setUpdatingProjectId] = useState<string | null>(
    null,
  );
  const contribReqRef = useRef(0);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const currentMe = await apiClient.getMe();
      setMe(currentMe);
      if (!currentMe || currentMe.user.role !== "NGO_ADMIN") {
        setLoading(false);
        return;
      }

      const [orgsRes, allProjectsRes] = await Promise.all([
        apiClient.listMyOrganizations(),
        apiClient.listProjects({ page: 1, limit: 50 }),
      ]);

      setOrgs(orgsRes.organizations);
      if (orgsRes.organizations[0] && !projOrgId) {
        setProjOrgId(orgsRes.organizations[0].id);
      }

      const orgIdSet = new Set(orgsRes.organizations.map((o) => o.id));
      const myProjects = allProjectsRes.items.filter((p) =>
        orgIdSet.has(p.organizationId),
      );
      setProjects(myProjects);
      setSelectedProjectId((prev) =>
        prev && myProjects.some((p) => p.id === prev)
          ? prev
          : (myProjects[0]?.id ?? null),
      );
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load NGO dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, [projOrgId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const loadContributions = useCallback(async (projectId: string | null) => {
    const reqId = ++contribReqRef.current;
    if (!projectId) {
      setContributions([]);
      setContribsLoading(false);
      return;
    }
    setContributions([]);
    setContribsLoading(true);
    setActionError(null);
    try {
      const res = await apiClient.listProjectContributions(projectId);
      if (contribReqRef.current !== reqId) return;
      setContributions(res.contributions);
    } catch (err) {
      if (contribReqRef.current !== reqId) return;
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Failed to load incoming contributions.",
      );
    } finally {
      if (contribReqRef.current === reqId) {
        setContribsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void loadContributions(selectedProjectId);
  }, [selectedProjectId, loadContributions]);

  async function handleCreateOrg(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setCreatingOrg(true);
    try {
      const res = await apiClient.createOrganization({
        name: orgName.trim(),
        slug: orgSlug.trim().toLowerCase(),
        contactEmail: orgEmail.trim(),
        description: orgDesc.trim(),
      });
      setOrgs((prev) => [...prev, res.organization]);
      setProjOrgId(res.organization.id);
      setOrgName("");
      setOrgSlug("");
      setOrgEmail("");
      setOrgDesc("");
      setActionSuccess(`Organization "${res.organization.name}" created.`);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not create organization.",
      );
    } finally {
      setCreatingOrg(false);
    }
  }

  async function handleCreateProject(event: FormEvent) {
    event.preventDefault();
    setActionError(null);
    setActionSuccess(null);
    setCreatingProject(true);
    try {
      const parsedNeeds = draftNeeds
        .filter((row) => row.description.trim().length > 0)
        .map((row) =>
          row.type === "MONEY"
            ? {
                type: "MONEY" as const,
                description: row.description.trim(),
                targetAmountCents: Math.round(
                  Number(row.targetAmountMajor) * 100,
                ),
                currency: row.currency.trim().toUpperCase(),
              }
            : {
                type: row.type,
                description: row.description.trim(),
                targetQuantity: Number(row.targetQuantity.trim()),
              },
        );

      const res = await apiClient.createProject({
        organizationId: projOrgId,
        type: projType,
        status: projStatus,
        title: projTitle.trim(),
        description: projDesc.trim(),
        location: projLocation.trim(),
        startsAt: projStartsAt
          ? new Date(projStartsAt).toISOString()
          : undefined,
        endsAt: projEndsAt ? new Date(projEndsAt).toISOString() : undefined,
        needs: parsedNeeds,
      });

      setProjects((prev) => [res.project, ...prev]);
      setSelectedProjectId(res.project.id);
      setProjTitle("");
      setProjDesc("");
      setProjLocation("");
      setProjStartsAt("");
      setProjEndsAt("");
      setDraftNeeds([]);
      setActionSuccess(`Project "${res.project.title}" created.`);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not create project.",
      );
    } finally {
      setCreatingProject(false);
    }
  }

  async function handleAddNeed(event: FormEvent) {
    event.preventDefault();
    if (!selectedProjectId) return;
    setActionError(null);
    setActionSuccess(null);
    setAddingNeed(true);
    try {
      const payload =
        newNeedType === "MONEY"
          ? {
              type: "MONEY" as const,
              description: newNeedDesc.trim(),
              targetAmountCents: Math.round(Number(newNeedAmount) * 100),
              currency: newNeedCurrency.trim().toUpperCase(),
            }
          : {
              type: newNeedType,
              description: newNeedDesc.trim(),
              targetQuantity: Number(newNeedQty.trim()),
            };
      const res = await apiClient.createNeed(selectedProjectId, payload);
      setProjects((prev) =>
        prev.map((p) =>
          p.id === selectedProjectId
            ? { ...p, needs: [...p.needs, res.need] }
            : p,
        ),
      );
      setNewNeedDesc("");
      setActionSuccess("Need added to project.");
    } catch (err) {
      setActionError(
        err instanceof ApiClientError ? err.message : "Could not add need.",
      );
    } finally {
      setAddingNeed(false);
    }
  }

  async function handleUpdateProjectStatus(
    projectId: string,
    status: ProjectStatus,
  ) {
    setActionError(null);
    setActionSuccess(null);
    setUpdatingProjectId(projectId);
    try {
      const res = await apiClient.updateProject(projectId, { status });
      setProjects((prev) =>
        prev.map((p) => (p.id === projectId ? res.project : p)),
      );
      setActionSuccess(`Project "${res.project.title}" marked as ${status}.`);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not update project status.",
      );
    } finally {
      setUpdatingProjectId(null);
    }
  }

  async function handleTransition(
    contributionId: string,
    status: ContributionStatus,
  ) {
    setActionError(null);
    setActionSuccess(null);
    setTransitioningId(contributionId);
    try {
      await apiClient.transitionContribution(contributionId, { status });
      await loadContributions(selectedProjectId);
      setActionSuccess(`Contribution marked as ${status}.`);
    } catch (err) {
      setActionError(
        err instanceof ApiClientError
          ? err.message
          : "Could not update contribution status.",
      );
    } finally {
      setTransitioningId(null);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading NGO dashboard">
        <div className="h-8 w-56 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="h-80 animate-pulse rounded-xl bg-white" />
          <div className="h-80 animate-pulse rounded-xl bg-white" />
        </div>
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
          onClick={() => void loadDashboard()}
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
          Please sign in with an NGO Admin account to access this dashboard.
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

  if (me.user.role !== "NGO_ADMIN") {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center"
      >
        <h1 className="text-lg font-semibold text-amber-900">
          NGO Admin access only
        </h1>
        <p className="mt-1 text-sm text-amber-800">
          You are signed in as <strong>{me.user.role}</strong>. View your offers
          in My Contributions instead.
        </p>
        <Link
          href="/dashboard/contributions"
          className="mt-4 inline-block rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-600"
        >
          Go to My Contributions
        </Link>
      </div>
    );
  }

  const selectedProject =
    projects.find((p) => p.id === selectedProjectId) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          NGO Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Publish projects and needs, and accept, reject, or fulfill incoming
          contributions.
        </p>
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

      {orgs.length === 0 ? (
        <section
          aria-labelledby="create-org-heading"
          className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h2
            id="create-org-heading"
            className="text-lg font-semibold text-slate-900"
          >
            Create your organization first
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Set up your NGO profile before publishing projects and events.
          </p>
          <form onSubmit={handleCreateOrg} className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="org-name"
                className="block text-sm font-medium text-slate-700"
              >
                Organization name
              </label>
              <input
                id="org-name"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="org-slug"
                  className="block text-sm font-medium text-slate-700"
                >
                  Slug (kebab-case)
                </label>
                <input
                  id="org-slug"
                  required
                  placeholder="code-for-good"
                  value={orgSlug}
                  onChange={(e) => setOrgSlug(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="org-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Contact email
                </label>
                <input
                  id="org-email"
                  type="email"
                  required
                  value={orgEmail}
                  onChange={(e) => setOrgEmail(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="org-desc"
                className="block text-sm font-medium text-slate-700"
              >
                Description
              </label>
              <textarea
                id="org-desc"
                rows={2}
                value={orgDesc}
                onChange={(e) => setOrgDesc(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={creatingOrg}
              className="rounded-md bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {creatingOrg ? "Creating…" : "Create organization"}
            </button>
          </form>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Projects & Incoming Contributions */}
          <div className="space-y-6 lg:col-span-7">
            <section
              aria-labelledby="ngo-projects-heading"
              data-testid={TEST_IDS.dashboard.ngoProjectsList}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex items-center justify-between">
                <h2
                  id="ngo-projects-heading"
                  className="text-lg font-semibold text-slate-900"
                >
                  Your Projects ({projects.length})
                </h2>
                <span className="text-xs font-medium text-slate-500">
                  {orgs.map((o) => o.name).join(", ")}
                </span>
              </div>

              {projects.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-slate-300 p-6 text-center">
                  <p className="text-sm font-medium text-slate-800">
                    No projects published yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Create your first project using the form on the right.
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-2">
                  {projects.map((project) => {
                    const isSelected = project.id === selectedProjectId;
                    return (
                      <div
                        key={project.id}
                        className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition ${
                          isSelected
                            ? "border-indigo-500 bg-indigo-50/40"
                            : "border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <ProjectTypeBadge type={project.type} />
                            <ProjectStatusBadge status={project.status} />
                            <span className="text-sm font-semibold text-slate-900">
                              {project.title}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {project.location} · {project.needs.length} need(s)
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={`/projects/${project.id}`}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Public page
                          </Link>
                          {project.status !== "PUBLISHED" ? (
                            <button
                              type="button"
                              disabled={updatingProjectId === project.id}
                              onClick={() =>
                                void handleUpdateProjectStatus(
                                  project.id,
                                  "PUBLISHED",
                                )
                              }
                              className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              Publish
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={updatingProjectId === project.id}
                              onClick={() =>
                                void handleUpdateProjectStatus(
                                  project.id,
                                  "CLOSED",
                                )
                              }
                              className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
                            >
                              Close
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedProjectId(project.id)}
                            className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                              isSelected
                                ? "bg-indigo-600 text-white"
                                : "bg-slate-900 text-white hover:bg-indigo-600"
                            }`}
                          >
                            {isSelected ? "Selected" : "Manage"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {selectedProject && (
              <>
                <section
                  aria-labelledby="incoming-contribs-heading"
                  data-testid={TEST_IDS.dashboard.ngoContributionsList}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2
                      id="incoming-contribs-heading"
                      className="text-lg font-semibold text-slate-900"
                    >
                      Incoming Contributions — {selectedProject.title}
                    </h2>
                    <span className="text-xs text-slate-500">
                      {contributions.length} total
                    </span>
                  </div>

                  {contribsLoading ? (
                    <div className="mt-4 space-y-2" aria-busy="true">
                      <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
                      <div className="h-20 animate-pulse rounded-lg bg-slate-100" />
                    </div>
                  ) : contributions.length === 0 ? (
                    <div className="mt-4 rounded-lg border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">
                      No contributions received yet for this project.
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {contributions.map((contrib) => {
                        const valueLabel =
                          contrib.type === "MONEY"
                            ? formatNeedAmount(
                                "MONEY",
                                contrib.amountCents ?? 0,
                                contrib.currency,
                              )
                            : formatNeedAmount(
                                contrib.type,
                                contrib.quantity ?? 0,
                                null,
                              );
                        const busy = transitioningId === contrib.id;

                        return (
                          <div
                            key={contrib.id}
                            className="rounded-lg border border-slate-200 p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <ContributionTypeBadge type={contrib.type} />
                                  <ContributionStatusBadge
                                    status={contrib.status}
                                  />
                                  <span className="text-sm font-semibold text-slate-900">
                                    {valueLabel}
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                  From{" "}
                                  <strong className="text-slate-900">
                                    {contrib.contributor.name}
                                  </strong>
                                  {contrib.contributor.companyName
                                    ? ` (${contrib.contributor.companyName})`
                                    : ""}{" "}
                                  · {contrib.contributor.role} ·{" "}
                                  <a
                                    href={`mailto:${contrib.contributor.email}`}
                                    className="font-medium text-indigo-600 underline"
                                  >
                                    {contrib.contributor.email}
                                  </a>
                                </p>
                                {contrib.notes && (
                                  <p className="text-xs text-slate-600">
                                    &ldquo;{contrib.notes}&rdquo;
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap gap-2">
                                {contrib.status === "OFFERED" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      data-testid={
                                        TEST_IDS.dashboard.acceptButton
                                      }
                                      onClick={() =>
                                        void handleTransition(
                                          contrib.id,
                                          "ACCEPTED",
                                        )
                                      }
                                      className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      data-testid={
                                        TEST_IDS.dashboard.rejectButton
                                      }
                                      onClick={() =>
                                        void handleTransition(
                                          contrib.id,
                                          "REJECTED",
                                        )
                                      }
                                      className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                                {contrib.status === "ACCEPTED" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    data-testid={
                                      TEST_IDS.dashboard.fulfillButton
                                    }
                                    onClick={() =>
                                      void handleTransition(
                                        contrib.id,
                                        "FULFILLED",
                                      )
                                    }
                                    className="rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                                  >
                                    Mark Fulfilled
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                <section
                  aria-labelledby="add-need-heading"
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <h2
                    id="add-need-heading"
                    className="text-base font-semibold text-slate-900"
                  >
                    Add Need to &ldquo;{selectedProject.title}&rdquo;
                  </h2>
                  <form
                    onSubmit={handleAddNeed}
                    className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4"
                  >
                    <div>
                      <label
                        htmlFor="add-need-type"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Type
                      </label>
                      <select
                        id="add-need-type"
                        value={newNeedType}
                        onChange={(e) =>
                          setNewNeedType(e.target.value as ContributionType)
                        }
                        className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm"
                      >
                        {CONTRIBUTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {CONTRIBUTION_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label
                        htmlFor="add-need-desc"
                        className="block text-xs font-medium text-slate-600"
                      >
                        Description
                      </label>
                      <input
                        id="add-need-desc"
                        required
                        placeholder="e.g. T-shirts for attendees"
                        value={newNeedDesc}
                        onChange={(e) => setNewNeedDesc(e.target.value)}
                        className="mt-1 block w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
                      />
                    </div>
                    {newNeedType === "MONEY" ? (
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label
                            htmlFor="add-need-amt"
                            className="block text-xs font-medium text-slate-600"
                          >
                            Amount
                          </label>
                          <input
                            id="add-need-amt"
                            type="number"
                            min="1"
                            step="0.01"
                            required
                            value={newNeedAmount}
                            onChange={(e) => setNewNeedAmount(e.target.value)}
                            className="mt-1 block w-full rounded-md border border-slate-300 px-2 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="add-need-cur"
                            className="block text-xs font-medium text-slate-600"
                          >
                            Currency
                          </label>
                          <input
                            id="add-need-cur"
                            maxLength={3}
                            required
                            value={newNeedCurrency}
                            onChange={(e) =>
                              setNewNeedCurrency(e.target.value.toUpperCase())
                            }
                            className="mt-1 block w-full rounded-md border border-slate-300 px-2 py-2 text-sm uppercase"
                          />
                        </div>
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="add-need-qty"
                          className="block text-xs font-medium text-slate-600"
                        >
                          Target qty
                        </label>
                        <input
                          id="add-need-qty"
                          type="number"
                          min="1"
                          step="1"
                          required
                          value={newNeedQty}
                          onChange={(e) => setNewNeedQty(e.target.value)}
                          className="mt-1 block w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
                        />
                      </div>
                    )}
                    <div className="sm:col-span-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={addingNeed}
                        className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-600 disabled:opacity-60"
                      >
                        {addingNeed ? "Adding…" : "Add need"}
                      </button>
                    </div>
                  </form>
                </section>
              </>
            )}
          </div>

          {/* Right: Create Project Form */}
          <section
            aria-labelledby="create-project-heading"
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-5 lg:self-start"
          >
            <h2
              id="create-project-heading"
              className="text-lg font-semibold text-slate-900"
            >
              Publish New Project / Event
            </h2>

            <form onSubmit={handleCreateProject} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="proj-org"
                  className="block text-xs font-medium text-slate-700"
                >
                  Organization
                </label>
                <select
                  id="proj-org"
                  value={projOrgId}
                  onChange={(e) => setProjOrgId(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {orgs.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="proj-type"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Type
                  </label>
                  <select
                    id="proj-type"
                    value={projType}
                    onChange={(e) => setProjType(e.target.value as ProjectType)}
                    className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {PROJECT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="proj-status"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Status
                  </label>
                  <select
                    id="proj-status"
                    value={projStatus}
                    onChange={(e) =>
                      setProjStatus(e.target.value as ProjectStatus)
                    }
                    className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="PUBLISHED">PUBLISHED</option>
                    <option value="DRAFT">DRAFT</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="proj-title"
                  className="block text-xs font-medium text-slate-700"
                >
                  Title
                </label>
                <input
                  id="proj-title"
                  required
                  minLength={3}
                  placeholder="e.g. Community Tech Workshop"
                  value={projTitle}
                  onChange={(e) => setProjTitle(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="proj-location"
                  className="block text-xs font-medium text-slate-700"
                >
                  Location
                </label>
                <input
                  id="proj-location"
                  required
                  placeholder="e.g. Mexico City, MX or Remote"
                  value={projLocation}
                  onChange={(e) => setProjLocation(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="proj-starts-at"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Starts at (optional)
                  </label>
                  <input
                    id="proj-starts-at"
                    type="datetime-local"
                    value={projStartsAt}
                    onChange={(e) => setProjStartsAt(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="proj-ends-at"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Ends at (optional)
                  </label>
                  <input
                    id="proj-ends-at"
                    type="datetime-local"
                    value={projEndsAt}
                    onChange={(e) => setProjEndsAt(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="proj-desc"
                  className="block text-xs font-medium text-slate-700"
                >
                  Description
                </label>
                <textarea
                  id="proj-desc"
                  rows={3}
                  required
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Initial Needs ({draftNeeds.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraftNeeds((prev) => [
                        ...prev,
                        {
                          type: "SWAG",
                          description: "",
                          targetQuantity: "25",
                          targetAmountMajor: "500",
                          currency: "USD",
                        },
                      ])
                    }
                    className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                  >
                    + Add need row
                  </button>
                </div>

                {draftNeeds.map((row, idx) => (
                  <div
                    key={idx}
                    className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <select
                        aria-label={`Need ${idx + 1} type`}
                        value={row.type}
                        onChange={(e) => {
                          const next = [...draftNeeds];
                          next[idx] = {
                            ...row,
                            type: e.target.value as ContributionType,
                          };
                          setDraftNeeds(next);
                        }}
                        className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                      >
                        {CONTRIBUTION_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {CONTRIBUTION_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setDraftNeeds((prev) =>
                            prev.filter((_, i) => i !== idx),
                          )
                        }
                        className="text-xs text-rose-600 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                    <input
                      aria-label={`Need ${idx + 1} description`}
                      placeholder="Need description"
                      value={row.description}
                      onChange={(e) => {
                        const next = [...draftNeeds];
                        next[idx] = { ...row, description: e.target.value };
                        setDraftNeeds(next);
                      }}
                      className="block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                    />
                    {row.type === "MONEY" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          aria-label={`Need ${idx + 1} amount`}
                          type="number"
                          min="1"
                          step="0.01"
                          placeholder="Amount"
                          value={row.targetAmountMajor}
                          onChange={(e) => {
                            const next = [...draftNeeds];
                            next[idx] = {
                              ...row,
                              targetAmountMajor: e.target.value,
                            };
                            setDraftNeeds(next);
                          }}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                          aria-label={`Need ${idx + 1} currency`}
                          maxLength={3}
                          placeholder="USD"
                          value={row.currency}
                          onChange={(e) => {
                            const next = [...draftNeeds];
                            next[idx] = {
                              ...row,
                              currency: e.target.value.toUpperCase(),
                            };
                            setDraftNeeds(next);
                          }}
                          className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs uppercase"
                        />
                      </div>
                    ) : (
                      <input
                        aria-label={`Need ${idx + 1} quantity`}
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Target quantity"
                        value={row.targetQuantity}
                        onChange={(e) => {
                          const next = [...draftNeeds];
                          next[idx] = {
                            ...row,
                            targetQuantity: e.target.value,
                          };
                          setDraftNeeds(next);
                        }}
                        className="block w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}
                  </div>
                ))}
              </div>

              <button
                type="submit"
                disabled={creatingProject}
                className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-60"
              >
                {creatingProject ? "Publishing…" : "Publish project"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
