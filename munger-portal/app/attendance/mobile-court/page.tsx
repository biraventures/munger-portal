"use client";

import { useCallback, useEffect, useState } from "react";
import { WARDS } from "@/lib/new-holding-api";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AttendanceHeader } from "@/components/attendance/attendance-header";
import { useAttendanceGuard } from "@/lib/use-attendance-guard";
import { call, type MikingVideo, type MobileCourtCaseSummary } from "@/lib/enforcement-api";
import { Card, ErrorLine, GpsField, MediaUpload, MediaView, StatusPill, STATUS_LABELS, fmtDate, fmtDateTime, inputClass, labelClass, primaryBtn } from "@/components/enforcement/parts";

const ROLES = ["apswmo", "mobile_court_staff", "city_manager", "municipal_commissioner", "deputy_municipal_commissioner", "attendance_admin", "enforcement_nodal"] as const;

export default function MobileCourtPage() {
  const user = useAttendanceGuard([...ROLES]);
  const [tab, setTab] = useState<"cases" | "videos">("cases");
  const [types, setTypes] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [ward, setWard] = useState("");
  const [cases, setCases] = useState<MobileCourtCaseSummary[] | null>(null);
  const [summary, setSummary] = useState<McSummary | null>(null);
  const [videos, setVideos] = useState<MikingVideo[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const canWrite = user?.role === "apswmo" || user?.role === "mobile_court_staff";

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams({ status, q, ward });
      const [c, v] = await Promise.all([
        call<{ cases: MobileCourtCaseSummary[]; summary: McSummary }>("GET", `/mobile-court/cases?${p}`),
        call<{ videos: MikingVideo[] }>("GET", "/mobile-court/miking-videos"),
      ]);
      setCases(c.cases);
      setSummary(c.summary);
      setVideos(v.videos);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load.");
    }
  }, [status, q, ward]);

  useEffect(() => { if (user) { load(); call<{ violationTypes: string[] }>("GET", "/mobile-court/options").then((o) => setTypes(o.violationTypes)).catch(() => {}); } }, [user, load]);

  if (!user) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading...</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <AttendanceHeader user={user} />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">Mobile Court</h1>
          {canWrite && tab === "cases" && <button className={primaryBtn} onClick={() => setShowForm((v) => !v)}><Plus className="h-4 w-4" /> Record violation</button>}
        </div>
        <div className="flex gap-2">
          {([["cases", "Cases"], ["videos", "Miking videos"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${tab === k ? "bg-nnm-blue text-white" : "border border-slate-300 bg-white text-slate-600"}`}>{l}</button>
          ))}
        </div>
        <ErrorLine message={error} />

        {tab === "cases" ? (
          <>
            {showForm && canWrite && <NewViolation types={types} onDone={() => { setShowForm(false); load(); }} />}
            {summary && <McStepSummary summary={summary} status={status} onPick={setStatus} />}
            <div className="flex flex-wrap gap-2">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone no., case no. or place" className={`${inputClass} flex-1`} />
              <select value={ward} onChange={(e) => setWard(e.target.value)} className={`${inputClass} w-auto`}>
                <option value="">All wards</option>
                {WARDS.map((w) => <option key={w} value={w}>Ward {w}{summary?.wards?.includes(w) ? "" : " (no cases)"}</option>)}
              </select>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} w-auto`}>
                <option value="">All statuses</option>
                {["recorded", "noticed", "complied", "violated_again", "fined", "closed"].map((k) => <option key={k} value={k}>{STATUS_LABELS[k] ?? k}</option>)}
              </select>
            </div>
            {!cases ? <p className="text-sm text-slate-400">Loading...</p> : cases.length === 0 ? <p className="text-sm text-slate-500">No cases found.</p> : (
              <ul className="space-y-2">
                {cases.map((c) => (
                  <li key={c.id}>
                    <Link href={`/attendance/mobile-court/${c.id}`} className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-nnm-blue">
                      <div className="flex items-center justify-between gap-2"><span className="font-mono text-sm font-semibold">{c.case_no}</span><StatusPill status={c.status} /></div>
                      <div className="mt-1 text-sm text-slate-700">{c.violator_name} - {c.violator_phone}</div>
                      <div className="text-xs text-slate-500">{c.violation_type} - {c.location_text} - {fmtDateTime(c.created_at)}</div>
                      {c.rectify_by && c.status === "noticed" && <div className="mt-1 text-xs text-amber-700">Rectify by {fmtDate(c.rectify_by)}</div>}
                      {c.fine_status && <div className="mt-1 text-xs text-red-700">Fine {c.fine_status}</div>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <Videos videos={videos} canWrite={canWrite} onDone={load} />
        )}
      </main>
    </div>
  );
}

interface McSummary {
  wards?: string[];
  counts: Record<string, number>;
  awaitingService: number;
  periodOver: number;
  fines: { imposed: number; imposedAmount: number; paid: number; paidAmount: number; unpaid: number; unpaidAmount: number; instant: number; afterNotice: number };
}

const MC_STEPS: { status: string; label: string; next: string | null }[] = [
  { status: "noticed", label: "Notice generated / served", next: "Serve notice; re-inspect when the time is over" },
  { status: "violated_again", label: "Still at fault after notice", next: "Enter the fine" },
  { status: "fined", label: "Fined", next: "Collect on POS, record reference" },
  { status: "complied", label: "Complied", next: null },
  { status: "closed", label: "Closed", next: null },
  { status: "recorded", label: "Recorded (older cases)", next: "APSWMO: issue notice" },
];

function McStepSummary({ summary, status, onPick }: { summary: McSummary; status: string; onPick: (s: string) => void }) {
  const total = Object.values(summary.counts).reduce((a, b) => a + b, 0);
  const rs = (n: number) => `Rs ${Number(n).toLocaleString("en-IN")}`;
  const f = summary.fines;
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">Cases at each step - {total.toLocaleString("en-IN")} in all</h2>
        <Link href="/attendance/enforcement-fines" className="text-xs font-semibold text-nnm-blue underline">Fines &amp; collections register</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {MC_STEPS.filter((s) => s.status !== "recorded" || summary.counts.recorded).map((s) => {
          const n = summary.counts[s.status] ?? 0;
          const alert =
            s.status === "noticed" && summary.periodOver ? `${summary.periodOver} past rectify time - re-inspect` : s.status === "violated_again" && n ? "fine to be entered" : null;
          return (
            <button
              key={s.status}
              onClick={() => onPick(status === s.status ? "" : s.status)}
              className={`rounded-lg border p-3 text-left ${status === s.status ? "border-nnm-blue ring-2 ring-nnm-blue/20" : alert ? "border-red-300" : "border-slate-200"} ${alert ? "bg-red-50" : "bg-white"}`}
            >
              <p className="text-xs text-slate-500">{s.label}</p>
              <p className={`text-xl font-semibold ${alert ? "text-red-700" : n ? "text-slate-900" : "text-slate-400"}`}>{n.toLocaleString("en-IN")}</p>
              {alert && <p className="text-xs font-semibold text-red-700">{alert}</p>}
              {s.status === "noticed" && summary.awaitingService > 0 && <p className="text-xs text-amber-700">{summary.awaitingService} not served yet</p>}
              {s.next && n > 0 && <p className="mt-0.5 text-[11px] leading-tight text-slate-500">Next - {s.next}</p>}
            </button>
          );
        })}
        <div className="col-span-2 rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-xs text-slate-500">Fines - {f.imposed} imposed ({f.instant} instant, {f.afterNotice} after notice), {rs(f.imposedAmount)}</p>
          <p className="text-sm font-semibold text-green-700">Collected: {f.paid} - {rs(f.paidAmount)}</p>
          <p className={`text-sm font-semibold ${f.unpaid ? "text-red-700" : "text-slate-400"}`}>Not yet collected: {f.unpaid} - {rs(f.unpaidAmount)}</p>
        </div>
      </div>
    </section>
  );
}

function NewViolation({ types, onDone }: { types: string[]; onDone: () => void }) {
  const [f, setF] = useState({ violatorName: "", violatorPhone: "", violatorEmail: "", violationType: "", description: "", ward: "", locationText: "", rectifyHours: "72" });
  // Fine on the spot instead of a notice - collected on the POS machine.
  const [instant, setInstant] = useState(false);
  const [fine, setFine] = useState({ amount: "", legalBasis: "Bihar Municipal Act, 2007 / Solid Waste Management Bye-laws", reason: "" });
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!gps) { setError("Capture the GPS location."); return; }
    setBusy(true);
    setError(null);
    try {
      await call("POST", "/mobile-court/cases", { ...f, rectifyHours: Number(f.rectifyHours), instantFine: instant ? { amount: Number(fine.amount), legalBasis: fine.legalBasis, reason: fine.reason } : null, description: f.description || null, ward: f.ward || null, latitude: gps.lat, longitude: gps.lng, evidenceMediaId: photo });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally { setBusy(false); }
  }
  return (
    <Card title="Record violation">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div><label className={labelClass}>Violator name</label><input required value={f.violatorName} onChange={set("violatorName")} className={inputClass} /></div>
        <div><label className={labelClass}>Phone</label><input required inputMode="tel" value={f.violatorPhone} onChange={set("violatorPhone")} className={inputClass} /></div>
        <div><label className={labelClass}>Email</label><input required type="email" value={f.violatorEmail} onChange={set("violatorEmail")} className={inputClass} /></div>
        <div><label className={labelClass}>Type of violation</label>
          <select required value={f.violationType} onChange={set("violationType")} className={inputClass}><option value="">Select...</option>{types.map((t) => <option key={t}>{t}</option>)}</select></div>
        <div className="sm:col-span-2 rounded-md border border-slate-200 p-3">
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={!instant} onChange={() => setInstant(false)} /> Give notice to rectify</label>
            <label className="flex items-center gap-2"><input type="radio" checked={instant} onChange={() => setInstant(true)} /> <b>Instant fine</b> (no notice)</label>
          </div>
          {!instant ? (
            <div className="mt-2"><label className={labelClass}>Time to rectify (on the notice)</label>
              <select required value={f.rectifyHours} onChange={set("rectifyHours")} className={`${inputClass} sm:w-60`}><option value="24">24 hours</option><option value="72">3 days</option></select></div>
          ) : (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div><label className={labelClass}>Fine amount (Rs)</label><input required type="number" min="1" step="1" value={fine.amount} onChange={(e) => setFine({ ...fine, amount: e.target.value })} className={inputClass} /></div>
              <div><label className={labelClass}>Act / section</label><input required minLength={5} value={fine.legalBasis} onChange={(e) => setFine({ ...fine, legalBasis: e.target.value })} className={inputClass} /></div>
              <div className="sm:col-span-2"><label className={labelClass}>Reason</label><input required minLength={5} value={fine.reason} onChange={(e) => setFine({ ...fine, reason: e.target.value })} className={inputClass} placeholder="e.g. caught burning waste on the road" /></div>
              <p className="sm:col-span-2 text-xs text-slate-500">Collect the fine on the POS machine; its slip is the receipt. Then open the case and record the POS transaction reference.</p>
            </div>
          )}
        </div>
        <div><label className={labelClass}>Ward</label><select value={f.ward} onChange={set("ward")} className={inputClass}><option value="">Select ward...</option>{WARDS.map((w) => <option key={w} value={w}>Ward {w}</option>)}</select></div>
        <div><label className={labelClass}>Location / landmark</label><input required value={f.locationText} onChange={set("locationText")} className={inputClass} /></div>
        <div className="sm:col-span-2"><label className={labelClass}>Details (optional)</label><textarea rows={2} value={f.description} onChange={set("description")} className={inputClass} /></div>
        <div className="sm:col-span-2"><GpsField lat={gps?.lat ?? null} lng={gps?.lng ?? null} onChange={(lat, lng) => setGps({ lat, lng })} /></div>
        <div className="sm:col-span-2"><MediaUpload label="Photo evidence" module="mobile_court" purpose="violation_evidence" accept="image/*" lat={gps?.lat} lng={gps?.lng} onUploaded={(m) => setPhoto(m ? m.id : null)} /></div>
        <div className="sm:col-span-2"><button disabled={busy} className={primaryBtn}>{busy ? "Saving..." : "Save"}</button><ErrorLine message={error} /></div>
      </form>
    </Card>
  );
}

function Videos({ videos, canWrite, onDone }: { videos: MikingVideo[] | null; canWrite: boolean; onDone: () => void }) {
  const [f, setF] = useState({ title: "", areaText: "", ward: "", recordedOn: new Date().toISOString().slice(0, 10), messageText: "" });
  const [media, setMedia] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!media) return;
    setBusy(true);
    setError(null);
    try {
      await call("POST", "/mobile-court/miking-videos", { ...f, ward: f.ward || null, messageText: f.messageText || null, mediaId: media });
      setF({ ...f, title: "", areaText: "", messageText: "" });
      setMedia(null);
      onDone();
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save."); } finally { setBusy(false); }
  }
  return (
    <>
      {canWrite && (
        <Card title="Add miking video">
          <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <div><label className={labelClass}>Title</label><input required value={f.title} onChange={set("title")} className={inputClass} /></div>
            <div><label className={labelClass}>Area covered</label><input required value={f.areaText} onChange={set("areaText")} className={inputClass} /></div>
            <div><label className={labelClass}>Ward (optional)</label><input value={f.ward} onChange={set("ward")} className={inputClass} /></div>
            <div><label className={labelClass}>Date recorded</label><input required type="date" value={f.recordedOn} onChange={set("recordedOn")} className={inputClass} /></div>
            <div className="sm:col-span-2"><label className={labelClass}>Message announced (optional)</label><textarea rows={2} value={f.messageText} onChange={set("messageText")} className={inputClass} /></div>
            <div className="sm:col-span-2"><MediaUpload key={String(videos?.length)} required label="Miking video" module="mobile_court" purpose="miking_video" accept="video/*" onUploaded={(m) => setMedia(m ? m.id : null)} /></div>
            <div className="sm:col-span-2"><button disabled={busy || !media} className={primaryBtn}>Save video</button><ErrorLine message={error} /></div>
          </form>
        </Card>
      )}
      {!videos ? <p className="text-sm text-slate-400">Loading...</p> : videos.length === 0 ? <p className="text-sm text-slate-500">No miking videos yet.</p> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {videos.map((v) => (
            <Card key={v.id} title={v.title}>
              <p className="mb-2 text-xs text-slate-500">{v.area_text}{v.ward ? `, ${v.ward}` : ""} - {fmtDate(v.recorded_on)} - {v.uploaded_by_name}</p>
              <MediaView link={v.link} kind="video" label={v.message_text ?? "Miking video"} />
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
