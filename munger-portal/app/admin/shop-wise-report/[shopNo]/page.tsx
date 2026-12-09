"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { AlertCircle, CheckCircle2, Flag, Loader2, Store } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { OUTCOME_LABELS } from "@/lib/shop-rent-notice-api";
import { ShopAgreementDocumentView } from "@/components/admin/shop-agreement-document-view";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { ADMIN_ROLE_LABELS } from "@/lib/admin-auth";
import { fetchShopReport, createShopFlag, type ShopReport } from "@/lib/admin-shop-api";

const ALLOWED_ROLES = ["commissioner", "city_manager"];

function money(v: string | number | null | undefined): string {
  const n = Number(v ?? 0);
  return n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtDate(v: string | null | undefined): string {
  if (!v) return "-";
  return new Date(v).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function fmtDateTime(v: string | null | undefined): string {
  if (!v) return "-";
  return new Date(v).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export default function ShopWiseReportDetailPage() {
  const admin = useAdminGuard();
  const params = useParams();
  const shopNo = String(params.shopNo);

  const [report, setReport] = useState<ShopReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [flagRemarks, setFlagRemarks] = useState("");
  const [flagging, setFlagging] = useState(false);
  const [flagError, setFlagError] = useState<string | null>(null);
  const [flagged, setFlagged] = useState(false);

  function load() {
    fetchShopReport(shopNo)
      .then(setReport)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load this shop's report."));
  }

  useEffect(() => {
    if (!admin || !ALLOWED_ROLES.includes(admin.role)) return;
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, shopNo]);

  async function handleFlag() {
    if (!flagRemarks.trim()) {
      setFlagError("Add a remark describing what needs correcting or explaining.");
      return;
    }
    setFlagging(true);
    setFlagError(null);
    try {
      await createShopFlag(shopNo, flagRemarks.trim());
      setFlagRemarks("");
      setFlagged(true);
      load();
    } catch (err) {
      setFlagError(err instanceof Error ? err.message : "Could not record this flag.");
    } finally {
      setFlagging(false);
    }
  }

  if (!admin) {
    return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;
  }

  if (!ALLOWED_ROLES.includes(admin.role)) {
    return (
      <div className="min-h-screen bg-slate-50">
        <AdminHeader admin={admin} />
        <main className="mx-auto max-w-2xl px-6 py-10">
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            The shop-wise report is restricted to the Municipal Commissioner and City Manager.
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />

      <main className="mx-auto max-w-4xl px-6 py-10">
        {error && (
          <div role="alert" className="mb-5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        {!report ? (
          <div className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" />
            Loading…
          </div>
        ) : (
          <>
            <h1 className="mb-1 flex items-center gap-2 text-2xl font-semibold text-slate-900">
              <Store className="h-6 w-6" />
              {report.shop.shop_no} {report.shop.market_name ? `- ${report.shop.market_name}` : ""}
            </h1>
            <p className="mb-6 text-sm text-slate-500">{report.shop.location}</p>

            {/* Shop details */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Shop Details</h2>
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                <div><dt className="text-xs text-slate-400">Shop No</dt><dd className="font-mono">{report.shop.shop_no}</dd></div>
                <div><dt className="text-xs text-slate-400">Market</dt><dd>{report.shop.market_name ?? "-"}</dd></div>
                <div><dt className="text-xs text-slate-400">Market Shop No</dt><dd>{report.shop.market_shop_number ?? "-"}</dd></div>
                <div><dt className="text-xs text-slate-400">Location</dt><dd>{report.shop.location}</dd></div>
                <div><dt className="text-xs text-slate-400">Ward</dt><dd>{report.shop.ward ?? "-"}</dd></div>
                <div><dt className="text-xs text-slate-400">Status</dt><dd className="capitalize">{report.shop.status}</dd></div>
                <div><dt className="text-xs text-slate-400">Total Area (sqft)</dt><dd>{report.shop.total_area_sqft ?? report.shop.area_sqft ?? "-"}</dd></div>
                <div><dt className="text-xs text-slate-400">Built-up Area (sqft)</dt><dd>{report.shop.built_up_area_sqft ?? "-"}</dd></div>
                <div><dt className="text-xs text-slate-400">Created By</dt><dd>{report.shop.created_by} - {fmtDate(report.shop.created_date)}</dd></div>
                <div><dt className="text-xs text-slate-400">Last Modified</dt><dd>{report.shop.last_modified_by ? `${report.shop.last_modified_by} - ${fmtDate(report.shop.last_modified_date)}` : "-"}</dd></div>
              </dl>
            </section>

            <ShopAgreementDocumentView shopNo={report.shop.shop_no} />

            {/* Agreement history */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Agreement Details &amp; History ({report.agreements.length})</h2>
              {report.agreements.length === 0 ? (
                <p className="text-sm text-slate-400">No agreement has been recorded for this shop.</p>
              ) : (
                <div className="space-y-4">
                  {report.agreements.map((a) => (
                    <div key={a.id} className={`rounded-md border p-4 text-sm ${a.status === "active" ? "border-green-200 bg-green-50" : "border-slate-200 bg-slate-50"}`}>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-semibold text-slate-800">{a.holder_name}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${a.status === "active" ? "bg-green-100 text-green-700" : "bg-slate-200 text-slate-500"}`}>
                          {a.status}
                        </span>
                      </div>
                      <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-xs sm:grid-cols-3">
                        <div><dt className="text-slate-400">Agreement No</dt><dd>{a.agreement_number ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Business Name</dt><dd>{a.business_name ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Mobile</dt><dd>{a.holder_mobile ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Base Monthly Rent</dt><dd>₹{money(a.base_monthly_rent)}</dd></div>
                        <div><dt className="text-slate-400">Security Deposit</dt><dd>₹{money(a.security_deposit)}</dd></div>
                        <div><dt className="text-slate-400">Rent Paid Till</dt><dd>{a.rent_paid_till_month ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Agreement Start</dt><dd>{fmtDate(a.agreement_start_date)}</dd></div>
                        <div><dt className="text-slate-400">Agreement End</dt><dd>{fmtDate(a.agreement_end_date)}</dd></div>
                        <div><dt className="text-slate-400">Address</dt><dd>{a.holder_address ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Relation</dt><dd>{a.holder_relation_name ? `${a.holder_relation_type ?? ""} ${a.holder_relation_name}` : "-"}</dd></div>
                        <div><dt className="text-slate-400">ID Proof No</dt><dd>{a.id_proof_number ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Name in Agreement / Demand Register</dt><dd>{a.agreement_holder_name ?? "-"} / {a.demand_register_holder_name ?? "-"}</dd></div>
                        <div><dt className="text-slate-400">Rent in Agreement / Demand Register</dt><dd>{a.agreement_rent ? `₹${money(a.agreement_rent)}` : "-"} / {a.demand_register_rent ? `₹${money(a.demand_register_rent)}` : "-"}</dd></div>
                        <div><dt className="text-slate-400">Rent before 2019 / 2019-20 / from 2020-21</dt><dd>{[a.rent_pre_2019, a.rent_2019_20, a.rent_2020_21_onwards].map((v) => (v ? `₹${money(v)}` : "-")).join(" / ")}</dd></div>
                        <div><dt className="text-slate-400">Misc Cost</dt><dd>{Number(a.misc_cost) ? `₹${money(a.misc_cost)}${a.misc_cost_reason ? ` (${a.misc_cost_reason})` : ""}` : "-"}</dd></div>
                        <div><dt className="text-slate-400">Misc Rebate</dt><dd>{Number(a.misc_rebate) ? `₹${money(a.misc_rebate)}${a.misc_rebate_reason ? ` (${a.misc_rebate_reason})` : ""}` : "-"}</dd></div>
                        <div><dt className="text-slate-400">Joint Holder</dt><dd>{a.joint_holder_name ? `${a.joint_holder_name}${a.joint_holder_relation ? ` (${a.joint_holder_relation})` : ""}${a.joint_holder_id_proof_number ? `, ID ${a.joint_holder_id_proof_number}` : ""}` : "-"}</dd></div>
                        <div><dt className="text-slate-400">Present Occupant</dt><dd>{a.present_occupant_name ? `${a.present_occupant_name}${a.present_occupant_years_approx ? `, about ${a.present_occupant_years_approx} yrs` : ""}${a.present_occupant_aadhaar ? `, Aadhaar ${a.present_occupant_aadhaar}` : ""}` : "-"}</dd></div>
                        <div><dt className="text-slate-400">Data Status</dt><dd>{a.data_status ?? "-"}</dd></div>
                        {a.notes && <div className="sm:col-span-3"><dt className="text-slate-400">Notes</dt><dd>{a.notes}</dd></div>}
                      </dl>
                      <p className="mt-2 text-[11px] text-slate-400">
                        Recorded by {a.created_by} on {fmtDate(a.created_date)}
                        {a.last_modified_by && ` · last modified by ${a.last_modified_by} on ${fmtDate(a.last_modified_date)}`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Rent due now */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Rent Due Now</h2>
              {!report.pendingRent ? (
                <p className="text-sm text-slate-400">No active agreement - no rent is being charged.</p>
              ) : (
                <>
                  <p className="mb-3 text-sm">
                    Total due <b className="text-lg">₹{money(report.pendingRent.totalPending)}</b>{" "}
                    <span className="text-slate-500">
                      (rent ₹{money(report.pendingRent.totalBase)} + penalty ₹{money(report.pendingRent.totalPenalty)},{" "}
                      {report.pendingRent.pendingMonths.length} month{report.pendingRent.pendingMonths.length === 1 ? "" : "s"})
                    </span>
                  </p>
                  {report.pendingRent.note && <p className="mb-3 text-xs text-slate-500">{report.pendingRent.note}</p>}
                  {report.pendingRent.pendingMonths.length > 0 && (
                    <details className="text-xs">
                      <summary className="cursor-pointer font-medium text-nnm-blue">Month-wise</summary>
                      <table className="mt-2 w-full">
                        <thead className="text-left text-slate-400"><tr><th className="py-1">Month</th><th>Rent</th><th>Penalty</th><th>Total</th></tr></thead>
                        <tbody>
                          {report.pendingRent.pendingMonths.map((m) => (
                            <tr key={m.month} className="border-t border-slate-100"><td className="py-1">{m.month}</td><td>₹{money(m.baseRent)}</td><td>₹{money(m.penalty)}</td><td>₹{money(m.total)}</td></tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  )}
                </>
              )}
            </section>

            {/* Receipts */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Rent Receipts ({report.payments?.length ?? 0})</h2>
              {!report.payments?.length ? (
                <p className="text-sm text-slate-400">No rent has been collected for this shop.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="text-left text-slate-400"><tr><th className="py-1">Receipt</th><th>Date</th><th>Mode</th><th className="text-right">Amount</th></tr></thead>
                  <tbody>
                    {report.payments.map((p) => (
                      <tr key={p.receiptNo} className={`border-t border-slate-100 ${p.cancelled ? "text-slate-400 line-through" : ""}`}>
                        <td className="py-1 font-mono">{p.formattedReceiptNo}</td><td>{p.date}</td><td>{p.paymentMode}</td><td className="text-right">₹{money(p.amountReceived)}{p.cancelled ? " (cancelled)" : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Demand notices */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Rent Demand Notices ({report.demands?.length ?? 0})</h2>
              {!report.demands?.length ? (
                <p className="text-sm text-slate-400">No demand notice has been generated for this shop.</p>
              ) : (
                <table className="w-full text-xs">
                  <thead className="text-left text-slate-400"><tr><th className="py-1">Notice</th><th>Date</th><th>Period</th><th>Status</th><th className="text-right">Amount</th></tr></thead>
                  <tbody>
                    {report.demands.map((d) => (
                      <tr key={d.demandNo} className="border-t border-slate-100">
                        <td className="py-1 font-mono">{d.formattedDemandNo}</td>
                        <td>{d.demandDate}</td>
                        <td>{d.periodStartMonth} to {d.periodEndMonth}</td>
                        <td>{d.cancelled ? "Cancelled" : d.superseded ? "Superseded" : d.settled ? "Paid" : "Open"}</td>
                        <td className="text-right">₹{money(d.totalAmountDemanded)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>

            {/* Service of rent notices */}
            {!!report.noticeServices?.length && (
              <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="mb-4 text-sm font-semibold text-slate-700">Service of Rent Notices ({report.noticeServices.length})</h2>
                <table className="w-full text-xs">
                  <thead className="text-left text-slate-400"><tr><th className="py-1">Notice</th><th>Date</th><th>What happened</th><th>Follow-up notice</th><th>By</th></tr></thead>
                  <tbody>
                    {report.noticeServices.map((s) => (
                      <tr key={s.id} className="border-t border-slate-100 align-top">
                        <td className="py-1 font-mono">#{s.demand_no}</td>
                        <td>{s.served_on}</td>
                        <td>
                          {OUTCOME_LABELS[s.outcome]}
                          {s.other_person_name ? ` - ${s.other_person_name}` : ""}
                          {s.notes ? <span className="block text-slate-500">{s.notes}</span> : null}
                        </td>
                        <td>{s.followup_notice_no ? `${s.followup_notice_no}${s.followup_received ? " (served)" : " (not served yet)"}` : "-"}</td>
                        <td>{s.recorded_by_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Rent escalation */}
            {!!report.escalationPeriods?.length && (
              <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
                <h2 className="mb-4 text-sm font-semibold text-slate-700">Rent Periods / Escalation ({report.escalationPeriods.length})</h2>
                <table className="w-full text-xs">
                  <thead className="text-left text-slate-400"><tr><th className="py-1">From</th><th>To</th><th>Base Rent</th><th>Escalation</th><th>Source</th></tr></thead>
                  <tbody>
                    {report.escalationPeriods.map((e) => (
                      <tr key={e.id} className="border-t border-slate-100">
                        <td className="py-1">{fmtDate(e.period_start_date)}</td>
                        <td>{e.period_end_date ? fmtDate(e.period_end_date) : "-"}</td>
                        <td>₹{money(e.base_rent)}</td>
                        <td>{e.escalation_percent ? `${e.escalation_percent}% every ${e.escalation_interval_years ?? "-"} yr` : "-"}</td>
                        <td>{e.source_note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            {/* Agreement change requests */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Agreement Requests ({report.agreementRequests?.length ?? 0})</h2>
              {!report.agreementRequests?.length ? (
                <p className="text-sm text-slate-400">No agreement request has been raised for this shop.</p>
              ) : (
                <div className="space-y-2">
                  {report.agreementRequests.map((r) => (
                    <div key={r.id} className="rounded-md border border-slate-200 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-700">#{r.id} - {fmtDateTime(r.requested_at)} - {r.requested_by}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {r.status === "pending" && r.current_stage ? `pending at ${ADMIN_ROLE_LABELS[r.current_stage as keyof typeof ADMIN_ROLE_LABELS] ?? r.current_stage}` : r.status}
                        </span>
                      </div>
                      {r.change_reason && <p className="mt-1 text-slate-600">Reason: {r.change_reason}</p>}
                      {r.revert_comment && <p className="mt-1 text-amber-700">Sent back: {r.revert_comment}</p>}
                      {r.reviewed_by && (
                        <p className="mt-1 text-slate-400">
                          Reviewed by {r.reviewed_by} ({r.reviewed_role}) on {fmtDateTime(r.reviewed_at)}
                          {r.review_notes && ` - "${r.review_notes}"`}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Inspections and violation notices */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">
                Inspections ({report.inspections?.length ?? 0}) &amp; Violation Notices ({report.violations?.length ?? 0})
              </h2>
              {!report.inspections?.length && !report.violations?.length ? (
                <p className="text-sm text-slate-400">No inspection or violation notice on record.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {report.inspections?.map((i) => (
                    <div key={`i${i.id}`} className="rounded-md border border-slate-200 p-3">
                      <p className="font-semibold text-slate-700">
                        Inspection - {fmtDateTime(i.inspected_at)} - {i.inspected_by} ({ADMIN_ROLE_LABELS[i.inspected_role as keyof typeof ADMIN_ROLE_LABELS] ?? i.inspected_role})
                      </p>
                      <p className="mt-1 text-slate-600">{i.irregularities?.length ? i.irregularities.join(", ") : "No irregularity found"}</p>
                      {i.comments && <p className="mt-1 text-slate-500">{i.comments}</p>}
                    </div>
                  ))}
                  {report.violations?.map((v) => (
                    <div key={`v${v.id}`} className={`rounded-md border p-3 ${v.status === "resolved" ? "border-slate-200" : "border-red-200 bg-red-50"}`}>
                      <p className="font-semibold text-slate-700">
                        Violation notice - {v.violation_category} - {fmtDate(v.issued_date)} - {v.issued_by} ({v.status})
                      </p>
                      {v.description && <p className="mt-1 text-slate-600">{v.description}</p>}
                      {v.resolved_notes && <p className="mt-1 text-slate-500">Resolved {fmtDate(v.resolved_at)}: {v.resolved_notes}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Change log */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 text-sm font-semibold text-slate-700">Log of Changes Requested ({report.editRequests.length})</h2>
              {report.editRequests.length === 0 ? (
                <p className="text-sm text-slate-400">No edit requests have been raised for this shop.</p>
              ) : (
                <div className="space-y-3">
                  {report.editRequests.map((r) => (
                    <div key={r.id} className="rounded-md border border-slate-200 p-3 text-xs">
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-semibold text-slate-700">{fmtDateTime(r.requested_at)} - {r.requested_by}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                            r.status === "approved" ? "bg-green-100 text-green-700" : r.status === "rejected" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {r.status === "pending" ? `pending at ${ADMIN_ROLE_LABELS[r.current_stage as keyof typeof ADMIN_ROLE_LABELS] ?? r.current_stage}` : r.status}
                        </span>
                      </div>
                      <p className="text-slate-600">Reason: {r.change_reason}</p>
                      <p className="mt-1 text-slate-500">Proposed: {JSON.stringify(r.proposed_data)}</p>
                      {r.reviewed_by && (
                        <p className="mt-1 text-slate-400">
                          Reviewed by {r.reviewed_by} ({r.reviewed_role}) on {fmtDateTime(r.reviewed_at)}
                          {r.review_notes && ` - "${r.review_notes}"`}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Flags */}
            <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
              <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-700">
                <Flag className="h-4 w-4" />
                Flags Raised for Stall Prabhari ({report.flags.length})
              </h2>

              {report.flags.length > 0 && (
                <div className="mb-5 space-y-3">
                  {report.flags.map((f) => (
                    <div key={f.id} className={`rounded-md border p-3 text-xs ${f.status === "open" ? "border-amber-200 bg-amber-50" : "border-slate-200 bg-slate-50"}`}>
                      <div className="mb-1 flex items-center justify-between">
                        <span className="font-semibold text-slate-700">
                          {fmtDateTime(f.flagged_at)} - {f.flagged_by_display_name} ({ADMIN_ROLE_LABELS[f.flagged_by_role as keyof typeof ADMIN_ROLE_LABELS] ?? f.flagged_by_role})
                        </span>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${f.status === "open" ? "bg-amber-100 text-amber-700" : "bg-green-100 text-green-700"}`}>
                          {f.status}
                        </span>
                      </div>
                      <p className="text-slate-700">{f.remarks}</p>
                      {f.status === "resolved" && (
                        <p className="mt-2 rounded bg-white p-2 text-slate-600">
                          <span className="font-semibold">{f.resolved_by_display_name}&apos;s response</span> ({fmtDateTime(f.resolved_at)}): {f.resolution_notes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 pt-5">
                <p className="mb-2 text-xs font-medium text-slate-600">
                  Flag something on this shop - it goes straight to Stall Prabhari for correction or justification.
                </p>
                {flagged && (
                  <div role="status" className="mb-3 flex items-center gap-2 rounded-md border border-green-200 bg-green-50 p-2.5 text-xs text-green-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    Flag sent to Stall Prabhari.
                  </div>
                )}
                {flagError && (
                  <div role="alert" className="mb-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    {flagError}
                  </div>
                )}
                <textarea
                  value={flagRemarks}
                  onChange={(e) => {
                    setFlagRemarks(e.target.value);
                    setFlagged(false);
                  }}
                  rows={3}
                  placeholder="What needs correcting or explaining?"
                  className="mb-3 w-full rounded-md border border-slate-300 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-nnm-blue focus:ring-offset-1"
                />
                <button
                  onClick={handleFlag}
                  disabled={flagging}
                  className="inline-flex items-center gap-2 rounded-md bg-nnm-blue px-4 py-2 text-sm font-semibold text-white hover:bg-nnm-blue-dark disabled:opacity-60"
                >
                  <Flag className="h-4 w-4" />
                  {flagging ? "Sending…" : "Flag for Stall Prabhari"}
                </button>
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
