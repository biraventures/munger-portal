"use client";

import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, FileText, Loader2, Search } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { PdfViewerDialog } from "@/components/pdf-viewer-dialog";
import { readFileBase64 } from "@/lib/shop-rent-notice-api";
import {
  fetchOldReceiptHolding,
  fetchOldReceiptProofUrl,
  fetchRecentOldReceipts,
  recordOldReceipt,
  type OldReceiptHolding,
  type RecentOldReceipt,
} from "@/lib/old-tax-receipt-api";

const VIEW_ROLES = ["tax_daroga", "city_manager", "deputy_commissioner", "commissioner"];
const label = (y: number) => `${y}-${y + 1}`;
const rs = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const inp = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-nnm-blue";
const lbl = "mb-1 block text-xs font-medium text-slate-600";

/**
 * Old tax bills: tax paid earlier (offline / old system) that was never entered here. The Tax Daroga opens the holding
 * and records the bill - number, date, years paid for, the then ARV, holding tax, user charge, late fee, total, and a
 * photo / scan - and those years are settled. The City Manager, DMC and Commissioner see every bill entered.
 */
export default function OldTaxReceiptsPage() {
  const admin = useAdminGuard();
  const [holdingNo, setHoldingNo] = useState("");
  const [data, setData] = useState<OldReceiptHolding | null>(null);
  const [recent, setRecent] = useState<RecentOldReceipt[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState<{ url: string; image: boolean; title: string } | null>(null);
  const [f, setF] = useState({
    billNo: "",
    billDate: "",
    yearTo: "",
    arv: "",
    holdingTax: "",
    userCharge: "",
    lateFee: "",
    totalPaid: "",
    remarks: "",
  });
  const [proof, setProof] = useState<File | null>(null);

  const canEnter = admin?.role === "tax_daroga";

  useEffect(() => {
    if (admin && VIEW_ROLES.includes(admin.role))
      fetchRecentOldReceipts()
        .then(setRecent)
        .catch(() => setRecent([]));
  }, [admin]);

  async function open(no?: string) {
    const h = (no ?? holdingNo).trim();
    if (!h) return;
    setError(null);
    setBusy(true);
    try {
      const d = await fetchOldReceiptHolding(h);
      setData(d);
      setHoldingNo(d.holding.holdingNo);
      setF({
        billNo: "",
        billDate: "",
        yearTo: d.dueFrom !== null ? String(d.dueFrom) : "",
        arv: "",
        holdingTax: "",
        userCharge: "",
        lateFee: "",
        totalPaid: "",
        remarks: "",
      });
      setProof(null);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : "Could not open the holding.");
    } finally {
      setBusy(false);
    }
  }

  const num = (v: string) => (v.trim() === "" ? 0 : Number(v));
  const computedTotal = num(f.holdingTax) + num(f.userCharge) + num(f.lateFee);

  async function save() {
    if (!data || data.dueFrom === null) return;
    setError(null);
    setInfo(null);
    if (!f.billNo.trim() || !f.billDate || !f.yearTo || !(num(f.arv) > 0) || !(num(f.holdingTax) > 0) || !(num(f.totalPaid) > 0))
      return setError("Fill in the bill number, date, years, ARV, holding tax and total paid.");
    if (!proof) return setError("Upload a photo / scan of the old bill.");
    const yearTo = Number(f.yearTo);
    if (
      !window.confirm(
        `Record bill ${f.billNo.trim()} and settle ${label(data.dueFrom)}${yearTo > data.dueFrom ? ` to ${label(yearTo)}` : ""} for ${data.holding.holdingNo}? Tax paid till becomes ${label(yearTo)}.`,
      )
    )
      return;
    setBusy(true);
    try {
      const r = await recordOldReceipt(data.holding.holdingNo, {
        billNo: f.billNo.trim(),
        billDate: f.billDate,
        yearFrom: data.dueFrom,
        yearTo,
        arv: num(f.arv),
        holdingTax: num(f.holdingTax),
        userCharge: num(f.userCharge) || undefined,
        lateFee: num(f.lateFee) || undefined,
        totalPaid: num(f.totalPaid),
        remarks: f.remarks.trim() || undefined,
        proof: await readFileBase64(proof),
      });
      await open(data.holding.holdingNo);
      setInfo(
        `Bill recorded. Tax paid till is now ${r.taxPaidTillYear}${r.userChargePaidTillMoved ? " (user charge too)" : ""}${r.noticesClosed ? `; ${r.noticesClosed} unpaid demand notice(s) closed` : ""}.`,
      );
      fetchRecentOldReceipts()
        .then(setRecent)
        .catch(() => undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the bill.");
    } finally {
      setBusy(false);
    }
  }

  async function viewProof(id: number, title: string) {
    try {
      const p = await fetchOldReceiptProofUrl(id);
      setViewer({ ...p, title });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the bill.");
    }
  }

  if (!admin) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  if (!VIEW_ROLES.includes(admin.role)) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AdminHeader admin={admin} />
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> Old tax bills are entered by the Tax Daroga.
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      <main className="mx-auto max-w-4xl px-6 py-10">
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Old Tax Bills (paid earlier, not on the portal)</h1>
        <p className="mb-6 text-sm text-slate-500">
          For tax paid earlier on a bill that was never entered here. Open the holding and enter the bill - the years it paid for are
          settled: the tax history takes the bill&apos;s ARV and tax for those years, &quot;tax paid till&quot; moves to the last year on
          the bill, and unpaid demand notices are closed. Enter bills in order of the years they paid for.
        </p>

        <form
          className="mb-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            open();
          }}
        >
          <input
            value={holdingNo}
            onChange={(e) => setHoldingNo(e.target.value)}
            placeholder="Holding number"
            className={inp}
            aria-label="Holding number"
          />
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Open
          </button>
        </form>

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

        {data && (
          <>
            <section className="mb-5 grid grid-cols-1 gap-1 rounded-xl border border-slate-200 bg-white p-5 text-sm sm:grid-cols-2">
              <p>
                <b>{data.holding.holdingNo}</b> {data.holding.oldHoldingNo ? `(old ${data.holding.oldHoldingNo})` : ""} -{" "}
                {data.holding.ownerName}
              </p>
              <p>
                Ward {data.holding.ward ?? "-"} · {data.holding.address ?? ""}
              </p>
              <p>
                Tax paid till: <b>{data.holding.taxPaidTillYear ?? "blank"}</b> · User charge paid till:{" "}
                {data.holding.solidWastePaidTillYear ?? "blank"}
              </p>
              <p>
                Created: {data.holding.holdingCreationYear ?? "-"} · Due from: <b>{data.dueFromLabel ?? "-"}</b>
              </p>
            </section>

            {data.blocked ? (
              <div
                role="alert"
                className="mb-5 flex items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800"
              >
                <AlertCircle className="h-4 w-4 shrink-0" /> {data.blocked}
              </div>
            ) : (
              canEnter &&
              data.dueFrom !== null &&
              (data.dueFrom > data.currentYear ? (
                <p className="mb-5 rounded-md border border-slate-200 bg-white p-4 text-sm text-slate-500">
                  Tax is settled up to the current year - no bill to enter.
                </p>
              ) : (
                <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5">
                  <h2 className="mb-3 text-sm font-semibold text-slate-700">Enter the old bill</h2>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className={lbl} htmlFor="ob-no">
                        Bill / receipt number
                      </label>
                      <input
                        id="ob-no"
                        value={f.billNo}
                        onChange={(e) => setF({ ...f, billNo: e.target.value })}
                        maxLength={100}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-date">
                        Bill date
                      </label>
                      <input
                        id="ob-date"
                        type="date"
                        value={f.billDate}
                        onChange={(e) => setF({ ...f, billDate: e.target.value })}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-to">
                        Paid for: {label(data.dueFrom)} to
                      </label>
                      <select id="ob-to" value={f.yearTo} onChange={(e) => setF({ ...f, yearTo: e.target.value })} className={inp}>
                        {Array.from({ length: data.currentYear - data.dueFrom + 1 }, (_, i) => data.dueFrom! + i).map((y) => (
                          <option key={y} value={y}>
                            {label(y)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-arv">
                        ARV as on the bill (₹)
                      </label>
                      <input
                        id="ob-arv"
                        type="number"
                        min="0"
                        step="0.01"
                        value={f.arv}
                        onChange={(e) => setF({ ...f, arv: e.target.value })}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-tax">
                        Holding tax on the bill (₹, all years)
                      </label>
                      <input
                        id="ob-tax"
                        type="number"
                        min="0"
                        step="0.01"
                        value={f.holdingTax}
                        onChange={(e) => setF({ ...f, holdingTax: e.target.value })}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-sw">
                        User charge on the bill (₹, if any)
                      </label>
                      <input
                        id="ob-sw"
                        type="number"
                        min="0"
                        step="0.01"
                        value={f.userCharge}
                        onChange={(e) => setF({ ...f, userCharge: e.target.value })}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-late">
                        Late fee / penalty on the bill (₹, if any)
                      </label>
                      <input
                        id="ob-late"
                        type="number"
                        min="0"
                        step="0.01"
                        value={f.lateFee}
                        onChange={(e) => setF({ ...f, lateFee: e.target.value })}
                        className={inp}
                      />
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-total">
                        Total paid (₹)
                      </label>
                      <input
                        id="ob-total"
                        type="number"
                        min="0"
                        step="0.01"
                        value={f.totalPaid}
                        onChange={(e) => setF({ ...f, totalPaid: e.target.value })}
                        className={inp}
                      />
                      {computedTotal > 0 && Math.abs(computedTotal - num(f.totalPaid)) > 1 && (
                        <p className="mt-1 text-xs text-amber-700">Tax + user charge + late fee = {rs(computedTotal)}</p>
                      )}
                    </div>
                    <div>
                      <label className={lbl} htmlFor="ob-proof">
                        Photo / scan of the bill
                      </label>
                      <input
                        key={data.receipts.length}
                        id="ob-proof"
                        type="file"
                        accept="image/jpeg,image/png,application/pdf"
                        onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                        className="text-xs"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className={lbl} htmlFor="ob-rem">
                        Remarks (optional)
                      </label>
                      <input
                        id="ob-rem"
                        value={f.remarks}
                        onChange={(e) => setF({ ...f, remarks: e.target.value })}
                        maxLength={1000}
                        className={inp}
                      />
                    </div>
                  </div>
                  <button
                    onClick={save}
                    disabled={busy}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                  >
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />} Record bill &amp; settle {label(data.dueFrom)}
                    {Number(f.yearTo) > data.dueFrom ? ` to ${label(Number(f.yearTo))}` : ""}
                  </button>
                </section>
              ))
            )}

            <section className="mb-8 rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-700">Old bills entered for this holding ({data.receipts.length})</h2>
              {!data.receipts.length ? (
                <p className="text-sm text-slate-400">None.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="text-left text-slate-400">
                    <tr>
                      <th className="py-1">Bill</th>
                      <th>Years</th>
                      <th className="text-right">ARV</th>
                      <th className="text-right">Tax</th>
                      <th className="text-right">Total</th>
                      <th className="pl-4">Entered</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.receipts.map((r) => (
                      <tr key={r.id} className="border-t border-slate-100">
                        <td className="py-1">
                          <button
                            onClick={() => viewProof(r.id, `Bill ${r.bill_no}`)}
                            className="inline-flex items-center gap-1 text-nnm-blue underline"
                          >
                            <FileText className="h-3 w-3" /> {r.bill_no}
                          </button>{" "}
                          ({r.bill_date})
                        </td>
                        <td>
                          {label(r.year_from)}
                          {r.year_to > r.year_from ? ` to ${label(r.year_to)}` : ""}
                        </td>
                        <td className="text-right">{rs(r.arv)}</td>
                        <td className="text-right">{rs(r.holding_tax)}</td>
                        <td className="text-right">{rs(r.total_paid)}</td>
                        <td className="pl-4">
                          {r.entered_by_name}, {new Date(r.entered_at).toLocaleDateString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}

        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-700">Recently entered old bills</h2>
          {!recent ? (
            <p className="text-sm text-slate-400">Loading…</p>
          ) : !recent.length ? (
            <p className="text-sm text-slate-400">None yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead className="text-left text-slate-400">
                <tr>
                  <th className="py-1">Holding</th>
                  <th>Bill</th>
                  <th>Years</th>
                  <th className="text-right">Total</th>
                  <th className="pl-4">Entered</th>
                </tr>
              </thead>
              <tbody>
                {recent.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="py-1">
                      <button onClick={() => open(r.holding_no)} className="font-mono text-nnm-blue underline">
                        {r.holding_no}
                      </button>{" "}
                      {r.owner_name}
                    </td>
                    <td>
                      <button onClick={() => viewProof(r.id, `Bill ${r.bill_no}`)} className="text-nnm-blue underline">
                        {r.bill_no}
                      </button>{" "}
                      ({r.bill_date})
                    </td>
                    <td>
                      {label(r.year_from)}
                      {r.year_to > r.year_from ? ` to ${label(r.year_to)}` : ""}
                    </td>
                    <td className="text-right">{rs(r.total_paid)}</td>
                    <td className="pl-4">
                      {r.entered_by_name}, {new Date(r.entered_at).toLocaleDateString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </main>
      {viewer &&
        (viewer.image ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={() => setViewer(null)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={viewer.url} alt={viewer.title} className="max-h-full max-w-full rounded bg-white" />
          </div>
        ) : (
          <PdfViewerDialog
            url={viewer.url}
            title={viewer.title}
            onClose={() => {
              URL.revokeObjectURL(viewer.url);
              setViewer(null);
            }}
          />
        ))}
    </div>
  );
}
