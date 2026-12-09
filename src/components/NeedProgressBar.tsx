import {
  formatNeedAmount,
  type NeedDto,
} from "@/lib/api-client";
import { TEST_IDS } from "@/lib/test-ids";
import { ContributionTypeBadge } from "./StatusBadge";

interface NeedProgressBarProps {
  need: NeedDto;
  onSelectForContribution?: (need: NeedDto) => void;
  selected?: boolean;
}

export function NeedProgressBar({
  need,
  onSelectForContribution,
  selected = false,
}: NeedProgressBarProps) {
  const { progress } = need;

  return (
    <div
      data-testid={TEST_IDS.projectDetail.needCard}
      className={`rounded-xl border p-4 transition ${
        selected
          ? "border-indigo-500 bg-indigo-50/40 ring-1 ring-indigo-500"
          : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <ContributionTypeBadge type={need.type} />
            {progress.isCovered && (
              <span
                data-testid={TEST_IDS.projectDetail.needCoveredBadge}
                className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200"
              >
                Covered
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-slate-900">
            {need.description}
          </p>
        </div>

        <p className="text-sm font-semibold text-slate-900">
          {progress.percentCovered}%
        </p>
      </div>

      <div className="mt-3">
        <div
          data-testid={TEST_IDS.projectDetail.needProgress}
          role="progressbar"
          aria-label={`Progress for ${need.description}`}
          aria-valuenow={progress.percentCovered}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className={`h-full rounded-full transition-all ${
              progress.isCovered ? "bg-emerald-500" : "bg-indigo-600"
            }`}
            style={{ width: `${progress.percentCovered}%` }}
          />
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Committed:{" "}
            <strong className="text-slate-900">
              {formatNeedAmount(need.type, progress.committed, need.currency)}
            </strong>{" "}
            / {formatNeedAmount(need.type, progress.target, need.currency)}
          </span>
          <span>
            Remaining:{" "}
            <strong className="text-slate-900">
              {formatNeedAmount(need.type, progress.remaining, need.currency)}
            </strong>
          </span>
        </div>
      </div>

      {onSelectForContribution && (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            disabled={progress.isCovered}
            onClick={() => onSelectForContribution(need)}
            className="rounded-md border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            {progress.isCovered
              ? "Need covered"
              : selected
                ? "Selected in form"
                : "Contribute to this need"}
          </button>
        </div>
      )}
    </div>
  );
}
