import { getAdminToken } from "./admin-auth";

const API_BASE_URL = process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

function headers(): HeadersInit {
  const token = getAdminToken();
  if (!token) throw new Error("Not logged in - please log in again.");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/admin/old-tax-receipts${path}`, {
    method,
    headers: headers(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong - please try again.");
  return data as T;
}

export interface OldReceiptRow {
  id: number;
  bill_no: string;
  bill_date: string;
  year_from: number;
  year_to: number;
  arv: number;
  holding_tax: number;
  user_charge: number;
  late_fee: number;
  total_paid: number;
  remarks: string | null;
  previous_tax_paid_till: string | null;
  entered_by_name: string;
  entered_at: string;
  notices_closed: number;
}

export interface OldReceiptHolding {
  holding: {
    holdingNo: string;
    ownerName: string;
    ward: string | null;
    address: string | null;
    oldHoldingNo: string | null;
    holdingCreationYear: string | null;
    taxPaidTillYear: string | null;
    solidWastePaidTillYear: string | null;
  };
  dueFrom: number | null;
  dueFromLabel: string | null;
  currentYear: number;
  blocked: string | null;
  receipts: OldReceiptRow[];
}

export interface RecentOldReceipt {
  id: number;
  holding_no: string;
  owner_name: string;
  ward: string | null;
  bill_no: string;
  bill_date: string;
  year_from: number;
  year_to: number;
  arv: number;
  holding_tax: number;
  total_paid: number;
  entered_by_name: string;
  entered_at: string;
}

export const fetchOldReceiptHolding = (holdingNo: string) =>
  call<OldReceiptHolding>("GET", `/holding/${encodeURIComponent(holdingNo.trim())}`);
export const fetchRecentOldReceipts = () => call<{ receipts: RecentOldReceipt[] }>("GET", "/recent").then((r) => r.receipts);
export const recordOldReceipt = (
  holdingNo: string,
  b: {
    billNo: string;
    billDate: string;
    yearFrom: number;
    yearTo: number;
    arv: number;
    holdingTax: number;
    userCharge?: number;
    lateFee?: number;
    totalPaid: number;
    remarks?: string;
    proof: { base64: string; mime: string };
  },
) =>
  call<{ id: number; taxPaidTillYear: string; userChargePaidTillMoved: boolean; noticesClosed: number }>(
    "POST",
    `/holding/${encodeURIComponent(holdingNo.trim())}`,
    b,
  );

export async function fetchOldReceiptProofUrl(id: number): Promise<{ url: string; image: boolean }> {
  const res = await fetch(`${API_BASE_URL}/admin/old-tax-receipts/${id}/proof`, { headers: headers() });
  if (!res.ok) throw new Error("Could not open the bill.");
  const blob = await res.blob();
  return { url: URL.createObjectURL(blob), image: blob.type.startsWith("image/") };
}
