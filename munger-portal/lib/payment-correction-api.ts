import { getAdminToken } from "./admin-auth";

const API = process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

export async function paymentCorrectionCall<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const token = getAdminToken();
  if (!token) throw new Error("Not logged in - please log in again.");
  const res = await fetch(`${API}/admin/payment-date-corrections${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong - please try again.");
  return data as T;
}

export interface PaymentCorrectionItem {
  receiptNo: string;
  kind: "date" | "year";
  newDate?: string;
  yearFrom?: number;
  yearTo?: number;
  reason: string;
}

/** Tax Daroga: send corrections for the Municipal Commissioner's approval. */
export const requestPaymentCorrections = (items: PaymentCorrectionItem[]) =>
  paymentCorrectionCall<{ requested: number; errors: { receiptNo: string; error: string }[] }>("POST", "", { items });

/** Municipal Commissioner: approve / reject. */
export const decidePaymentCorrections = (ids: number[], approve: boolean, remarks: string | null) =>
  paymentCorrectionCall<{ decided: number }>("POST", "/decide", { ids, approve, remarks });

/** A correction on one of the holding's receipts, as the property report carries it. */
export interface ReportPaymentCorrection {
  id: number;
  receipt_no: string;
  kind: "date" | "year";
  new_date: string | null;
  year_from: number | null;
  year_to: number | null;
  reason: string;
  status: "pending" | "approved" | "rejected";
  requested_by_name: string;
  requested_at: string;
  decided_by_name: string | null;
  decided_at: string | null;
  decision_remarks: string | null;
}

/** The assessment year (April-March) a date falls in. */
export const assessmentYearOf = (iso: string) => {
  const [y, m] = iso.slice(0, 10).split("-").map(Number) as [number, number];
  return m >= 4 ? y : y - 1;
};
export const yearLabel = (y: number) => `${y}-${y + 1}`;
export const yearsLabel = (from: number, to: number) => (from === to ? yearLabel(from) : `${yearLabel(from)} to ${yearLabel(to)}`);
