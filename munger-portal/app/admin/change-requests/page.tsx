"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, AlertCircle } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { StageBadge } from "@/components/admin/stage-badge";
import { MutationPendingSummary } from "@/components/admin/mutation-pending-summary";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { fetchChangeRequests, fetchDashboardSummaryAdmin, type ChangeRequestSummary, type ChangeRequestStatus, type DashboardSummary } from "@/lib/admin-api";

const STATUS_TABS: { value: ChangeRequestStatus | "all"; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
];

// Same roles as the API (requireMutationChainRole) - the City Manager approves changes of use and mutations at his stage.
const MUTATION_CHAIN_ROLES = ["tax_daroga", "tax_surveyor", "mutation_nodal_clerk", "city_manager", "deputy_commissioner", "commissioner"];

export default function ChangeRequestsPage() {
  const admin = useAdminGuard();
  const [status, setStatus] = useState<ChangeRequestStatus | "all">("pending");
  const [myStageOnly, setMyStageOnly] = useState(true);
  const [requests, setRequests] = useState<ChangeRequestSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [stageCounts, setStageCounts] = useState<DashboardSummary["propertyChanges"]["byStage"] | null>(null);

  useEffect(() => {
    if (!admin || !MUTATION_CHAIN_ROLES.includes(admin.role)) return;
    setRequests(null);
    fetchChangeRequests({ status: status === "all" ? undefined : status, myStage: myStageOnly })
      .then((r) => setRequests(r.requests))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load change requests."));
  }, [admin, status, myStageOnly]);

  useEffect(() => {
    if (!admin || !MUTATION_CHAIN_ROLES.includes(admin.role)) return;
    fetchDashboardSummaryAdmin()
      .then((s) => setStageCounts(s.propertyChanges.byStage))
      .catch(() => setStageCounts(null));
  }, [admin]);

  if (!admin) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  if (!MUTATION_CHAIN_ROLES.includes(admin.role)) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AdminHeader admin={admin} />
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            This is restricted to Tax Daroga, Tax Surveyor, Mutation Nodal Clerk, City Manager, Deputy Commissioner, and Commissioner.
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />

      <main className="mx-auto max-w-5xl px-6 py-10">
        <MutationPendingSummary highlight={admin.role} />
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Mutation Approvals</h1>
        <p className="mb-3 text-sm text-slate-500">Property changes move through Tax Daroga → (Tax Surveyor, for an owner change) → Mutation Nodal Clerk → City Manager. A change of use or back-dated floor change goes Tax Daroga → City Manager. Every mutation ends with the City Manager.</p>

        {stageCounts && (
          <p className="mb-6 text-xs text-slate-500">
            Pending by desk:{" "}
            {stageCounts.map((s, i) => (
              <span key={s.stage}>
                {i > 0 && " · "}
                {s.label}{" "}
                <span className={s.count > 0 ? "font-semibold text-red-600" : "font-semibold text-slate-400"}>{s.count}</span>
              </span>
            ))}
          </p>
        )}

        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                onClick={() => setStatus(tab.value)}
                className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
                  status === tab.value ? "bg-nnm-blue text-white" : "border border-slate-200 text-slate-600 hover:bg-slate-100"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={myStageOnly}
              onChange={(e) => setMyStageOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Only show requests at my desk
          </label>
        </div>

        {error && (
          <div role="alert" className="mb-5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {!requests ? (
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading…
          </div>
        ) : requests.length === 0 ? (
          <p className="text-sm text-slate-400">No requests here.</p>
        ) : (
          <div className="space-y-3">
            {requests.map((r) => (
              <Link
                key={r.id}
                href={`/admin/change-requests/${r.id}`}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md"
              >
                <div>
                  <p className="font-mono text-sm font-semibold text-slate-900">{r.holding_no}</p>
                  <p className="text-xs text-slate-500">
                    {r.change_basis} — requested by {r.requested_by} on {new Date(r.requested_at).toLocaleDateString("en-IN")}
                  </p>
                </div>
                <StageBadge status={r.status} currentStage={r.current_stage} />
              </Link>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}