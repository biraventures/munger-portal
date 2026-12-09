"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, CloudOff, FolderOpen, Loader2, Trash2 } from "lucide-react";
import { discardSurveyDraft, listSurveyDrafts, type SaveState, type SurveyDraft, type SurveyDraftKind } from "@/lib/survey-draft-api";

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** The officer's surveys saved but not yet forwarded - pick one up to continue. */
export function SavedSurveysList({
  kind,
  onOpen,
  refreshKey,
}: {
  kind: SurveyDraftKind;
  onOpen: (holdingNo: string) => void;
  refreshKey?: number;
}) {
  const [drafts, setDrafts] = useState<SurveyDraft[] | null>(null);

  useEffect(() => {
    listSurveyDrafts(kind)
      .then(setDrafts)
      .catch(() => setDrafts([]));
  }, [kind, refreshKey]);

  if (!drafts || drafts.length === 0) return null;

  return (
    <section className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-900">
        <FolderOpen className="h-4 w-4" /> My saved surveys - not yet forwarded ({drafts.length})
      </h2>
      <ul className="divide-y divide-amber-200">
        {drafts.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-3 py-2 text-sm">
            <div className="min-w-0 flex-1">
              <span className="font-mono font-semibold text-slate-900">{d.holdingNo}</span>
              {d.ownerName && <span className="text-slate-600"> · {d.ownerName}</span>}
              <span className="block text-xs text-slate-500">
                Saved {when(d.updatedAt)} · {d.photos.length} photo{d.photos.length === 1 ? "" : "s"}
                {d.gpsLat != null ? " · GPS taken" : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpen(d.holdingNo)}
              className="rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90"
            >
              Continue
            </button>
            <button
              type="button"
              aria-label="Discard"
              onClick={async () => {
                if (!window.confirm(`Discard the saved survey of ${d.holdingNo}? Its photos and details will be deleted.`)) return;
                await discardSurveyDraft(d.id).catch(() => undefined);
                setDrafts(drafts.filter((x) => x.id !== d.id));
              }}
              className="rounded-md border border-slate-300 p-1.5 text-slate-500 hover:bg-white hover:text-red-600"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Saved 4:12 pm" / "Saving..." / "Not saved" - shown while a survey is open. */
export function SaveStatus({
  state,
  savedAt,
  error,
  resumedFrom,
}: {
  state: SaveState;
  savedAt: string | null;
  error: string | null;
  resumedFrom?: string | null;
}) {
  return (
    <div className="sticky top-0 z-20 -mx-1 mb-4 flex flex-wrap items-center gap-2 rounded-md border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-sm backdrop-blur">
      {state === "saving" ? (
        <span className="flex items-center gap-1.5 text-slate-600">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…
        </span>
      ) : state === "error" ? (
        <span className="flex items-center gap-1.5 text-red-600">
          <CloudOff className="h-3.5 w-3.5" /> Not saved - {error || "check the internet"}. It will try again with your next change.
        </span>
      ) : savedAt ? (
        <span className="flex items-center gap-1.5 text-green-700">
          <CheckCircle2 className="h-3.5 w-3.5" /> All changes saved ({when(savedAt)})
        </span>
      ) : (
        <span className="text-slate-500">Everything you enter is saved as you go - finish the rest later from any device.</span>
      )}
      {resumedFrom && <span className="ml-auto text-slate-500">Continuing the survey saved on {when(resumedFrom)}</span>}
    </div>
  );
}

/** What is still needed before the survey can be forwarded. */
export function ForwardChecklist({ problems }: { problems: string[] }) {
  if (problems.length === 0) {
    return (
      <p className="mb-3 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800">
        <CheckCircle2 className="h-4 w-4 shrink-0" /> Everything needed is filled in - the survey can be forwarded.
      </p>
    );
  }
  return (
    <div className="mb-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="mb-1.5 flex items-center gap-2 font-semibold">
        <AlertCircle className="h-4 w-4 shrink-0" /> Still needed before it can be forwarded:
      </p>
      <ul className="ml-6 list-disc space-y-0.5">
        {problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-amber-800">What you have entered is saved - you can come back and finish it later.</p>
    </div>
  );
}
