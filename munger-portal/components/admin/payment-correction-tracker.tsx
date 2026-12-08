"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Clock, Loader2 } from "lucide-react";
import { paymentCorrectionCall } from "@/lib/payment-correction-api";

interface Flagged {
  holding_no: string;
  owner_name: string | null;
  ward: string | null;
  tax_paid_till_year: string | null;
  receipt_no: string;
  txn_date: string;
  amount: number;
  pending: boolean;
}
interface PendingHolding {
  holding_no: string;
  owner_name: string | null;
  ward: string | null;
  corrections: number;
  since: string;
  receipts: string;
}

const dmy = (iso: string) => iso.split("-").reverse().join("-");

/**
 * Property-wise report: two buttons to track payment corrections - holdings whose latest payment does not say the year it
 * paid for (flagged for correction), and holdings with corrections waiting for the Municipal Commissioner. Each holding
 * opens its report, where the receipt is corrected / approved.
 */
export function PaymentCorrectionTracker({ ward }: { ward?: string }) {
  const [flagged, setFlagged] = useState<Flagged[] | null>(null);
  const [pending, setPending] = useState<PendingHolding[] | null>(null);
  const [open, setOpen] = useState<"flagged" | "pending" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setFlagged(null);
    paymentCorrectionCall<{ holdings: Flagged[] }>("GET", `/flagged-holdings${ward ? `?ward=${encodeURIComponent(ward)}` : ""}`)
      .then((r) => setFlagged(r.holdings))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  }, [ward]);
  useEffect(() => {
    paymentCorrectionCall<{ holdings: PendingHolding[] }>("GET", "/pending-holdings")
      .then((r) => setPending(r.holdings))
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load."));
  }, []);

  const btn = (key: "flagged" | "pending", tone: string, icon: React.ReactNode, text: string, n: number | null) => (
    <button
      onClick={() => setOpen(open === key ? null : key)}
      className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-semibold ${open === key ? "ring-2 ring-offset-1" : ""} ${tone}`}
    >
      {icon} {text}{" "}
      <span className="rounded-full bg-white/80 px-2 text-xs">{n === null ? <Loader2 className="inline h-3 w-3 animate-spin" /> : n}</span>
    </button>
  );
  const link = (h: string) => (
    <a
      href={`/admin/property-wise-report/${encodeURIComponent(h)}`}
      target="_blank"
      rel="noreferrer"
      className="font-mono text-nnm-blue underline"
    >
      {h}
    </a>
  );

  return (
    <section className="mb-6">
      <div className="flex flex-wrap gap-2">
        {btn(
          "flagged",
          "border-red-300 bg-red-50 text-red-800",
          <AlertTriangle className="h-4 w-4" />,
          `Last payment without year${ward ? ` (ward ${ward})` : ""}`,
          flagged?.length ?? null,
        )}
        {btn(
          "pending",
          "border-amber-300 bg-amber-50 text-amber-800",
          <Clock className="h-4 w-4" />,
          "Corrections waiting for Commissioner",
          pending?.length ?? null,
        )}
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}

      {open === "flagged" && flagged && (
        <div className="mt-3 overflow-x-auto rounded-xl border border-red-200 bg-white">
          <p className="px-4 pt-3 text-xs text-slate-500">
            The latest payment of these holdings does not say which year it paid for. Open the holding and use &quot;Enter year paid
            for&quot; against the receipt (sent to the Municipal Commissioner for approval).
          </p>
          <table className="mt-2 w-full text-xs">
            <thead className="bg-slate-50 text-left uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Holding</th>
                <th className="px-4 py-2">Ward</th>
                <th className="px-4 py-2">Tax paid till</th>
                <th className="px-4 py-2">Last receipt</th>
                <th className="px-4 py-2 text-right">Amount</th>
                <th className="px-4 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {flagged.map((f) => (
                <tr key={f.holding_no} className="border-t border-slate-100">
                  <td className="px-4 py-1.5">
                    {link(f.holding_no)} <span className="text-slate-500">{f.owner_name}</span>
                  </td>
                  <td className="px-4 py-1.5">{f.ward ?? "-"}</td>
                  <td className="px-4 py-1.5">{f.tax_paid_till_year ?? "blank"}</td>
                  <td className="px-4 py-1.5">
                    {f.receipt_no} ({dmy(f.txn_date)})
                  </td>
                  <td className="px-4 py-1.5 text-right">₹{f.amount.toLocaleString("en-IN")}</td>
                  <td className="px-4 py-1.5">
                    {f.pending ? (
                      <span className="text-amber-700">Correction waiting</span>
                    ) : (
                      <span className="text-red-700">To correct</span>
                    )}
                  </td>
                </tr>
              ))}
              {!flagged.length && (
                <tr>
                  <td colSpan={6} className="px-4 py-4 text-center text-slate-400">
                    None - every holding&apos;s latest payment records its year.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {open === "pending" && pending && (
        <div className="mt-3 overflow-x-auto rounded-xl border border-amber-200 bg-white">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-left uppercase text-slate-500">
              <tr>
                <th className="px-4 py-2">Holding</th>
                <th className="px-4 py-2">Ward</th>
                <th className="px-4 py-2">Receipts</th>
                <th className="px-4 py-2">Corrections</th>
                <th className="px-4 py-2">Waiting since</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.holding_no} className="border-t border-slate-100">
                  <td className="px-4 py-1.5">
                    {link(p.holding_no)} <span className="text-slate-500">{p.owner_name}</span>
                  </td>
                  <td className="px-4 py-1.5">{p.ward ?? "-"}</td>
                  <td className="px-4 py-1.5">{p.receipts}</td>
                  <td className="px-4 py-1.5">{p.corrections}</td>
                  <td className="px-4 py-1.5">{new Date(p.since).toLocaleDateString("en-IN")}</td>
                </tr>
              ))}
              {!pending.length && (
                <tr>
                  <td colSpan={5} className="px-4 py-4 text-center text-slate-400">
                    No correction is waiting.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
