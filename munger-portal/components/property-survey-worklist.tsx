"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardCheck, Loader2, Printer } from "lucide-react";
import { SurveyWardListPrint } from "@/components/survey-ward-list";
import { fetchPropertySurveyList, recordPropertySurvey, type PropertySurveyListEntry } from "@/lib/operator-api";

const inputClass =
  "w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-nnm-blue focus:ring-offset-1";

/**
 * Holdings with only historical ARV values awaiting a physical survey - the operator's worklist, also shown to the Tax
 * Daroga, City Manager and Commissioner (`adminToken`).
 */
export function PropertySurveyWorklist({ adminToken }: { adminToken?: string | null }) {
  const [tab, setTab] = useState<"to_be_surveyed" | "surveyed">("to_be_surveyed");
  const [list, setList] = useState<PropertySurveyListEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [recording, setRecording] = useState<string | null>(null);
  const [surveyorName, setSurveyorName] = useState("");
  const [surveyorIdNumber, setSurveyorIdNumber] = useState("");
  const [surveyDate, setSurveyDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);
  const [ward, setWard] = useState("");
  const [printing, setPrinting] = useState(false);

  const wardNo = (w: string | null) => (w ?? "").trim();
  const wards = Array.from(new Set((list ?? []).map((p) => wardNo(p.ward)).filter(Boolean))).sort(
    (a, b) => (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b),
  );
  const shown = (list ?? []).filter((p) => !ward || wardNo(p.ward) === ward);
  // The printed list runs in old holding / holding number order, so one locality is surveyed together.
  const num = (v: string | null) => parseInt((v ?? "").replace(/\D/g, ""), 10) || Number.MAX_SAFE_INTEGER;
  const printRows = [...shown].sort((a, b) => num(a.old_holding_no) - num(b.old_holding_no) || a.holding_no.localeCompare(b.holding_no));

  function load() {
    setList(null);
    fetchPropertySurveyList(tab, adminToken)
      .then(setList)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the survey list."));
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  function openRecord(holdingNo: string) {
    setRecording(holdingNo);
    setSurveyorName("");
    setSurveyorIdNumber("");
    setSurveyDate(new Date().toISOString().slice(0, 10));
    setError(null);
  }

  async function handleRecordSubmit() {
    if (!recording) return;
    if (!surveyorName.trim() || !surveyorIdNumber.trim()) {
      setError("Surveyor name and ID number are both required.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await recordPropertySurvey(recording, surveyorName.trim(), surveyorIdNumber.trim(), surveyDate, adminToken);
      setRecording(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not record this survey.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <h1 className="mb-1 flex items-center gap-2 text-2xl font-semibold text-slate-900">
        <ClipboardCheck className="h-6 w-6" />
        Property Survey Worklist
      </h1>
      <p className="mb-6 text-sm text-slate-500">
        Holdings added with only historical ARV values, pending a real physical survey before their area can be finalized.
      </p>

      <div className="mb-5 flex gap-2">
        <button
          onClick={() => setTab("to_be_surveyed")}
          className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
            tab === "to_be_surveyed" ? "bg-nnm-blue text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          To Be Surveyed
        </button>
        <button
          onClick={() => setTab("surveyed")}
          className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
            tab === "surveyed" ? "bg-nnm-blue text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          Surveyed - Awaiting Finalization
        </button>
      </div>

      {list && list.length > 0 && (
        <div className="mb-5 flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
          <div>
            <label className="mb-1 block text-xs text-slate-500" htmlFor="sw-ward">
              Ward
            </label>
            <select
              id="sw-ward"
              value={ward}
              onChange={(e) => setWard(e.target.value)}
              className="rounded-md border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="">All wards</option>
              {wards.map((w) => (
                <option key={w} value={w}>
                  Ward {w}
                </option>
              ))}
            </select>
          </div>
          <button
            onClick={() => setPrinting(true)}
            disabled={!ward}
            title={ward ? undefined : "Choose a ward first"}
            className="inline-flex items-center gap-1.5 rounded-md border border-nnm-blue px-4 py-2 text-sm font-semibold text-nnm-blue disabled:opacity-50"
          >
            <Printer className="h-4 w-4" /> Ward list (print / Excel)
          </button>
          {!ward && <p className="text-xs text-slate-500">Choose a ward to print or download its list for the field.</p>}
        </div>
      )}
      {printing && ward && (
        <SurveyWardListPrint
          list={{
            title: tab === "to_be_surveyed" ? "Property survey list" : "Surveyed holdings - awaiting finalisation",
            subtitle: `Ward ${ward} · ${printRows.length} holding${printRows.length === 1 ? "" : "s"}`,
            columns: ["Holding no.", "Old holding no.", "Owner", "Address", "Why"],
            rows: printRows.map((p) => [
              p.holding_no,
              p.old_holding_no ?? "",
              p.owner_name,
              p.address,
              p.resurvey_required ? `Resurvey - ${p.resurvey_reason ?? "area / floor details missing"}` : "Historical ARV only",
            ]),
            fileName: `ward-${ward}-property-survey-list`,
          }}
          onClose={() => setPrinting(false)}
        />
      )}

      {error && (
        <div role="alert" className="mb-5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {!list ? (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          Loading…
        </div>
      ) : shown.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">Nothing here right now.</div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {shown.map((p) => (
            <div key={p.holding_no} className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-800">{p.holding_no}</p>
                  <p className="text-xs text-slate-500">
                    {p.owner_name} - {p.address}
                    {p.old_holding_no ? ` (old: ${p.old_holding_no})` : ""}
                  </p>
                  {p.resurvey_required && (
                    <p className="mt-1 text-xs font-medium text-amber-700">
                      Resurvey required - {p.resurvey_reason ?? "area / floor details missing"}. Tax collection is blocked until this is
                      done.
                    </p>
                  )}
                  {tab === "surveyed" && (
                    <p className="mt-1 text-xs text-green-700">
                      Surveyed by {p.surveyor_name} (ID: {p.surveyor_id_number})
                      {p.survey_date ? ` on ${new Date(p.survey_date).toLocaleDateString("en-IN")}` : ""} - submit an area change via the
                      property editor to finalize.
                    </p>
                  )}
                </div>
                {tab === "to_be_surveyed" && (
                  <button
                    onClick={() => openRecord(p.holding_no)}
                    className="shrink-0 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-nnm-blue-dark"
                  >
                    Record Survey
                  </button>
                )}
              </div>

              {recording === p.holding_no && (
                <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Surveyor name</label>
                      <input value={surveyorName} onChange={(e) => setSurveyorName(e.target.value)} className={inputClass} autoFocus />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Surveyor ID number</label>
                      <input value={surveyorIdNumber} onChange={(e) => setSurveyorIdNumber(e.target.value)} className={inputClass} />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">Survey date</label>
                      <input type="date" value={surveyDate} onChange={(e) => setSurveyDate(e.target.value)} className={inputClass} />
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={handleRecordSubmit}
                      disabled={submitting}
                      className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white hover:bg-nnm-blue-dark disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {submitting ? "Saving…" : "Save"}
                    </button>
                    <button
                      onClick={() => setRecording(null)}
                      disabled={submitting}
                      className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
