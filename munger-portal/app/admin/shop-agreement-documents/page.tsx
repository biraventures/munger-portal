"use client";

import { useEffect, useState } from "react";
import { AlertCircle, ChevronDown, ChevronRight, Search, Upload } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { ShopAgreementDocumentView } from "@/components/admin/shop-agreement-document-view";
import { fetchShopAgreementDocumentRegister, type ShopAgreementDocumentRegisterRow } from "@/lib/admin-shop-api";

const ALLOWED = ["commissioner", "city_manager", "deputy_commissioner", "stall_prabhari"];
const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("-") : "-");

/**
 * Shop agreements: every shop's saved agreements (permanent once the Municipal Commissioner approves them; a later
 * agreement is added with its own number and date, never replacing one) and any waiting for approval. The Stall
 * Prabhari uploads agreements here (shop number -> agreement number, date, PDF).
 */
export default function ShopAgreementDocumentsPage() {
  const admin = useAdminGuard();
  const [rows, setRows] = useState<ShopAgreementDocumentRegisterRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [uploadShop, setUploadShop] = useState("");
  const [openShop, setOpenShop] = useState<string | null>(null);
  const isSp = admin?.role === "stall_prabhari";

  function load(q?: string) {
    setError(null);
    setRows(null);
    fetchShopAgreementDocumentRegister(q)
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the agreements."));
  }

  useEffect(() => {
    if (admin && ALLOWED.includes(admin.role)) load();
  }, [admin]);

  if (!admin) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Shop Agreements</h1>
        <p className="mb-6 text-sm text-slate-500">
          The Stall Prabhari uploads each agreement (PDF) with its agreement number and date; the Municipal Commissioner approves it and it
          is saved permanently. A later agreement is added alongside the earlier ones - nothing is replaced or changed.
        </p>

        {!ALLOWED.includes(admin.role) ? (
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> Not available for your login.
          </div>
        ) : (
          <>
            {isSp && (
              <section className="mb-6 rounded-xl border border-nnm-blue/30 bg-white p-4">
                <h2 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-700">
                  <Upload className="h-4 w-4" /> Upload an agreement
                </h2>
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setOpenShop(uploadShop.trim() || null);
                  }}
                >
                  <input
                    value={uploadShop}
                    onChange={(e) => setUploadShop(e.target.value)}
                    placeholder="Shop number"
                    aria-label="Shop number to upload for"
                    className="w-60 rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                  <button type="submit" className="rounded-md bg-slate-800 px-4 py-2 text-sm font-semibold text-white">
                    Open shop
                  </button>
                </form>
                {openShop && (
                  <div className="mt-3">
                    <p className="mb-2 text-sm font-semibold text-slate-800">Shop {openShop}</p>
                    <ShopAgreementDocumentView key={openShop} shopNo={openShop} canUpload />
                  </div>
                )}
              </section>
            )}

            <form
              className="mb-5 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                load(query);
              }}
            >
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Shop number or market"
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-nnm-blue"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-4 py-2 text-sm font-semibold text-white"
              >
                <Search className="h-4 w-4" /> Search
              </button>
            </form>

            {error && (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" /> {error}
              </div>
            )}

            {!rows ? (
              !error && <p className="text-sm text-slate-400">Loading…</p>
            ) : rows.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-400">
                No agreement has been uploaded{query.trim() ? " for this search" : " yet"}.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Shop</th>
                      <th className="px-4 py-2">Current agreement</th>
                      <th className="px-4 py-2">Waiting for Commissioner</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <>
                        <tr
                          key={r.shop_no}
                          onClick={() => setExpanded(expanded === r.shop_no ? null : r.shop_no)}
                          className="cursor-pointer border-t border-slate-100 align-top hover:bg-slate-50"
                        >
                          <td className="px-4 py-3">
                            <p className="flex items-center gap-1 font-semibold text-slate-800">
                              {expanded === r.shop_no ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                              {r.shop_no}
                            </p>
                            {r.market_name && <p className="pl-5 text-xs text-slate-500">{r.market_name}</p>}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {r.approved_file_name ? (
                              <>
                                <p className="font-medium text-slate-800">
                                  {r.approved_agreement_number
                                    ? `No. ${r.approved_agreement_number} · ${dmy(r.approved_agreement_date)}`
                                    : "Older upload (no number / date recorded)"}
                                </p>
                                <p className="text-slate-500">
                                  {(r.agreement_count ?? 1) > 1 ? `${r.agreement_count} agreements saved` : "1 agreement saved"}
                                  {r.approved_by ? ` · approved by ${r.approved_by}` : ""}
                                </p>
                              </>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            {r.pending_file_name ? (
                              <span className="text-amber-800">
                                {r.pending_agreement_number
                                  ? `No. ${r.pending_agreement_number} · ${dmy(r.pending_agreement_date)}`
                                  : "Older upload"}{" "}
                                (uploaded by {r.pending_uploaded_by})
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                        </tr>
                        {expanded === r.shop_no && (
                          <tr key={`${r.shop_no}-x`}>
                            <td colSpan={3} className="bg-slate-50 px-4 py-3">
                              <ShopAgreementDocumentView shopNo={r.shop_no} canUpload={isSp} />
                            </td>
                          </tr>
                        )}
                      </>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
