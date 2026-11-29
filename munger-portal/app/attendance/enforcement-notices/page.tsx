"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { AttendanceHeader } from "@/components/attendance/attendance-header";
import { useAttendanceGuard } from "@/lib/use-attendance-guard";
import { call } from "@/lib/enforcement-api";
import { ErrorLine, fmtDateTime, inputClass, primaryBtn } from "@/components/enforcement/parts";
import { NoticeSheets, noticeKey as key, type EnforcementNotice } from "@/components/enforcement/notice-sheets";

// Notices generated when an encroachment / mobile court case is reported, issued in the name of the City Manager.
// Printed two to an A4 sheet, each with a receiving strip: City Manager, Nodal, field staff (their own cases), APSWMO.
const ROLES = ["city_manager", "enforcement_nodal", "encroachment_staff", "mobile_court_staff", "apswmo"] as const;

const KIND_LABEL: Record<EnforcementNotice["kind"], string> = {
  temporary: "Encroachment - temporary",
  permanent: "Encroachment - permanent",
  mobile_court: "Mobile court",
};
const period = (h: number) => (h > 24 && h % 24 === 0 ? `${h / 24} days` : `${h} hours`);

export default function EnforcementNoticesPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading...</div>}>
      <NoticesPage />
    </Suspense>
  );
}

function NoticesPage() {
  const user = useAttendanceGuard([...ROLES]);
  const params = useSearchParams();
  const [show, setShow] = useState<"unprinted" | "all">(params.get("q") ? "all" : "unprinted");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [list, setList] = useState<EnforcementNotice[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [printing, setPrinting] = useState<EnforcementNotice[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams({ show, q });
      const r = await call<{ notices: EnforcementNotice[] }>("GET", `/enforcement/notices?${p}`);
      setList(r.notices);
      setPicked(new Set(r.notices.filter((n) => n.printedCount === 0).map(key)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the notices.");
    }
  }, [show, q]);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // Print once the chosen notices are on the page, then count them as printed.
  useEffect(() => {
    if (!printing.length) return;
    const t = setTimeout(async () => {
      window.print();
      try {
        await call("POST", "/enforcement/notices/printed", { items: printing.map((n) => ({ module: n.module, noticeId: n.noticeId })) });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Printed, but could not record it.");
      }
      setPrinting([]);
      load();
    }, 300);
    return () => clearTimeout(t);
  }, [printing, load]);

  if (!user) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading...</div>;

  const chosen = (list ?? []).filter((n) => picked.has(key(n)));
  const toggle = (n: EnforcementNotice) =>
    setPicked((s) => {
      const x = new Set(s);
      if (x.has(key(n))) x.delete(key(n));
      else x.add(key(n));
      return x;
    });

  return (
    <div className="min-h-screen bg-slate-50 print:bg-white">
      <div className="print:hidden">
        <AttendanceHeader user={user} />
        <main className="mx-auto max-w-4xl space-y-4 px-4 py-8">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Encroachment / Mobile Court Notices</h1>
            <p className="mt-1 text-sm text-slate-500">
              A notice is generated as soon as a case is reported. Print them - two to an A4 sheet, each with a receiving strip - put them
              up for the City Manager&apos;s signature and serve them. The time given runs from service: upload the signed receiving strip
              on the case.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {(["unprinted", "all"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setShow(s)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${show === s ? "bg-nnm-blue text-white" : "border border-slate-300 bg-white text-slate-600"}`}
              >
                {s === "unprinted" ? "Not printed yet" : "All open cases"}
              </button>
            ))}
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Case no., name, place"
              className={`${inputClass} w-auto flex-1`}
            />
          </div>
          <ErrorLine message={error} />
          {!list ? (
            <p className="text-sm text-slate-400">Loading...</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-slate-500">{show === "unprinted" ? "Every notice has been printed." : "No notices found."}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <button disabled={!chosen.length} onClick={() => setPrinting(chosen)} className={primaryBtn}>
                  <Printer className="h-4 w-4" /> Print {chosen.length} notice(s) - {Math.ceil(chosen.length / 2)} A4 sheet(s)
                </button>
                <button onClick={() => setPicked(new Set(list.map(key)))} className="text-sm text-nnm-blue underline">
                  Select all
                </button>
                <button onClick={() => setPicked(new Set())} className="text-sm text-nnm-blue underline">
                  Clear
                </button>
              </div>
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {list.map((n) => (
                  <li key={key(n)} className="flex items-start gap-3 p-3 text-sm">
                    <input type="checkbox" className="mt-1" checked={picked.has(key(n))} onChange={() => toggle(n)} />
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/attendance/${n.module === "encroachment" ? "encroachment" : "mobile-court"}/${n.caseId}`}
                          className="font-mono font-semibold text-nnm-blue underline"
                        >
                          {n.caseNo}
                        </Link>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{KIND_LABEL[n.kind]}</span>
                        <span className="text-xs text-slate-500">{period(n.periodHours)} from service</span>
                      </div>
                      <div className="text-slate-700">
                        {n.name} - {n.location}
                        {n.ward ? `, Ward ${n.ward}` : ""}
                      </div>
                      <div className="text-xs text-slate-500">
                        Generated {fmtDateTime(n.generatedAt)} ·{" "}
                        {n.printedCount ? (
                          `printed ${n.printedCount}x, last ${fmtDateTime(n.lastPrintedAt)} by ${n.lastPrintedBy ?? "-"}`
                        ) : (
                          <b className="text-red-700">not printed yet</b>
                        )}{" "}
                        · {n.servedAt ? <span className="text-green-700">served {fmtDateTime(n.servedAt)}</span> : "not served yet"}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </main>
      </div>
      <NoticeSheets notices={printing} />
    </div>
  );
}
