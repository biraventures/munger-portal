"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import type { ReportPayment } from "@/lib/admin-property-api";
import { assessmentYearOf, requestPaymentCorrections, yearLabel, type PaymentCorrectionItem } from "@/lib/payment-correction-api";

const inp = "w-full rounded-md border border-slate-300 px-3 py-2 text-sm";

/**
 * Tax Daroga, from the property report: correct a payment's date and / or record the year(s) it paid for. Sent for the
 * Municipal Commissioner's approval; nothing changes on the receipt until approved.
 */
export function PaymentCorrectionDialog({
  payment,
  yearMissing,
  onClose,
  onSent,
}: {
  payment: ReportPayment;
  yearMissing: boolean;
  onClose: () => void;
  onSent: (msg: string) => void;
}) {
  const recordedDate = new Date(payment.txn_date).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const current = assessmentYearOf(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }));
  const [newDate, setNewDate] = useState(recordedDate);
  const [setYear, setSetYear] = useState(yearMissing);
  const [from, setFrom] = useState(assessmentYearOf(recordedDate));
  const [to, setTo] = useState(assessmentYearOf(recordedDate));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const years = Array.from({ length: current - 1990 + 1 }, (_, i) => current - i);

  async function send() {
    setError(null);
    const items: PaymentCorrectionItem[] = [];
    if (newDate && newDate !== recordedDate) items.push({ receiptNo: payment.receipt_no, kind: "date", newDate, reason: reason.trim() });
    if (setYear) items.push({ receiptNo: payment.receipt_no, kind: "year", yearFrom: from, yearTo: to, reason: reason.trim() });
    if (!items.length) return setError("Change the date, or tick 'year paid for' and choose the year(s).");
    if (!reason.trim()) return setError("Write the reason (e.g. as per the counter register).");
    setBusy(true);
    try {
      const r = await requestPaymentCorrections(items);
      if (r.errors.length) throw new Error(r.errors.map((e) => e.error).join(" "));
      onSent(`Receipt ${payment.receipt_no}: correction sent to the Municipal Commissioner for approval.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not send.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4">
      <div role="dialog" aria-label="Correct payment" className="w-full max-w-md rounded-xl bg-white p-5 text-sm">
        <h3 className="mb-1 text-base font-semibold text-slate-900">Correct receipt {payment.receipt_no}</h3>
        <p className="mb-4 text-xs text-slate-500">
          ₹{Number(payment.amount_received).toLocaleString("en-IN")} · recorded on {recordedDate.split("-").reverse().join("-")}. The change
          is made only after the Municipal Commissioner approves it.
        </p>

        <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="pc-date">
          Date of the payment
        </label>
        <input
          id="pc-date"
          type="date"
          value={newDate}
          max={new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" })}
          onChange={(e) => setNewDate(e.target.value)}
          className={`${inp} mb-4`}
        />

        <label className="mb-2 flex items-center gap-2 text-xs font-medium text-slate-600">
          <input type="checkbox" checked={setYear} onChange={(e) => setSetYear(e.target.checked)} />
          {yearMissing ? "Year paid for (not recorded on this receipt)" : "Change the year paid for"}
        </label>
        {setYear && (
          <div className="mb-4 flex items-center gap-2">
            <select
              aria-label="Paid for from"
              value={from}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFrom(v);
                if (to < v) setTo(v);
              }}
              className={inp}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {yearLabel(y)}
                </option>
              ))}
            </select>
            <span className="text-xs text-slate-500">to</span>
            <select aria-label="Paid for to" value={to} onChange={(e) => setTo(Number(e.target.value))} className={inp}>
              {years
                .filter((y) => y >= from)
                .map((y) => (
                  <option key={y} value={y}>
                    {yearLabel(y)}
                  </option>
                ))}
            </select>
          </div>
        )}
        {setYear && (
          <p className="-mt-2 mb-4 text-[11px] text-slate-500">
            When approved, &quot;tax paid till&quot; moves to {yearLabel(to)} if this receipt follows on from the year already paid (no
            unpaid years in between).
          </p>
        )}

        <label className="mb-1 block text-xs font-medium text-slate-600" htmlFor="pc-reason">
          Reason
        </label>
        <input
          id="pc-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={1000}
          placeholder="e.g. as per the counter register"
          className={`${inp} mb-4`}
        />

        {error && <p className="mb-3 rounded-md border border-red-200 bg-red-50 p-2 text-xs text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="rounded-md border border-slate-300 px-4 py-2 text-slate-700">
            Cancel
          </button>
          <button
            onClick={send}
            disabled={busy}
            className="inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-4 py-2 font-semibold text-white disabled:opacity-60"
          >
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Send for approval
          </button>
        </div>
      </div>
    </div>
  );
}
