"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Search } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { getAdminToken } from "@/lib/admin-auth";

const API = process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const token = getAdminToken();
  if (!token) throw new Error("Not logged in - please log in again.");
  const res = await fetch(`${API}/admin/payment-date-corrections${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong - please try again.");
  return data as T;
}

interface Doubtful {
  receipt_no: string;
  holding_no: string;
  owner_name: string | null;
  txn_date: string;
  amount: number;
  later_min: string | null;
  cancelled: boolean;
  pending: boolean;
  suggested: string | null;
}
interface YearMissing {
  receipt_no: string;
  holding_no: string;
  owner_name: string | null;
  txn_date: string;
  amount: number;
  tax_paid_till_year: string | null;
  pending: boolean;
}
interface Correction {
  id: number;
  kind: "date" | "year";
  old_years: string | null;
  year_from: number | null;
  year_to: number | null;
  receipt_no: string;
  holding_no: string;
  owner_name: string | null;
  old_date: string;
  new_date: string;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requested_by_name: string;
  requested_at: string;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_remarks: string | null;
  amount: number;
}

/** The assessment year a payment date falls in (April-March). */
const yearOf = (iso: string) => {
  const [y, m] = iso.split("-").map(Number) as [number, number];
  return m >= 4 ? y : y - 1;
};
const ylabel = (y: number) => `${y}-${y + 1}`;
const dmy = (iso: string | null) => (iso ? iso.split("-").reverse().join("-") : "-");
const rs = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const inp = "rounded-md border border-slate-300 px-2 py-1 text-xs";

/**
 * Payment date corrections: the Tax Daroga asks for the correct date of a recorded payment (receipts of the initial
 * upload whose date looks wrong are listed, with the day-month swap suggested); the Municipal Commissioner approves
 * directly and the receipt's date changes.
 */
export default function PaymentDateCorrectionsPage() {
  const admin = useAdminGuard();
  const isTd = admin?.role === "tax_daroga";
  const isComm = admin?.role === "commissioner";
  const [tab, setTab] = useState<"doubtful" | "years" | "pending" | "decided">("pending");
  const [yearList, setYearList] = useState<YearMissing[] | null>(null);
  const [years, setYears] = useState<Record<string, { from: number; to: number }>>({});
  const [yTicked, setYTicked] = useState<Set<string>>(new Set());
  const [yReason, setYReason] = useState("Year of payment not recorded on the receipt - as per the counter register.");
  const [doubtful, setDoubtful] = useState<Doubtful[] | null>(null);
  const [dates, setDates] = useState<Record<string, string>>({});
  const [ticked, setTicked] = useState<Set<string>>(new Set());
  const [reason, setReason] = useState("Date recorded wrongly in the initial upload (day and month interchanged).");
  const [list, setList] = useState<Correction[] | null>(null);
  const [ids, setIds] = useState<Set<number>>(new Set());
  const [remarks, setRemarks] = useState("");
  const [one, setOne] = useState({
    receiptNo: "",
    found: null as null | {
      receipt_no: string;
      holding_no: string;
      owner_name: string | null;
      txn_date: string;
      amount: number;
      pending: boolean;
    },
    newDate: "",
    reason: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (admin && isTd) setTab("doubtful");
  }, [admin, isTd]);

  useEffect(() => {
    if (!admin || (!isTd && !isComm)) return;
    setError(null);
    if (tab === "years") {
      setYearList(null);
      call<{ receipts: YearMissing[] }>("GET", "/year-missing")
        .then((r) => {
          setYearList(r.receipts);
          setYears(Object.fromEntries(r.receipts.map((x) => [x.receipt_no, { from: yearOf(x.txn_date), to: yearOf(x.txn_date) }])));
          setYTicked(new Set());
        })
        .catch((e) => setError(e.message));
    } else if (tab === "doubtful") {
      setDoubtful(null);
      call<{ receipts: Doubtful[] }>("GET", "/doubtful")
        .then((r) => {
          setDoubtful(r.receipts);
          setDates(Object.fromEntries(r.receipts.map((x) => [x.receipt_no, x.suggested ?? ""])));
          setTicked(new Set());
        })
        .catch((e) => setError(e.message));
    } else {
      setList(null);
      call<{ corrections: Correction[] }>("GET", `?status=${tab}`)
        .then((r) => {
          setList(r.corrections);
          setIds(new Set());
        })
        .catch((e) => setError(e.message));
    }
  }, [admin, isTd, isComm, tab]);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      setInfo(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  function requestTicked() {
    const items = [...ticked].map((no) => ({ receiptNo: no, newDate: dates[no] ?? "", reason: reason.trim() }));
    if (!items.length) return setError("Tick the receipts to correct.");
    if (items.some((i) => !i.newDate)) return setError("Enter the correct date for every ticked receipt.");
    if (!reason.trim()) return setError("Write the reason.");
    run(async () => {
      const r = await call<{ requested: number; errors: { receiptNo: string; error: string }[] }>("POST", "", { items });
      const d = await call<{ receipts: Doubtful[] }>("GET", "/doubtful");
      setDoubtful(d.receipts);
      setTicked(new Set());
      return `${r.requested} correction(s) sent to the Municipal Commissioner.${r.errors.length ? ` Not sent: ${r.errors.map((e) => `${e.receiptNo} (${e.error})`).join("; ")}` : ""}`;
    });
  }

  function requestYears() {
    const items = [...yTicked].map((no) => ({
      receiptNo: no,
      kind: "year" as const,
      yearFrom: years[no]!.from,
      yearTo: years[no]!.to,
      reason: yReason.trim(),
    }));
    if (!items.length) return setError("Tick the receipts.");
    if (items.some((i) => i.yearTo < i.yearFrom)) return setError("The 'to' year cannot be before the 'from' year.");
    if (!yReason.trim()) return setError("Write the reason.");
    run(async () => {
      const r = await call<{ requested: number; errors: { receiptNo: string; error: string }[] }>("POST", "", { items });
      const d = await call<{ receipts: YearMissing[] }>("GET", "/year-missing");
      setYearList(d.receipts);
      setYTicked(new Set());
      return `${r.requested} receipt(s) sent to the Municipal Commissioner.${r.errors.length ? ` Not sent: ${r.errors.map((e) => `${e.receiptNo} (${e.error})`).join("; ")}` : ""}`;
    });
  }

  function decide(approve: boolean) {
    if (!ids.size) return setError("Tick the corrections first.");
    if (!approve && !remarks.trim()) return setError("Write why the correction is rejected.");
    run(async () => {
      const r = await call<{ decided: number }>("POST", "/decide", { ids: [...ids], approve, remarks: remarks.trim() || null });
      const l = await call<{ corrections: Correction[] }>("GET", "?status=pending");
      setList(l.corrections);
      setIds(new Set());
      setRemarks("");
      return `${r.decided} correction(s) ${approve ? "approved - the receipts are corrected" : "rejected"}.`;
    });
  }

  if (!admin) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  if (!isTd && !isComm) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AdminHeader admin={admin} />
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> Payment date corrections are for the Tax Daroga and the Municipal Commissioner.
          </div>
        </main>
      </div>
    );
  }

  const tabBtn = (t: typeof tab, text: string) => (
    <button
      onClick={() => setTab(t)}
      className={`rounded-md px-4 py-2 text-sm font-medium ${tab === t ? "bg-nnm-blue text-white" : "border border-slate-300 bg-white text-slate-700"}`}
    >
      {text}
    </button>
  );

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      <main className="mx-auto max-w-6xl px-6 py-10">
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Payment Corrections (date / year paid for)</h1>
        <p className="mb-5 text-sm text-slate-500">
          {isTd
            ? "Ask for the correct date of a recorded payment, or record the year(s) a receipt paid for. Receipts of the initial upload whose date looks wrong are listed with the likely correct date (day and month swapped) filled in; receipts that do not say the year are listed under 'Year not recorded'. Check against the counter register. The Municipal Commissioner approves, and the receipt is corrected."
            : "Corrections of recorded payments asked for by the Tax Daroga - a wrong date, or the year(s) a receipt paid for. Approving changes the receipt (the day's collection and reports follow the corrected date)."}
        </p>

        <div className="mb-5 flex flex-wrap gap-2">
          {isTd && tabBtn("doubtful", "Doubtful dates")}
          {isTd && tabBtn("years", "Year not recorded")}
          {tabBtn("pending", "Waiting for approval")}
          {tabBtn("decided", "Decided")}
        </div>

        {error && (
          <div role="alert" className="mb-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        {info && (
          <div
            role="status"
            className="mb-4 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" /> {info}
          </div>
        )}

        {tab === "doubtful" && isTd && (
          <>
            <section className="mb-5 rounded-xl border border-slate-200 bg-white p-4">
              <h2 className="mb-2 text-sm font-semibold text-slate-700">Correct any receipt</h2>
              <div className="flex flex-wrap items-end gap-2">
                <input
                  value={one.receiptNo}
                  onChange={(e) => setOne({ ...one, receiptNo: e.target.value })}
                  placeholder="Receipt no."
                  aria-label="Receipt number"
                  className={inp}
                />
                <button
                  onClick={() =>
                    run(async () => {
                      const f = await call<NonNullable<typeof one.found>>("GET", `/receipt/${encodeURIComponent(one.receiptNo.trim())}`);
                      setOne({ ...one, found: f, newDate: "", reason: "" });
                      return `Receipt ${f.receipt_no}: ${f.holding_no}, ${rs(f.amount)}, recorded on ${dmy(f.txn_date)}${f.pending ? " (a correction is already waiting)" : ""}.`;
                    })
                  }
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-3 py-1 text-xs font-semibold text-white"
                >
                  <Search className="h-3.5 w-3.5" /> Find
                </button>
                {one.found && !one.found.pending && (
                  <>
                    <input
                      type="date"
                      value={one.newDate}
                      onChange={(e) => setOne({ ...one, newDate: e.target.value })}
                      aria-label="Correct date"
                      className={inp}
                    />
                    <input
                      value={one.reason}
                      onChange={(e) => setOne({ ...one, reason: e.target.value })}
                      placeholder="Reason"
                      aria-label="Reason"
                      className={`${inp} w-72`}
                    />
                    <button
                      onClick={() =>
                        run(async () => {
                          const r = await call<{ requested: number; errors: { error: string }[] }>("POST", "", {
                            items: [{ receiptNo: one.found!.receipt_no, newDate: one.newDate, reason: one.reason }],
                          });
                          if (r.errors.length) throw new Error(r.errors[0]!.error);
                          setOne({ receiptNo: "", found: null, newDate: "", reason: "" });
                          return "Correction sent to the Municipal Commissioner.";
                        })
                      }
                      className="rounded-md bg-nnm-blue px-3 py-1 text-xs font-semibold text-white"
                    >
                      Send for approval
                    </button>
                  </>
                )}
              </div>
            </section>

            {!doubtful ? (
              <p className="flex items-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-4 w-4 animate-spin" /> Checking receipt dates…
              </p>
            ) : !doubtful.length ? (
              <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
                No receipt with a doubtful date.
              </p>
            ) : (
              <section className="rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-3">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-500" htmlFor="pdc-reason">
                      Reason (for the ticked receipts)
                    </label>
                    <input id="pdc-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={`${inp} w-full`} />
                  </div>
                  <button
                    onClick={requestTicked}
                    disabled={busy || !ticked.size}
                    className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Send {ticked.size || ""} for approval
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-left uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label="Tick all"
                            checked={doubtful.filter((d) => !d.pending).every((d) => ticked.has(d.receipt_no)) && ticked.size > 0}
                            onChange={(e) =>
                              setTicked(e.target.checked ? new Set(doubtful.filter((d) => !d.pending).map((d) => d.receipt_no)) : new Set())
                            }
                          />
                        </th>
                        <th className="px-3 py-2">Receipt</th>
                        <th className="px-3 py-2">Holding</th>
                        <th className="px-3 py-2 text-right">Amount</th>
                        <th className="px-3 py-2">Recorded date</th>
                        <th className="px-3 py-2">Correct date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {doubtful.map((d) => (
                        <tr key={d.receipt_no} className="border-t border-slate-100">
                          <td className="px-3 py-1.5">
                            <input
                              type="checkbox"
                              aria-label={`Tick ${d.receipt_no}`}
                              disabled={d.pending}
                              checked={ticked.has(d.receipt_no)}
                              onChange={() =>
                                setTicked((p) => {
                                  const n = new Set(p);
                                  if (n.has(d.receipt_no)) n.delete(d.receipt_no);
                                  else n.add(d.receipt_no);
                                  return n;
                                })
                              }
                            />
                          </td>
                          <td className="px-3 py-1.5 font-mono">
                            {d.receipt_no}
                            {d.cancelled ? <span className="ml-1 text-red-600">(cancelled)</span> : null}
                          </td>
                          <td className="px-3 py-1.5">
                            {d.holding_no} <span className="text-slate-500">{d.owner_name}</span>
                          </td>
                          <td className="px-3 py-1.5 text-right">{rs(d.amount)}</td>
                          <td className="px-3 py-1.5 text-red-700">{dmy(d.txn_date)}</td>
                          <td className="px-3 py-1.5">
                            {d.pending ? (
                              <span className="text-amber-700">Waiting for approval</span>
                            ) : (
                              <input
                                type="date"
                                value={dates[d.receipt_no] ?? ""}
                                onChange={(e) => setDates({ ...dates, [d.receipt_no]: e.target.value })}
                                aria-label={`Correct date for ${d.receipt_no}`}
                                className={inp}
                              />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}

        {tab === "years" &&
          isTd &&
          (!yearList ? (
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading receipts…
            </p>
          ) : !yearList.length ? (
            <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
              Every receipt records the year it paid for.
            </p>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white">
              <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-3">
                <div className="flex-1">
                  <label className="mb-1 block text-xs text-slate-500" htmlFor="pdc-yreason">
                    Reason (for the ticked receipts)
                  </label>
                  <input id="pdc-yreason" value={yReason} onChange={(e) => setYReason(e.target.value)} className={`${inp} w-full`} />
                </div>
                <button
                  onClick={requestYears}
                  disabled={busy || !yTicked.size}
                  className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Send {yTicked.size || ""} for approval
                </button>
              </div>
              <p className="px-3 pt-2 text-xs text-slate-500">
                {yearList.length} receipt(s) without the year paid for. The year of the payment date is filled in - change it to what the
                counter register shows.
              </p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">
                        <input
                          type="checkbox"
                          aria-label="Tick all"
                          checked={yTicked.size > 0 && yearList.filter((d) => !d.pending).every((d) => yTicked.has(d.receipt_no))}
                          onChange={(e) =>
                            setYTicked(e.target.checked ? new Set(yearList.filter((d) => !d.pending).map((d) => d.receipt_no)) : new Set())
                          }
                        />
                      </th>
                      <th className="px-3 py-2">Receipt</th>
                      <th className="px-3 py-2">Holding</th>
                      <th className="px-3 py-2">Date</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2">Tax paid till</th>
                      <th className="px-3 py-2">Paid for (from - to)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yearList.map((d) => {
                      const y = years[d.receipt_no] ?? { from: yearOf(d.txn_date), to: yearOf(d.txn_date) };
                      const opts = Array.from(
                        { length: yearOf(new Date().toISOString().slice(0, 10)) - 1990 + 1 },
                        (_, i) => yearOf(new Date().toISOString().slice(0, 10)) - i,
                      );
                      return (
                        <tr key={d.receipt_no} className="border-t border-slate-100">
                          <td className="px-3 py-1.5">
                            <input
                              type="checkbox"
                              aria-label={`Tick ${d.receipt_no}`}
                              disabled={d.pending}
                              checked={yTicked.has(d.receipt_no)}
                              onChange={() =>
                                setYTicked((p) => {
                                  const n = new Set(p);
                                  if (n.has(d.receipt_no)) n.delete(d.receipt_no);
                                  else n.add(d.receipt_no);
                                  return n;
                                })
                              }
                            />
                          </td>
                          <td className="px-3 py-1.5 font-mono">{d.receipt_no}</td>
                          <td className="px-3 py-1.5">
                            {d.holding_no} <span className="text-slate-500">{d.owner_name}</span>
                          </td>
                          <td className="px-3 py-1.5">{dmy(d.txn_date)}</td>
                          <td className="px-3 py-1.5 text-right">{rs(d.amount)}</td>
                          <td className="px-3 py-1.5">{d.tax_paid_till_year ?? "-"}</td>
                          <td className="px-3 py-1.5">
                            {d.pending ? (
                              <span className="text-amber-700">Waiting for approval</span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <select
                                  aria-label={`From year for ${d.receipt_no}`}
                                  value={y.from}
                                  onChange={(e) =>
                                    setYears({
                                      ...years,
                                      [d.receipt_no]: { from: Number(e.target.value), to: Math.max(Number(e.target.value), y.to) },
                                    })
                                  }
                                  className={inp}
                                >
                                  {opts.map((o) => (
                                    <option key={o} value={o}>
                                      {ylabel(o)}
                                    </option>
                                  ))}
                                </select>
                                to
                                <select
                                  aria-label={`To year for ${d.receipt_no}`}
                                  value={y.to}
                                  onChange={(e) => setYears({ ...years, [d.receipt_no]: { from: y.from, to: Number(e.target.value) } })}
                                  className={inp}
                                >
                                  {opts
                                    .filter((o) => o >= y.from)
                                    .map((o) => (
                                      <option key={o} value={o}>
                                        {ylabel(o)}
                                      </option>
                                    ))}
                                </select>
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ))}

        {(tab === "pending" || tab === "decided") &&
          (!list ? (
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading…
            </p>
          ) : !list.length ? (
            <p className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">Nothing here.</p>
          ) : (
            <section className="rounded-xl border border-slate-200 bg-white">
              {isComm && tab === "pending" && (
                <div className="flex flex-wrap items-end gap-2 border-b border-slate-100 p-3">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-500" htmlFor="pdc-remarks">
                      Remarks (required to reject)
                    </label>
                    <input id="pdc-remarks" value={remarks} onChange={(e) => setRemarks(e.target.value)} className={`${inp} w-full`} />
                  </div>
                  <button
                    onClick={() => decide(true)}
                    disabled={busy || !ids.size}
                    className="rounded-md bg-green-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Approve {ids.size || ""} ticked
                  </button>
                  <button
                    onClick={() => decide(false)}
                    disabled={busy || !ids.size}
                    className="rounded-md bg-red-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Reject ticked
                  </button>
                </div>
              )}
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 text-left uppercase text-slate-500">
                    <tr>
                      {isComm && tab === "pending" && (
                        <th className="px-3 py-2">
                          <input
                            type="checkbox"
                            aria-label="Tick all"
                            checked={ids.size === list.length}
                            onChange={(e) => setIds(e.target.checked ? new Set(list.map((c) => c.id)) : new Set())}
                          />
                        </th>
                      )}
                      <th className="px-3 py-2">Receipt</th>
                      <th className="px-3 py-2">Holding</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                      <th className="px-3 py-2">Correction</th>
                      <th className="px-3 py-2">Reason</th>
                      <th className="px-3 py-2">{tab === "pending" ? "Asked by" : "Decision"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((c) => (
                      <tr key={c.id} className="border-t border-slate-100 align-top">
                        {isComm && tab === "pending" && (
                          <td className="px-3 py-1.5">
                            <input
                              type="checkbox"
                              aria-label={`Tick ${c.receipt_no}`}
                              checked={ids.has(c.id)}
                              onChange={() =>
                                setIds((p) => {
                                  const n = new Set(p);
                                  if (n.has(c.id)) n.delete(c.id);
                                  else n.add(c.id);
                                  return n;
                                })
                              }
                            />
                          </td>
                        )}
                        <td className="px-3 py-1.5 font-mono">{c.receipt_no}</td>
                        <td className="px-3 py-1.5">
                          {c.holding_no} <span className="text-slate-500">{c.owner_name}</span>
                        </td>
                        <td className="px-3 py-1.5 text-right">{rs(c.amount)}</td>
                        <td className="px-3 py-1.5">
                          {c.kind === "year" ? (
                            <>
                              Paid for{" "}
                              <b className="text-green-700">
                                {ylabel(c.year_from!)}
                                {c.year_to! > c.year_from! ? ` to ${ylabel(c.year_to!)}` : ""}
                              </b>
                              <span className="block text-slate-500">receipt of {dmy(c.old_date)}</span>
                            </>
                          ) : (
                            <>
                              Date: <span className="text-red-700 line-through">{dmy(c.old_date)}</span> →{" "}
                              <b className="text-green-700">{dmy(c.new_date)}</b>
                            </>
                          )}
                        </td>
                        <td className="px-3 py-1.5">{c.reason}</td>
                        <td className="px-3 py-1.5">
                          {tab === "pending"
                            ? `${c.requested_by_name}, ${new Date(c.requested_at).toLocaleDateString("en-IN")}`
                            : `${c.status === "approved" ? "Approved" : "Rejected"} by ${c.decided_by_name}${c.decision_remarks ? ` - ${c.decision_remarks}` : ""}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
      </main>
    </div>
  );
}
