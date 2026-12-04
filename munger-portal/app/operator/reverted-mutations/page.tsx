"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { OperatorHeader } from "@/components/operator-header";
import { useOperatorGuard } from "@/lib/use-operator-guard";
import {
  fetchFormOptions,
  fetchFullProperty,
  fetchRevertedChangeRequests,
  type FormOptions,
  type RevertedChangeRequest,
} from "@/lib/operator-api";
import { PropertyEditorForm } from "@/components/operator/property-editor-form";
import type { FloorFormState, FloorSnapshot } from "@/components/operator/floor-row";
import { floorChangeFromSaved, type FloorChangeState } from "@/components/floor-change-box";
import { mapToFormState } from "@/lib/property-form-state";
import { exemptionFromInput, type TaxExemptionFormState, type TaxExemptionInput } from "@/lib/tax-exemption-api";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** The reverted request's proposed details (the save payload), over the holding as recorded, as the entry form's state. */
function correctionState(r: RevertedChangeRequest, property: Record<string, unknown>, recordedFloors: Record<string, unknown>[]) {
  const base = mapToFormState(property, recordedFloors);
  const d = r.proposed_data;
  const master = { ...base.master } as Record<string, unknown>;
  for (const k of Object.keys(base.master)) {
    if (!(k in d)) continue;
    const v = d[k];
    master[k] = typeof base.master[k as keyof typeof base.master] === "boolean" ? Boolean(v) : str(v);
  }
  master.changeBasis = str(d.changeBasis ?? r.change_basis);
  master.changeReference = r.change_reference;
  const proposedFloors = Array.isArray(d.floors) ? (d.floors as Record<string, unknown>[]) : null;
  const floors: FloorFormState[] = proposedFloors?.length
    ? proposedFloors.map((f, i) => {
        const change = f.change as { kind?: "from_year" | "correction"; effectiveYear?: string | null } | null | undefined;
        return {
          key: `proposed-${i}`,
          floorLabel: str(f.floorLabel),
          buildupSqft: str(f.buildupSqft),
          constType: (f.constType as FloorFormState["constType"]) ?? "RCC",
          usageType: str(f.usageType),
          occupancy: (f.occupancy as FloorFormState["occupancy"]) ?? "self",
          yearBuilt: str(f.yearBuilt),
          closingYear: str(f.closingYear),
          source: (f.source as FloorSnapshot | null | undefined) ?? null,
          changeKind: change?.kind ?? "",
          changeYear: str(change?.effectiveYear),
        };
      })
    : base.floors;
  const floorChange: FloorChangeState = floorChangeFromSaved(d.floorChange);
  const exemption: TaxExemptionFormState = exemptionFromInput(d.taxExemption as TaxExemptionInput | undefined) ?? base.exemption;
  return {
    master: master as typeof base.master,
    floors,
    originalFloors: base.floors,
    floorChange,
    exemption,
    existingArrears: base.existingArrears,
  };
}

export default function RevertedMutationsPage() {
  const operator = useOperatorGuard();
  const [list, setList] = useState<RevertedChangeRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [formOptions, setFormOptions] = useState<FormOptions | null>(null);
  const [opening, setOpening] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ request: RevertedChangeRequest; state: ReturnType<typeof correctionState> } | null>(null);

  function load() {
    fetchRevertedChangeRequests()
      .then(setList)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load this worklist."));
  }

  useEffect(() => {
    if (!operator) return;
    load();
    fetchFormOptions()
      .then(setFormOptions)
      .catch(() => setFormOptions(null));
  }, [operator]);

  async function openEdit(r: RevertedChangeRequest) {
    setSuccess(null);
    setError(null);
    setOpening(r.id);
    try {
      const result = await fetchFullProperty(r.holding_no);
      if (!result.found || !result.property) throw new Error(`Holding ${r.holding_no} could not be loaded.`);
      setEditing({ request: r, state: correctionState(r, result.property, result.floors ?? []) });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open this request.");
    } finally {
      setOpening(null);
    }
  }

  if (!operator) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <OperatorHeader operator={operator} />

      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="mb-1 flex items-center gap-2 text-2xl font-semibold text-slate-900">
          <RotateCcw className="h-6 w-6" />
          Reverted Mutations
        </h1>
        <p className="mb-6 text-sm text-slate-500">Mutation requests a reviewer sent back for correction.</p>

        {error && (
          <div role="alert" className="mb-5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}
        {success && !editing && (
          <div
            role="status"
            className="mb-5 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-4 text-sm text-green-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {success}
          </div>
        )}

        {!editing ? (
          !list ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : list.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
              Nothing needs correction right now.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              {list.map((r) => (
                <div key={r.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-800">{r.holding_no}</p>
                      <p className="text-xs text-slate-500">
                        Sent back by {r.reverted_by} on {new Date(r.reverted_at).toLocaleDateString("en-IN")}
                        {r.revision_count > 0 ? ` (revision ${r.revision_count})` : ""}
                      </p>
                      <p className="mt-1 text-sm text-amber-700">&ldquo;{r.revert_comment}&rdquo;</p>
                    </div>
                    <button
                      onClick={() => openEdit(r)}
                      disabled={opening !== null || !formOptions}
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-nnm-blue-dark disabled:opacity-60"
                    >
                      {opening === r.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Correct &amp; Resubmit
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-base font-semibold text-slate-900">{editing.request.holding_no}</h2>
                <button onClick={() => setEditing(null)} className="text-xs font-semibold text-slate-600 hover:underline">
                  Back to list
                </button>
              </div>
              <p className="mt-1 text-sm text-amber-800">
                Sent back by {editing.request.reverted_by}: &ldquo;{editing.request.revert_comment}&rdquo;
              </p>
              <p className="mt-1 text-xs text-amber-700">
                The form shows the details as submitted - correct them and resubmit. Floor changes are against the holding as recorded; the
                premises photo already attached stays with the request.
              </p>
            </div>
            {formOptions && (
              <PropertyEditorForm
                key={editing.request.id}
                holdingNo={editing.request.holding_no}
                isEditing={true}
                initialMaster={editing.state.master}
                initialFloors={editing.state.floors}
                existingArrears={editing.state.existingArrears}
                initialExemption={editing.state.exemption}
                formOptions={formOptions}
                resubmit={{
                  requestId: editing.request.id,
                  originalFloors: editing.state.originalFloors,
                  floorChange: editing.state.floorChange,
                  extra: editing.request.proposed_data,
                }}
                onSaved={() => {
                  setSuccess(`${editing.request.holding_no} resubmitted for approval.`);
                  setEditing(null);
                  load();
                }}
              />
            )}
          </div>
        )}
      </main>
    </div>
  );
}
