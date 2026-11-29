"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Printer } from "lucide-react";
import { AttendanceHeader } from "@/components/attendance/attendance-header";
import { useAttendanceGuard } from "@/lib/use-attendance-guard";
import { call } from "@/lib/enforcement-api";
import { WARDS } from "@/lib/new-holding-api";
import { ErrorLine, MediaUpload, MediaView, fmtDateTime, inputClass, primaryBtn } from "@/components/enforcement/parts";
import { NoticeSheets, noticeKey as key, type EnforcementNotice } from "@/components/enforcement/notice-sheets";

// Notices generated when an encroachment / mobile court case is reported, issued in the name of the City Manager
// (encroachment) or the APSWMO (mobile court).
// Printed two to an A4 sheet, each with a receiving strip: City Manager, Nodal, field staff (their own cases), APSWMO.
const ROLES = ["city_manager", "enforcement_nodal", "encroachment_staff", "mobile_court_staff", "apswmo"] as const;

type Show = "unprinted" | "unserved" | "served" | "all";
const SHOWS: [Show, string][] = [
  ["unprinted", "Not printed yet"],
  ["unserved", "Not served yet"],
  ["served", "Notices served"],
  ["all", "All open cases"],
];
/** Who serves the notices and uploads the signed receiving strip. */
const SERVERS: Record<EnforcementNotice["module"], string[]> = {
  encroachment: ["encroachment_staff", "city_manager"],
  mobile_court: ["mobile_court_staff", "apswmo"],
};

/** Upload the signed receiving strip: marks the notice served, and the time given runs from now. */
function ServeInline({ n, onDone }: { n: EnforcementNotice; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [media, setMedia] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!open)
    return (
      <button onClick={() => setOpen(true)} className="mt-1 text-xs font-semibold text-nnm-blue underline">
        Upload signed receiving strip (notice served)
      </button>
    );
  async function save() {
    if (!media) return;
    setBusy(true);
    setError(null);
    try {
      if (n.module === "mobile_court") await call("POST", `/mobile-court/cases/${n.caseId}/notice/served`, { receiptMediaId: media });
      else if (n.kind === "temporary")
        await call("POST", `/encroachment/cases/${n.caseId}/notice/temporary`, { proofMode: "notice_photo", proofMediaId: media });
      else await call("POST", `/encroachment/cases/${n.caseId}/notice/permanent/served`, { signedCopyMediaId: media });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2">
      <MediaUpload
        required
        label="Photo of the receiving strip signed by the encroacher / violator (if refused: photo of the notice handed over / affixed)"
        module={n.module}
        purpose="notice_receipt"
        accept="image/*,application/pdf"
        onUploaded={(m) => setMedia(m ? m.id : null)}
      />
      <button disabled={!media || busy} onClick={save} className={`${primaryBtn} mt-2`}>
        {busy ? "Saving..." : "Mark served"}
      </button>
      <ErrorLine message={error} />
    </div>
  );
}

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
  const [show, setShow] = useState<Show>(params.get("q") ? "all" : "unprinted");
  const [q, setQ] = useState(params.get("q") ?? "");
  const [ward, setWard] = useState("");
  const [list, setList] = useState<EnforcementNotice[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [printing, setPrinting] = useState<EnforcementNotice[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams({ show, q, ward });
      const r = await call<{ notices: EnforcementNotice[] }>("GET", `/enforcement/notices?${p}`);
      setList(r.notices);
      setPicked(new Set(show === "served" ? [] : r.notices.filter((n) => n.printedCount === 0).map(key)));
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load the notices.");
    }
  }, [show, q, ward]);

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
              up for signature (encroachment: City Manager; mobile court: APSWMO) and serve them. The time given runs from service: upload
              the signed receiving strip on the case.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {SHOWS.map(([s, label]) => (
              <button
                key={s}
                onClick={() => setShow(s)}
                className={`rounded-full px-4 py-1.5 text-sm font-semibold ${show === s ? "bg-nnm-blue text-white" : "border border-slate-300 bg-white text-slate-600"}`}
              >
                {label}
              </button>
            ))}
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Name, phone no., case no. or place"
              className={`${inputClass} w-auto flex-1`}
            />
            <select value={ward} onChange={(e) => setWard(e.target.value)} className={`${inputClass} w-auto`}>
              <option value="">All wards</option>
              {WARDS.map((w) => (
                <option key={w} value={w}>
                  Ward {w}
                </option>
              ))}
            </select>
          </div>
          <ErrorLine message={error} />
          {!list ? (
            <p className="text-sm text-slate-400">Loading...</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-slate-500">
              {show === "unprinted"
                ? "Every notice has been printed."
                : show === "unserved"
                  ? "Every notice has been served."
                  : "No notices found."}
            </p>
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
                        ·{" "}
                        {n.servedAt ? (
                          <span className="text-green-700">
                            served {fmtDateTime(n.servedAt)}
                            {n.servedBy ? ` by ${n.servedBy}` : ""}
                          </span>
                        ) : (
                          "not served yet"
                        )}
                      </div>
                      {n.receiptLink && (
                        <div className="mt-1">
                          <MediaView link={n.receiptLink} kind="any" label="Signed receiving strip" />
                        </div>
                      )}
                      {!n.servedAt && SERVERS[n.module].includes(user.role) && <ServeInline n={n} onDone={load} />}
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
