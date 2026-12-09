import { getAdminToken } from "./admin-auth";
import type { PrintableShopDemand } from "./shop-api";

const API_BASE_URL = process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

function headers(): HeadersInit {
  const token = getAdminToken();
  if (!token) throw new Error("Not logged in - please log in again.");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rent-notices${path}`, {
    method,
    headers: headers(),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong - please try again.");
  return data as T;
}

export interface MarketSummaryRow {
  market: string;
  total: number;
  with_document: number;
  awaiting_approval: number;
  without_document: number;
}

export type ServiceOutcome = "served" | "refused" | "disputed" | "shop_closed" | "other_person";

export const OUTCOME_LABELS: Record<ServiceOutcome, string> = {
  served: "Served - receiving copy uploaded",
  refused: "Refused to accept / pay",
  disputed: "Disputed the amount",
  shop_closed: "Shop found closed",
  other_person: "Some other person sitting in the shop",
};

export interface MarketShopRow {
  shop_no: string;
  market_shop_number: string | null;
  location: string | null;
  status: string | null;
  holder_name: string | null;
  holder_mobile: string | null;
  agreement: "active" | "in_approval" | "none";
  rent_due: number | null;
  demand_no: string | null;
  demand_date: string | null;
  demand_total: string | null;
  service_id: number | null;
  service_outcome: ServiceOutcome | null;
  served_on: string | null;
  followup_notice_no: string | null;
  followup_received: boolean;
}

export interface FollowupNotice {
  serviceId: number;
  noticeNo: string;
  outcome: Exclude<ServiceOutcome, "served">;
  servedOn: string;
  issuedOn: string;
  otherPersonName: string | null;
  notes: string | null;
  issuedBy: string;
  demand: PrintableShopDemand;
}

export const fetchMarketSummary = () => call<{ markets: MarketSummaryRow[] }>("GET", "/market-summary").then((r) => r.markets);
export const fetchMarketShops = (market: string) =>
  call<{ shops: MarketShopRow[] }>("GET", `/shops?market=${encodeURIComponent(market)}`).then((r) => r.shops);
export const generateRentNotices = (f: { market?: string; shopNos?: string[] }) =>
  call<{ results: { shopNo: string; demandNo?: string; created?: boolean; error?: string }[] }>("POST", "/generate", f);
export const fetchNoticesForPrint = (demandNos: string[]) =>
  call<{ notices: PrintableShopDemand[] }>("POST", "/print", { demandNos }).then((r) => r.notices);
export const recordNoticeService = (
  demandNo: string,
  b: {
    outcome: ServiceOutcome;
    file?: { base64: string; mime: string } | null;
    otherPersonName?: string;
    notes?: string;
    servedOn?: string;
  },
) => call<{ id: number; followupNoticeNo: string | null }>("POST", `/${encodeURIComponent(demandNo)}/service`, b);
export const fetchFollowupNotice = (serviceId: number) => call<FollowupNotice>("GET", `/followup/${serviceId}`);
export const uploadFollowupReceiving = (serviceId: number, file: { base64: string; mime: string }) =>
  call<{ ok: true }>("POST", `/followup/${serviceId}/receiving`, { file });

/** A stored file (service photo / receiving copy, or the follow-up's receiving copy) as a blob URL. */
export async function fetchServiceFileUrl(serviceId: number, which: "photo" | "followup"): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rent-notices/service/${serviceId}/file?which=${which}`, { headers: headers() });
  if (!res.ok) throw new Error("Could not open the file.");
  return URL.createObjectURL(await res.blob());
}

/** A picked file as base64 (photo or PDF). */
export function readFileBase64(file: File): Promise<{ base64: string; mime: string }> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve({ base64: String(r.result).split(",")[1] ?? "", mime: file.type || "application/octet-stream" });
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
}
