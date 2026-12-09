"use client";

import { useEffect, useState } from "react";
import { Clock, FileText, Loader2, Lock, Upload } from "lucide-react";
import {
  fetchAdminShopAgreementBlobUrl,
  fetchAdminShopAgreementDocument,
  fetchShopAgreementDocUrl,
  fetchShopAgreementDocs,
  uploadShopAgreementDocAdmin,
  type AdminShopAgreementPendingRequest,
  type ShopAgreementDoc,
} from "@/lib/admin-shop-api";
import { PdfViewerDialog } from "@/components/pdf-viewer-dialog";

const dmy = (iso: string | null | undefined) => (iso ? iso.slice(0, 10).split("-").reverse().join("-") : "-");

/**
 * A shop's agreements: every agreement saved for it (permanent - approved by the Municipal Commissioner, never replaced),
 * latest first, and one waiting for approval. The Stall Prabhari (`canUpload`) uploads a new agreement - PDF with its
 * agreement number and date - for the Commissioner's approval; it is added alongside the earlier ones.
 */
export function ShopAgreementDocumentView({ shopNo, canUpload = false }: { shopNo: string; canUpload?: boolean }) {
  const [docs, setDocs] = useState<ShopAgreementDoc[] | null>(null);
  const [pending, setPending] = useState<AdminShopAgreementPendingRequest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [opening, setOpening] = useState<number | "pending" | null>(null);
  const [viewer, setViewer] = useState<{ url: string; title: string } | null>(null);
  const [form, setForm] = useState({ number: "", date: "", file: null as File | null });
  const [busy, setBusy] = useState(false);

  function load() {
    setError(null);
    Promise.all([fetchShopAgreementDocs(shopNo), fetchAdminShopAgreementDocument(shopNo)])
      .then(([d, p]) => {
        setDocs(d);
        setPending(p.pending && p.pending.status === "pending" ? p.pending : null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Could not load the agreements."));
  }
  useEffect(load, [shopNo]);

  async function open(which: number | "pending", title: string) {
    setError(null);
    setOpening(which);
    try {
      const url = which === "pending" ? await fetchAdminShopAgreementBlobUrl(shopNo, true) : await fetchShopAgreementDocUrl(shopNo, which);
      setViewer({ url, title });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open the document.");
    } finally {
      setOpening(null);
    }
  }

  async function upload() {
    setError(null);
    setInfo(null);
    if (!form.number.trim() || !form.date || !form.file) return setError("Enter the agreement number, its date and choose the PDF.");
    setBusy(true);
    try {
      await uploadShopAgreementDocAdmin(shopNo, form.file, form.number.trim(), form.date);
      setForm({ number: "", date: "", file: null });
      setInfo("Agreement uploaded - waiting for the Municipal Commissioner's approval.");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not upload.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
      <h2 className="mb-1 text-sm font-semibold text-slate-700">Agreements (signed PDF)</h2>
      <p className="mb-3 flex items-center gap-1 text-xs text-slate-500">
        <Lock className="h-3 w-3" /> Saved permanently once approved by the Municipal Commissioner - a new agreement is added, never
        replaced.
      </p>
      {error && <p className="mb-2 text-sm text-red-600">{error}</p>}
      {info && <p className="mb-2 text-sm text-green-700">{info}</p>}
      {!docs ? (
        !error && (
          <p className="flex items-center gap-2 text-sm text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Checking…
          </p>
        )
      ) : (
        <div className="space-y-2 text-sm">
          {docs.length === 0 && !pending && <p className="text-slate-400">No agreement has been saved for this shop.</p>}
          {docs.length > 0 && (
            <table className="w-full text-xs">
              <thead className="text-left text-slate-400">
                <tr>
                  <th className="py-1">Agreement No.</th>
                  <th>Date</th>
                  <th>Uploaded by</th>
                  <th>Approved by</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {docs.map((d, i) => (
                  <tr key={d.id} className="border-t border-slate-100">
                    <td className="py-1.5 font-medium text-slate-800">
                      {d.agreement_number ?? "(not recorded)"}
                      {i === 0 && (
                        <span className="ml-1 rounded bg-green-100 px-1.5 text-[10px] font-semibold text-green-800">CURRENT</span>
                      )}
                    </td>
                    <td>{dmy(d.agreement_date)}</td>
                    <td>
                      {d.uploaded_by}, {dmy(d.uploaded_at)}
                    </td>
                    <td>{d.approved_by ? `${d.approved_by}, ${dmy(d.approved_at)}` : "-"}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => open(d.id, `${shopNo} - Agreement ${d.agreement_number ?? d.file_name}`)}
                        disabled={opening !== null}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        <FileText className="h-3.5 w-3.5" /> {opening === d.id ? "Opening…" : "View"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {pending && (
            <div className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <Clock className="h-4 w-4 shrink-0" />
              <span className="flex-1">
                Agreement No. <b>{pending.agreement_number ?? "-"}</b> dated {dmy(pending.agreement_date)} is waiting for the Municipal
                Commissioner&apos;s approval.
              </span>
              <button
                type="button"
                onClick={() => open("pending", `${shopNo} - awaiting approval`)}
                disabled={opening !== null}
                className="rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-medium hover:bg-amber-100 disabled:opacity-60"
              >
                {opening === "pending" ? "Opening…" : "View uploaded file"}
              </button>
            </div>
          )}
          {canUpload && !pending && (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
              <p className="mb-2 text-xs font-semibold text-slate-700">{docs.length ? "Upload a new agreement" : "Upload the agreement"}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  value={form.number}
                  onChange={(e) => setForm({ ...form, number: e.target.value })}
                  maxLength={100}
                  placeholder="Agreement number"
                  aria-label="Agreement number"
                  className="rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                  aria-label="Date of agreement"
                  className="rounded-md border border-slate-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="file"
                  accept="application/pdf"
                  aria-label="Agreement PDF"
                  onChange={(e) => setForm({ ...form, file: e.target.files?.[0] ?? null })}
                  className="text-xs"
                />
              </div>
              <button
                onClick={upload}
                disabled={busy}
                className="mt-2 inline-flex items-center gap-1.5 rounded-md bg-nnm-blue px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload for the
                Commissioner&apos;s approval
              </button>
            </div>
          )}
        </div>
      )}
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
    </section>
  );
}
