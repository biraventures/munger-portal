"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { AttendanceHeader } from "@/components/attendance/attendance-header";
import { useAttendanceGuard } from "@/lib/use-attendance-guard";
import { call } from "@/lib/enforcement-api";
import { WARDS } from "@/lib/new-holding-api";
import { ErrorLine, fmtDateTime, inputClass } from "@/components/enforcement/parts";

// Register of every encroachment / mobile court fine - imposed and collected on the POS machine - for everyone in the
// workflow (field staff: the fines of their own cases).
const ROLES = [
  "city_manager",
  "apswmo",
  "encroachment_staff",
  "mobile_court_staff",
  "enforcement_nodal",
  "municipal_commissioner",
  "deputy_municipal_commissioner",
  "attendance_admin",
] as const;

interface FineRow {
  id: number;
  fine_no: string;
  module: "encroachment" | "mobile_court";
  fine_kind: "instant" | "after_notice";
  case_id: number;
  case_no: string;
  payer_name: string;
  payer_phone: string;
  violation_type: string;
  amount: number;
  legal_basis: string;
  imposed_by_name: string;
  imposed_at: string;
  status: "paid" | "unpaid";
  pos_txn_ref: string | null;
  paid_at: string | null;
  payment_recorded_by: string | null;
  ward: string | null;
}
interface Totals {
  imposed: number;
  imposed_amount: number;
  paid: number;
  paid_amount: number;
  unpaid: number;
  unpaid_amount: number;
  instant: number;
  after_notice: number;
}

const rs = (n: number) => `Rs ${Number(n).toLocaleString("en-IN")}`;

export default function EnforcementFinesPage() {
  const user = useAttendanceGuard([...ROLES]);
  const [f, setF] = useState({ module: "", status: "", kind: "", from: "", to: "", q: "", ward: "" });
  const [data, setData] = useState<{ fines: FineRow[]; totals: Totals; modules: string[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v));
      setData(await call("GET", `/enforcement/fines?${p}`));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the fines.");
    }
  }, [f]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  if (!user) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading...</div>;

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const csv = () => {
    if (!data) return;
    const head = [
      "Fine no.",
      "Date",
      "Module",
      "Kind",
      "Case no.",
      "Ward",
      "Payer",
      "Phone",
      "Violation",
      "Amount",
      "Act / section",
      "Imposed by",
      "Status",
      "POS ref",
      "Paid at",
      "Recorded by",
    ];
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = data.fines.map((r) =>
      [
        r.fine_no,
        fmtDateTime(r.imposed_at),
        r.module === "encroachment" ? "Encroachment" : "Mobile court",
        r.fine_kind === "instant" ? "Instant" : "After notice",
        r.case_no,
        r.ward,
        r.payer_name,
        r.payer_phone,
        r.violation_type,
        r.amount,
        r.legal_basis,
        r.imposed_by_name,
        r.status,
        r.pos_txn_ref,
        r.paid_at ? fmtDateTime(r.paid_at) : "",
        r.payment_recorded_by,
      ]
        .map(esc)
        .join(","),
    );
    const url = URL.createObjectURL(new Blob([[head.map(esc).join(","), ...lines].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `enforcement-fines-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  const t = data?.totals;

  return (
    <div className="min-h-screen bg-slate-50">
      <AttendanceHeader user={user} />
      <main className="mx-auto max-w-6xl space-y-4 px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Fines &amp; Collections</h1>
            <p className="text-sm text-slate-500">
              Every fine imposed - instant (on the spot) or after the notice period - and its collection on the POS machine (the POS slip is
              the receipt).
            </p>
          </div>
          <button
            onClick={csv}
            disabled={!data?.fines.length}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" /> Download (Excel / CSV)
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-4 lg:grid-cols-7">
          {data && data.modules.length > 1 && (
            <select value={f.module} onChange={set("module")} className={inputClass}>
              <option value="">Both modules</option>
              <option value="encroachment">Encroachment</option>
              <option value="mobile_court">Mobile court</option>
            </select>
          )}
          <select value={f.status} onChange={set("status")} className={inputClass}>
            <option value="">Collected and not collected</option>
            <option value="paid">Collected</option>
            <option value="unpaid">Not yet collected</option>
          </select>
          <select value={f.kind} onChange={set("kind")} className={inputClass}>
            <option value="">Instant and after notice</option>
            <option value="instant">Instant fines</option>
            <option value="after_notice">After notice</option>
          </select>
          <input type="date" value={f.from} onChange={set("from")} className={inputClass} title="From" />
          <input type="date" value={f.to} onChange={set("to")} className={inputClass} title="To" />
          <select value={f.ward} onChange={set("ward")} className={inputClass}>
            <option value="">All wards</option>
            {WARDS.map((w) => (
              <option key={w} value={w}>
                Ward {w}
              </option>
            ))}
          </select>
          <input value={f.q} onChange={set("q")} placeholder="Name, phone no., fine / case no., POS ref" className={inputClass} />
        </div>

        {t && (
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-white p-3">
              <p className="text-xs text-slate-500">
                Fines imposed ({t.instant} instant, {t.after_notice} after notice)
              </p>
              <p className="text-xl font-semibold text-slate-900">
                {t.imposed} - {rs(t.imposed_amount)}
              </p>
            </div>
            <div className="rounded-lg border border-green-200 bg-green-50 p-3">
              <p className="text-xs text-slate-500">Collected (POS)</p>
              <p className="text-xl font-semibold text-green-700">
                {t.paid} - {rs(t.paid_amount)}
              </p>
            </div>
            <div className={`rounded-lg border p-3 ${t.unpaid ? "border-red-200 bg-red-50" : "border-slate-200 bg-white"}`}>
              <p className="text-xs text-slate-500">Not yet collected</p>
              <p className={`text-xl font-semibold ${t.unpaid ? "text-red-700" : "text-slate-400"}`}>
                {t.unpaid} - {rs(t.unpaid_amount)}
              </p>
            </div>
          </div>
        )}

        <ErrorLine message={error} />
        {!data ? (
          <p className="text-sm text-slate-400">Loading...</p>
        ) : data.fines.length === 0 ? (
          <p className="text-sm text-slate-500">No fines found.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="p-2">Fine no. / date</th>
                  <th className="p-2">Case</th>
                  <th className="p-2">Payer</th>
                  <th className="p-2">Violation</th>
                  <th className="p-2 text-right">Amount</th>
                  <th className="p-2">Imposed by</th>
                  <th className="p-2">Collection</th>
                </tr>
              </thead>
              <tbody>
                {data.fines.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100 align-top">
                    <td className="p-2">
                      <div className="font-mono text-xs font-semibold">{r.fine_no}</div>
                      <div className="text-xs text-slate-500">{fmtDateTime(r.imposed_at)}</div>
                      <span
                        className={`mt-0.5 inline-block rounded px-1.5 py-0.5 text-[11px] ${r.fine_kind === "instant" ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}
                      >
                        {r.fine_kind === "instant" ? "Instant" : "After notice"}
                      </span>
                    </td>
                    <td className="p-2">
                      <Link
                        href={`/attendance/${r.module === "encroachment" ? "encroachment" : "mobile-court"}/${r.case_id}`}
                        className="font-mono text-xs text-nnm-blue underline"
                      >
                        {r.case_no}
                      </Link>
                      <div className="text-xs text-slate-500">
                        {r.module === "encroachment" ? "Encroachment" : "Mobile court"}
                        {r.ward ? `, Ward ${r.ward}` : ""}
                      </div>
                    </td>
                    <td className="p-2">
                      {r.payer_name}
                      <div className="text-xs text-slate-500">{r.payer_phone}</div>
                    </td>
                    <td className="p-2 text-xs">
                      {r.violation_type}
                      <div className="text-slate-500">{r.legal_basis}</div>
                    </td>
                    <td className="p-2 text-right font-semibold">{rs(r.amount)}</td>
                    <td className="p-2 text-xs">{r.imposed_by_name}</td>
                    <td className="p-2 text-xs">
                      {r.status === "paid" ? (
                        <>
                          <b className="text-green-700">Collected</b> {fmtDateTime(r.paid_at)}
                          <div>POS ref {r.pos_txn_ref}</div>
                          <div className="text-slate-500">by {r.payment_recorded_by}</div>
                        </>
                      ) : (
                        <b className="text-red-700">Not yet collected</b>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
