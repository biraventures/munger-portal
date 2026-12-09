"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { AttendanceHeader } from "@/components/attendance/attendance-header";
import { useAttendanceGuard } from "@/lib/use-attendance-guard";
import { call, type EncroachmentCaseSummary } from "@/lib/enforcement-api";
import { WARDS } from "@/lib/new-holding-api";
import { Card, ErrorLine, GpsField, MediaUpload, StatusPill, fmtDateTime, inputClass, labelClass, primaryBtn, STATUS_LABELS } from "@/components/enforcement/parts";

const ROLES = ["city_manager", "encroachment_staff", "municipal_commissioner", "deputy_municipal_commissioner", "attendance_admin", "enforcement_nodal", "apswmo"] as const;

export default function EncroachmentListPage() {
  const user = useAttendanceGuard([...ROLES]);
  const [kind, setKind] = useState<"temporary" | "permanent">("temporary");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [ward, setWard] = useState("");
  const [cases, setCases] = useState<EncroachmentCaseSummary[] | null>(null);
  const [summary, setSummary] = useState<EncSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  const canWrite = user?.role === "city_manager" || user?.role === "encroachment_staff";

  const load = useCallback(async () => {
    try {
      const p = new URLSearchParams({ kind, status, q, ward });
      const r = await call<{ cases: EncroachmentCaseSummary[]; summary: EncSummary }>("GET", `/encroachment/cases?${p}`);
      setCases(r.cases);
      setSummary(r.summary);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load cases.");
    }
  }, [kind, status, q, ward]);

  useEffect(() => { if (user) load(); }, [user, load]);

  if (!user) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading...</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <AttendanceHeader user={user} />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-8">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-slate-900">Encroachment Removal</h1>
          {canWrite && <button className={primaryBtn} onClick={() => setShowForm((v) => !v)}><Plus className="h-4 w-4" /> New case</button>}
        </div>

        {showForm && canWrite && <NewCase defaultKind={kind} onDone={() => { setShowForm(false); load(); }} />}

        <div className="flex gap-2">
          {(["temporary", "permanent"] as const).map((k) => (
            <button key={k} onClick={() => { setKind(k); setStatus(""); }} className={`rounded-full px-4 py-1.5 text-sm font-semibold ${kind === k ? "bg-nnm-blue text-white" : "bg-white text-slate-600 border border-slate-300"}`}>
              {k === "temporary" ? "Temporary" : "Permanent"}
            </button>
          ))}
        </div>
        {summary && <StepSummary summary={summary} kind={kind} status={status} onPick={setStatus} ward={ward} />}
        <div className="flex flex-wrap gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, phone no., case no. or place" className={`${inputClass} flex-1`} />
          <select value={ward} onChange={(e) => setWard(e.target.value)} className={`${inputClass} w-auto`}>
            <option value="">All wards</option>
            {WARDS.map((w) => <option key={w} value={w}>Ward {w}{summary?.wards?.includes(w) ? "" : " (no cases)"}</option>)}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} w-auto`}>
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABELS).filter(([k]) => !["recorded", "noticed", "complied", "violated_again", "fined"].includes(k)).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <ErrorLine message={error} />
        {!cases ? <p className="text-sm text-slate-400">Loading...</p> : cases.length === 0 ? <p className="text-sm text-slate-500">No cases found.</p> : (
          <ul className="space-y-2">
            {cases.map((c) => (
              <li key={c.id}>
                <Link href={`/attendance/encroachment/${c.id}`} className="block rounded-xl border border-slate-200 bg-white p-4 hover:border-nnm-blue">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold">{c.case_no}</span>
                    <StatusPill status={c.status} />
                  </div>
                  <div className="mt-1 text-sm text-slate-700">{c.encroacher_name} - {c.encroacher_phone}</div>
                  <div className="text-xs text-slate-500">{c.location_text}{c.ward ? `, ${c.ward}` : ""} - {fmtDateTime(c.created_at)}</div>
                  {c.deadline_at && c.status === "notice_served" && <div className="mt-1 text-xs text-amber-700">Deadline {fmtDateTime(c.deadline_at)}</div>}
                  {c.fine_status && <div className="mt-1 text-xs text-red-700">Fine {c.fine_status}</div>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

interface EncSummary {
  wards?: string[];
  counts: Record<string, Record<string, number>>;
  overdue24h: number;
  aminOverdue: number;
  fines: { unpaid: number; unpaidAmount: number; paid: number; paidAmount: number };
}

/** Each step in order, with who acts next - for watching where cases are held up. */
const STEPS: Record<"temporary" | "permanent", { status: string; label: string; next: string | null }[]> = {
  temporary: [
    { status: "registered", label: "Registered - notice generated", next: "Nodal: print notice / Staff: serve it" },
    { status: "notice_served", label: "24-hour notice served", next: "Staff: record removal / City Manager: fine after 24 h" },
    { status: "fine_imposed", label: "Fine imposed", next: null },
    { status: "removed", label: "Removed", next: null },
    { status: "closed", label: "Closed", next: null },
  ],
  permanent: [
    { status: "registered", label: "Registered (older cases)", next: "City Manager: issue notice" },
    { status: "notice_issued", label: "Notice generated", next: "Nodal: print notice / Staff: serve it" },
    { status: "notice_served", label: "Notice served", next: "City Manager: order Amin's measurement" },
    { status: "measurement_pending", label: "Amin's report awaited", next: "Staff: upload Amin's report" },
    { status: "ready_for_order", label: "Ready for final order", next: "City Manager: pass final order" },
    { status: "order_passed", label: "Final order passed", next: "Staff: record removal" },
    { status: "fine_imposed", label: "Fine imposed", next: null },
    { status: "removed", label: "Removed", next: null },
    { status: "closed", label: "Closed", next: null },
  ],
};

function StepSummary({ summary, kind, status, onPick, ward }: { summary: EncSummary; kind: "temporary" | "permanent"; status: string; onPick: (s: string) => void; ward: string }) {
  const c = summary.counts[kind] ?? {};
  const total = Object.values(c).reduce((a, b) => a + b, 0);
  const rupees = (n: number) => `Rs ${n.toLocaleString("en-IN")}`;
  const tile = (key: string, label: string, n: number, sub: string | null, alert?: string | null) => (
    <button
      key={key}
      onClick={() => onPick(status === key ? "" : key)}
      className={`rounded-lg border p-3 text-left ${status === key ? "border-nnm-blue ring-2 ring-nnm-blue/20" : alert ? "border-red-300" : "border-slate-200"} ${alert ? "bg-red-50" : "bg-white"}`}
    >
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-xl font-semibold ${alert ? "text-red-700" : n ? "text-slate-900" : "text-slate-400"}`}>{n.toLocaleString("en-IN")}</p>
      {alert && <p className="text-xs font-semibold text-red-700">{alert}</p>}
      {sub && n > 0 && <p className="mt-0.5 text-[11px] leading-tight text-slate-500">Next - {sub}</p>}
    </button>
  );
  return (
    <section className="rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-slate-800">
          {ward ? `Ward ${ward} - ` : ""}
          {kind === "temporary" ? "Temporary" : "Permanent"} cases at each step - {total.toLocaleString("en-IN")} in all
        </h2>
        <span className="text-xs text-slate-500">Click a step to list its cases.</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {STEPS[kind].map((s) =>
          tile(
            s.status,
            s.label,
            c[s.status] ?? 0,
            s.next,
            kind === "temporary" && s.status === "notice_served" && summary.overdue24h
              ? `${summary.overdue24h} past 24 h - fine due`
              : kind === "permanent" && s.status === "measurement_pending" && summary.aminOverdue
                ? `${summary.aminOverdue} past due date`
                : null,
          ),
        )}
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <p className="text-xs text-slate-500">Fines (all cases)</p>
          <p className={`text-sm font-semibold ${summary.fines.unpaid ? "text-red-700" : "text-slate-400"}`}>
            {summary.fines.unpaid} unpaid - {rupees(summary.fines.unpaidAmount)}
          </p>
          <p className="text-sm font-semibold text-green-700">
            {summary.fines.paid} paid - {rupees(summary.fines.paidAmount)}
          </p>
        </div>
      </div>
    </section>
  );
}

function NewCase({ defaultKind, onDone }: { defaultKind: "temporary" | "permanent"; onDone: () => void }) {
  const [kind, setKind] = useState(defaultKind);
  const [f, setF] = useState({ ward: "", locationText: "", description: "", encroacherName: "", encroacherPhone: "", encroacherAddress: "" });
  const [gps, setGps] = useState<{ lat: number; lng: number } | null>(null);
  const [photo, setPhoto] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await call("POST", "/encroachment/cases", { kind, ...f, ward: f.ward || null, encroacherAddress: f.encroacherAddress || null, latitude: gps?.lat ?? null, longitude: gps?.lng ?? null, photoMediaId: photo });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Register encroachment">
      <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className={labelClass}>Type</label>
          <select value={kind} onChange={(e) => setKind(e.target.value as "temporary" | "permanent")} className={inputClass}>
            <option value="temporary">Temporary (24-hour notice)</option>
            <option value="permanent">Permanent (case with notice, Amin report, final order)</option>
          </select>
        </div>
        <div><label className={labelClass}>Encroacher name</label><input required value={f.encroacherName} onChange={set("encroacherName")} className={inputClass} /></div>
        <div><label className={labelClass}>Phone</label><input required inputMode="tel" value={f.encroacherPhone} onChange={set("encroacherPhone")} className={inputClass} /></div>
        <div className="sm:col-span-2"><label className={labelClass}>Encroacher address (optional)</label><input value={f.encroacherAddress} onChange={set("encroacherAddress")} className={inputClass} /></div>
        <div><label className={labelClass}>Ward</label><select value={f.ward} onChange={set("ward")} className={inputClass}><option value="">Select ward...</option>{WARDS.map((w) => <option key={w} value={w}>Ward {w}</option>)}</select></div>
        <div><label className={labelClass}>Location / landmark</label><input required value={f.locationText} onChange={set("locationText")} className={inputClass} /></div>
        <div className="sm:col-span-2"><label className={labelClass}>What is encroached</label><textarea required rows={2} value={f.description} onChange={set("description")} className={inputClass} /></div>
        <div className="sm:col-span-2"><GpsField lat={gps?.lat ?? null} lng={gps?.lng ?? null} onChange={(lat, lng) => setGps({ lat, lng })} />
          <p className="mt-1 text-xs text-slate-500">GPS location is optional.</p></div>
        <div className="sm:col-span-2"><MediaUpload label="Photo of the encroachment" module="encroachment" purpose="encroachment_photo" accept="image/*" lat={gps?.lat} lng={gps?.lng} onUploaded={(m) => setPhoto(m ? m.id : null)} /></div>
        <div className="sm:col-span-2"><button disabled={busy} className={primaryBtn}>{busy ? "Saving..." : "Register case"}</button><ErrorLine message={error} /></div>
      </form>
    </Card>
  );
}
