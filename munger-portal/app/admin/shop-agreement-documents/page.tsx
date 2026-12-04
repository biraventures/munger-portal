"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Clock, FileText, Search } from "lucide-react";
import { AdminHeader } from "@/components/admin-header";
import { PdfViewerDialog } from "@/components/pdf-viewer-dialog";
import { useAdminGuard } from "@/lib/use-admin-guard";
import { ADMIN_ROLE_LABELS } from "@/lib/admin-auth";
import {
  fetchAdminShopAgreementBlobUrl,
  fetchShopAgreementDocumentRegister,
  type ShopAgreementDocumentRegisterRow,
} from "@/lib/admin-shop-api";

const ALLOWED = ["commissioner", "city_manager", "deputy_commissioner", "stall_prabhari"];

/** Every shop's signed agreement PDF in one register - the approved copy and any upload still in review (view only). */
export default function ShopAgreementDocumentsPage() {
  const admin = useAdminGuard();
  const [rows, setRows] = useState<ShopAgreementDocumentRegisterRow[] | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [viewer, setViewer] = useState<{ url: string; title: string } | null>(null);

  function load(q?: string) {
    setError(null);
    setRows(null);
    fetchShopAgreementDocumentRegister(q)
      .then(setRows)
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the agreement documents."));
  }

  useEffect(() => {
    if (admin && ALLOWED.includes(admin.role)) load();
  }, [admin]);

  async function open(row: ShopAgreementDocumentRegisterRow, pending: boolean) {
    const key = `${row.shop_no}:${pending ? "p" : "a"}`;
    setError(null);
    setOpening(key);
    try {
      const url = await fetchAdminShopAgreementBlobUrl(row.shop_no, pending);
      setViewer({ url, title: `${row.shop_no} - ${(pending ? row.pending_file_name : row.approved_file_name) || "Agreement document"}` });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the document.");
    } finally {
      setOpening(null);
    }
  }

  if (!admin) return <div className="flex min-h-screen items-center justify-center text-sm text-slate-400">Loading…</div>;

  const date = (d: string | null) => (d ? new Date(d).toLocaleDateString("en-IN") : "");

  return (
    <div className="min-h-screen bg-slate-50">
      <AdminHeader admin={admin} />
      <main className="mx-auto max-w-4xl px-6 py-10">
        <h1 className="mb-1 text-2xl font-semibold text-slate-900">Shop Agreement Documents</h1>
        <p className="mb-6 text-sm text-slate-500">
          Every uploaded agreement PDF - the approved copy, and any upload still in review (Stall Prabhari → City Manager → Deputy
          Commissioner). View only.
        </p>

        {!ALLOWED.includes(admin.role) ? (
          <div role="alert" className="flex items-center gap-2 rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" /> Not available for your login.
          </div>
        ) : (
          <>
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
                No agreement document has been uploaded{query.trim() ? " for this search" : " yet"}.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-left text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2">Shop</th>
                      <th className="px-4 py-2">Approved document</th>
                      <th className="px-4 py-2">In review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.shop_no} className="border-t border-slate-100 align-top">
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-800">{r.shop_no}</p>
                          {r.market_name && <p className="text-xs text-slate-500">{r.market_name}</p>}
                        </td>
                        <td className="px-4 py-3">
                          {r.approved_file_name ? (
                            <>
                              <button
                                type="button"
                                onClick={() => open(r, false)}
                                disabled={opening !== null}
                                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                              >
                                <FileText className="h-3.5 w-3.5" />
                                {opening === `${r.shop_no}:a` ? "Opening…" : "View"}
                              </button>
                              <p className="mt-1 text-xs text-slate-500">
                                {r.approved_uploaded_by}, {date(r.approved_uploaded_at)}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {r.pending_file_name ? (
                            <>
                              <button
                                type="button"
                                onClick={() => open(r, true)}
                                disabled={opening !== null}
                                className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 hover:bg-amber-100 disabled:opacity-60"
                              >
                                <Clock className="h-3.5 w-3.5" />
                                {opening === `${r.shop_no}:p` ? "Opening…" : "View uploaded file"}
                              </button>
                              <p className="mt-1 text-xs text-slate-500">
                                With {r.pending_stage ? (ADMIN_ROLE_LABELS[r.pending_stage] ?? r.pending_stage) : "-"} ·{" "}
                                {r.pending_uploaded_by}, {date(r.pending_uploaded_at)}
                              </p>
                            </>
                          ) : (
                            <span className="text-xs text-slate-400">-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </main>
      {viewer && (
        <PdfViewerDialog
          url={viewer.url}
          title={viewer.title}
          onClose={() => {
            URL.revokeObjectURL(viewer.url);
            setViewer(null);
          }}
        />
      )}
    </div>
  );
}
