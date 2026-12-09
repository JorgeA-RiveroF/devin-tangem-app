import type {
  ContributionStatus,
  ContributionType,
  ProjectStatus,
  ProjectType,
} from "@/lib/api-client";
import { CONTRIBUTION_TYPE_LABELS } from "@/lib/api-client";

const CONTRIBUTION_STATUS_STYLES: Record<ContributionStatus, string> = {
  OFFERED: "bg-amber-50 text-amber-800 ring-amber-200",
  ACCEPTED: "bg-sky-50 text-sky-800 ring-sky-200",
  FULFILLED: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  REJECTED: "bg-rose-50 text-rose-800 ring-rose-200",
  CANCELLED: "bg-slate-100 text-slate-600 ring-slate-200",
};

const PROJECT_STATUS_STYLES: Record<ProjectStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-700 ring-slate-200",
  PUBLISHED: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  CLOSED: "bg-rose-50 text-rose-800 ring-rose-200",
};

const PROJECT_TYPE_STYLES: Record<ProjectType, string> = {
  EVENT: "bg-violet-50 text-violet-800 ring-violet-200",
  PROJECT: "bg-indigo-50 text-indigo-800 ring-indigo-200",
};

export function ContributionStatusBadge({
  status,
}: {
  status: ContributionStatus;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${CONTRIBUTION_STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${PROJECT_STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function ProjectTypeBadge({ type }: { type: ProjectType }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${PROJECT_TYPE_STYLES[type]}`}
    >
      {type}
    </span>
  );
}

export function ContributionTypeBadge({ type }: { type: ContributionType }) {
  return (
    <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
      {CONTRIBUTION_TYPE_LABELS[type]}
    </span>
  );
}
