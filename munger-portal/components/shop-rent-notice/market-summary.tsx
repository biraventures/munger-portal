"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { fetchMarketSummary, type MarketSummaryRow } from "@/lib/shop-rent-notice-api";

/** Market - total shops - agreement document uploaded (saved) - awaiting the Commissioner's approval - no agreement document (click a market to pick it). */
export function MarketSummaryTable({ onPick, picked }: { onPick?: (market: string) => void; picked?: string | null }) {
  const [rows, setRows] = useState<MarketSummaryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMarketSummary()
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the market-wise summary."));
  }, []);

  if (error)
    return (
      <div role="alert" className="mb-6 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
        <AlertCircle className="h-4 w-4 shrink-0" /> {error}
      </div>
    );
  if (!rows)
    return (
      <p className="mb-6 flex items-center gap-2 text-sm text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading market-wise summary…
      </p>
    );

  const sum = (k: keyof Omit<MarketSummaryRow, "market">) => rows.reduce((t, r) => t + r[k], 0);
  return (
    <section className="mb-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <h2 className="px-4 pt-3 text-sm font-semibold text-slate-700">Market-wise Summary</h2>
      <table className="mt-2 w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
          <tr>
            <th className="px-4 py-2">Market</th>
            <th className="px-4 py-2 text-right">Total shops</th>
            <th className="px-4 py-2 text-right">Agreement document uploaded</th>
            <th className="px-4 py-2 text-right">Awaiting Commissioner&apos;s approval</th>
            <th className="px-4 py-2 text-right">No agreement document</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.market}
              onClick={onPick ? () => onPick(r.market) : undefined}
              className={`border-t border-slate-100 ${onPick ? "cursor-pointer hover:bg-slate-50" : ""} ${picked === r.market ? "bg-blue-50" : ""}`}
            >
              <td className="px-4 py-2 font-medium text-slate-800">{r.market}</td>
              <td className="px-4 py-2 text-right">{r.total}</td>
              <td className="px-4 py-2 text-right text-green-700">{r.with_document}</td>
              <td className="px-4 py-2 text-right text-amber-700">{r.awaiting_approval}</td>
              <td className="px-4 py-2 text-right text-red-700">{r.without_document}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-slate-200 bg-slate-50 font-semibold">
            <td className="px-4 py-2">Total</td>
            <td className="px-4 py-2 text-right">{sum("total")}</td>
            <td className="px-4 py-2 text-right">{sum("with_document")}</td>
            <td className="px-4 py-2 text-right">{sum("awaiting_approval")}</td>
            <td className="px-4 py-2 text-right">{sum("without_document")}</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
