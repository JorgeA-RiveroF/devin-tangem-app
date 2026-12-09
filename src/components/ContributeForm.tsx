"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import {
  apiClient,
  ApiClientError,
  CONTRIBUTION_TYPE_LABELS,
  CONTRIBUTION_UNIT_LABELS,
  formatNeedAmount,
  type ContributionType,
  type MeDto,
  type NeedDto,
  type ProjectStatus,
} from "@/lib/api-client";
import { CONTRIBUTION_TYPES } from "@/lib/schemas";
import { TEST_IDS } from "@/lib/test-ids";

interface ContributeFormProps {
  projectId: string;
  projectStatus: ProjectStatus;
  needs: NeedDto[];
  selectedNeedId: string | null;
  onSelectNeedId: (needId: string | null) => void;
  onSuccess: () => void;
}

const NOTES_PLACEHOLDERS: Record<ContributionType, string> = {
  MONEY: "Optional note for the NGO (e.g., preferred contact window)",
  SWAG: "Describe items, sizes, branding, and delivery timeline",
  SPEAKER: "Share speaker name, topic, and availability",
  IN_KIND: "Describe the donated goods, condition, and pickup/delivery details",
  VENUE: "Share venue name, capacity, location, and available dates",
  CLASSES_TUTORING: "Describe workshop topic, skill level, and schedule",
};

export function ContributeForm({
  projectId,
  projectStatus,
  needs,
  selectedNeedId,
  onSelectNeedId,
  onSuccess,
}: ContributeFormProps) {
  const [me, setMe] = useState<MeDto | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const selectedNeed = needs.find((n) => n.id === selectedNeedId) ?? null;

  const [type, setType] = useState<ContributionType>(
    selectedNeed?.type ?? "MONEY",
  );
  const [amountMajor, setAmountMajor] = useState("");
  const [currency, setCurrency] = useState(selectedNeed?.currency ?? "USD");
  const [quantity, setQuantity] = useState("1");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiClient
      .getMe()
      .then((data) => {
        if (active) {
          setMe(data);
          setAuthLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setMe(null);
          setAuthLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedNeed) {
      setType(selectedNeed.type);
      if (selectedNeed.currency) {
        setCurrency(selectedNeed.currency);
      }
    }
  }, [selectedNeed]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setSubmitting(true);

    try {
      if (type === "MONEY") {
        const numericAmount = Number(amountMajor);
        const amountCents = Math.round(numericAmount * 100);
        if (!Number.isFinite(numericAmount) || amountCents <= 0) {
          setError("Please enter a valid positive pledge amount.");
          setSubmitting(false);
          return;
        }
        await apiClient.createContribution(projectId, {
          needId: selectedNeed ? selectedNeed.id : null,
          type: "MONEY",
          amountCents,
          currency: currency.trim().toUpperCase(),
          notes: notes.trim(),
        });
      } else {
        const parsedQty = Number.parseInt(quantity, 10);
        if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
          setError("Please enter a valid positive whole-number quantity.");
          setSubmitting(false);
          return;
        }
        await apiClient.createContribution(projectId, {
          needId: selectedNeed ? selectedNeed.id : null,
          type,
          quantity: parsedQty,
          notes: notes.trim(),
        });
      }

      setAmountMajor("");
      setQuantity("1");
      setNotes("");
      setSuccessMessage(
        "Your contribution offer has been submitted! You can track or cancel it in My Contributions.",
      );
      onSuccess();
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError("Could not submit your contribution. Please try again.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  const openNeeds = needs.filter((n) => !n.progress.isCovered);

  return (
    <section
      aria-labelledby="contribute-heading"
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <h2
        id="contribute-heading"
        className="text-lg font-semibold text-slate-900"
      >
        I want to contribute
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Offer support to a specific need or to the project in general.
      </p>

      {projectStatus !== "PUBLISHED" ? (
        <div
          role="status"
          className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600"
        >
          This project is currently <strong>{projectStatus}</strong> and is not
          accepting new contributions.
        </div>
      ) : authLoading ? (
        <div className="mt-4 space-y-3" aria-busy="true">
          <div className="h-10 animate-pulse rounded-md bg-slate-100" />
          <div className="h-10 animate-pulse rounded-md bg-slate-100" />
          <div className="h-20 animate-pulse rounded-md bg-slate-100" />
        </div>
      ) : !me ? (
        <div className="mt-4 rounded-lg border border-indigo-100 bg-indigo-50/60 p-4">
          <p className="text-sm text-slate-700">
            Sign in as a <strong>Sponsor</strong> or <strong>Donor</strong> to
            offer a contribution.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              href="/login"
              className="rounded-md bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Create account
            </Link>
          </div>
        </div>
      ) : me.user.role === "NGO_ADMIN" ? (
        <div
          role="status"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
        >
          You are signed in as an <strong>NGO Admin</strong>. Switch to a
          Sponsor or Donor account to submit contributions, or manage offers in{" "}
          <Link href="/dashboard/ngo" className="font-semibold underline">
            NGO Dashboard
          </Link>
          .
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="contrib-target"
              className="block text-sm font-medium text-slate-700"
            >
              Target
            </label>
            <select
              id="contrib-target"
              value={selectedNeedId ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                onSelectNeedId(val ? val : null);
              }}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              <option value="">General project contribution</option>
              {openNeeds.map((need) => (
                <option key={need.id} value={need.id}>
                  {CONTRIBUTION_TYPE_LABELS[need.type]}: {need.description} (
                  {formatNeedAmount(
                    need.type,
                    need.progress.remaining,
                    need.currency,
                  )}{" "}
                  remaining)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="contrib-type"
              className="block text-sm font-medium text-slate-700"
            >
              Contribution type
            </label>
            <select
              id="contrib-type"
              value={type}
              disabled={selectedNeed !== null}
              onChange={(e) => setType(e.target.value as ContributionType)}
              className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            >
              {CONTRIBUTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {CONTRIBUTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>

          {type === "MONEY" ? (
            <>
              <div
                data-testid={TEST_IDS.projectDetail.moneyPledgeNotice}
                role="note"
                className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm font-medium text-amber-900"
              >
                Donation pledge; the NGO will contact you.
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="contrib-amount"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Pledge amount
                  </label>
                  <input
                    id="contrib-amount"
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    placeholder="e.g. 250.00"
                    value={amountMajor}
                    onChange={(e) => setAmountMajor(e.target.value)}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label
                    htmlFor="contrib-currency"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Currency
                  </label>
                  <input
                    id="contrib-currency"
                    type="text"
                    maxLength={3}
                    required
                    disabled={selectedNeed !== null}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm uppercase text-slate-900 shadow-sm disabled:bg-slate-100 disabled:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              </div>
            </>
          ) : (
            <div>
              <label
                htmlFor="contrib-quantity"
                className="block text-sm font-medium text-slate-700"
              >
                Quantity ({CONTRIBUTION_UNIT_LABELS[type]})
              </label>
              <input
                id="contrib-quantity"
                type="number"
                min="1"
                step="1"
                max={selectedNeed ? selectedNeed.progress.remaining : undefined}
                required
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="contrib-notes"
              className="block text-sm font-medium text-slate-700"
            >
              Details / Notes
            </label>
            <textarea
              id="contrib-notes"
              rows={3}
              placeholder={NOTES_PLACEHOLDERS[type]}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
            >
              {error}
            </div>
          )}

          {successMessage && (
            <div
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
            >
              {successMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            data-testid={TEST_IDS.projectDetail.offerButton}
            className="w-full rounded-md bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
          >
            {submitting ? "Submitting offer…" : "Submit contribution offer"}
          </button>
        </form>
      )}
    </section>
  );
}
