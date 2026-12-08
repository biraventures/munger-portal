import { getAdminToken, type AdminRole } from "./admin-auth";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

function authHeaders(): HeadersInit {
  const token = getAdminToken();
  if (!token) throw new Error("Not logged in — please log in again.");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

export type ShopChangeRequestStatus = "pending" | "approved" | "rejected" | "reverted";

export type ShopApprovalTier = "full" | "data_completion";

export interface ShopAgreementChangeRequestSummary {
  id: number;
  shop_no: string;
  agreement_id: number | null;
  requested_by: string;
  requested_at: string;
  status: ShopChangeRequestStatus;
  change_reason: string;
  current_stage: AdminRole;
  approval_tier: ShopApprovalTier;
  final_stage: AdminRole;
  reviewed_by: string | null;
  reviewed_role: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  reverted_by: string | null;
  reverted_by_role: string | null;
  reverted_from_stage: string | null;
  reverted_at: string | null;
  revert_comment: string | null;
  revision_count: number;
}

export async function fetchShopAgreementRequests(opts: {
  status?: ShopChangeRequestStatus;
  myStage?: boolean;
}): Promise<{ requests: ShopAgreementChangeRequestSummary[]; myRole: AdminRole; stageOrder: AdminRole[] }> {
  const params = new URLSearchParams();
  if (opts.status) params.set("status", opts.status);
  if (opts.myStage) params.set("myStage", "true");

  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-requests?${params.toString()}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load shop agreement requests.");
  return res.json();
}

export interface ShopAgreementChangeRequestDetail {
  request: ShopAgreementChangeRequestSummary & { proposed_data: Record<string, unknown> };
  shop: Record<string, unknown> | null;
  currentAgreement: Record<string, unknown> | null;
  /** Shop + agreement as they stood when the request was made (migration 151). */
  baseline?: { taken_at: string; shop: Record<string, unknown> | null; agreement: Record<string, unknown> | null } | null;
  approvalHistory: {
    id: number;
    change_request_id: number;
    stage: AdminRole;
    decision: "approved" | "rejected";
    admin_username: string;
    admin_display_name: string;
    notes: string | null;
    decided_at: string;
  }[];
  proposedRentPeriodsInconsistent: boolean;
  proposedRentPeriodsNote: string | null;
}

export async function fetchShopAgreementRequestDetail(id: number): Promise<ShopAgreementChangeRequestDetail> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-requests/${id}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this request.");
  return res.json();
}

export async function approveShopAgreementRequest(id: number, notes?: string): Promise<ShopAgreementChangeRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-requests/${id}/approve`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not approve this request.");
  }
  const data: { request: ShopAgreementChangeRequestSummary } = await res.json();
  return data.request;
}

export async function rejectShopAgreementRequest(id: number, notes: string): Promise<ShopAgreementChangeRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-requests/${id}/reject`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not reject this request.");
  }
  const data: { request: ShopAgreementChangeRequestSummary } = await res.json();
  return data.request;
}

/** Any admin at their own stage may send a pending shop agreement request back to the operator for correction, instead of approve/reject. */
export async function revertShopAgreementRequest(id: number, comment: string): Promise<ShopAgreementChangeRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-requests/${id}/revert`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ comment }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not revert this request.");
  }
  const data: { request: ShopAgreementChangeRequestSummary } = await res.json();
  return data.request;
}

export type ShopApplicationStatus = "pending" | "approved" | "rejected";

export interface ShopRentalApplicationSummary {
  id: number;
  shop_no: string;
  applicant_name: string;
  applicant_relation_name: string | null;
  applicant_mobile: string | null;
  applicant_business_name: string | null;
  proposed_monthly_rent: string;
  applicant_property_holding_no: string | null;
  status: ShopApplicationStatus;
  current_stage: AdminRole;
  requested_by: string;
  requested_at: string;
  reviewed_by: string | null;
  reviewed_role: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
  created_agreement_id: number | null;
}

export async function fetchRentalApplications(opts: {
  status?: ShopApplicationStatus;
  myStage?: boolean;
}): Promise<{ applications: ShopRentalApplicationSummary[]; myRole: AdminRole; stageOrder: AdminRole[] }> {
  const params = new URLSearchParams();
  if (opts.status) params.set("status", opts.status);
  if (opts.myStage) params.set("myStage", "true");

  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-applications?${params.toString()}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load rental applications.");
  return res.json();
}

export interface ApplicantTaxStatus {
  found: boolean;
  message?: string;
  property?: {
    holding_no: string;
    owner_name: string;
    totalPayable: string;
    currentCyclePaid: boolean;
    paidThroughYear: string | null;
  };
}

export interface ShopRentalApplicationDetail {
  application: ShopRentalApplicationSummary & {
    applicant_relation_type: string | null;
    applicant_address: string | null;
    applicant_id_proof_number: string | null;
  };
  shop: Record<string, unknown> | null;
  approvalHistory: {
    id: number;
    application_id: number;
    stage: AdminRole;
    decision: "approved" | "rejected";
    admin_username: string;
    admin_display_name: string;
    notes: string | null;
    decided_at: string;
  }[];
  applicantTaxStatus: ApplicantTaxStatus | null;
}

export async function fetchRentalApplicationDetail(id: number): Promise<ShopRentalApplicationDetail> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-applications/${id}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this application.");
  return res.json();
}

export async function approveRentalApplication(id: number, notes?: string): Promise<ShopRentalApplicationSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-applications/${id}/approve`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not approve this application.");
  }
  const data: { application: ShopRentalApplicationSummary } = await res.json();
  return data.application;
}

export async function rejectRentalApplication(id: number, notes: string): Promise<ShopRentalApplicationSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-applications/${id}/reject`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not reject this application.");
  }
  const data: { application: ShopRentalApplicationSummary } = await res.json();
  return data.application;
}

export interface PerSqftRateEntry {
  shopNo: string;
  marketName: string | null;
  location: string;
  holderName: string;
  totalAreaSqft: number | null;
  builtUpAreaSqft: number | null;
  currentMonthlyRent: number;
  ratePerSqft: number | null;
  areaBasisUsed: "built_up" | "total" | null;
}

export async function fetchPerSqftReport(): Promise<PerSqftRateEntry[]> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/per-sqft-report`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the per-sqft rate report.");
  const data: { entries: PerSqftRateEntry[] } = await res.json();
  return data.entries;
}

export interface ShopDemandHistoryEntry {
  demandNo: string;
  formattedDemandNo: string;
  demandDate: string;
  periodStartMonth: string;
  periodEndMonth: string;
  totalAmountDemanded: string;
  settled: boolean;
}

export async function fetchShopDemandHistoryAdmin(shopNo: string): Promise<ShopDemandHistoryEntry[]> {
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/rent-demands/history`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load rent demand history.");
  const data: { history: ShopDemandHistoryEntry[] } = await res.json();
  return data.history;
}

export interface PrintableShopReceiptHistory {
  receiptNo: string;
  formattedReceiptNo: string;
  date: string;
  paymentMode: string;
  counter: string | null;
  amountReceived: string;
  shopNo: string;
  marketName: string | null;
  location: string;
  holderName: string;
  demandNo: string | null;
  periodStartMonth: string | null;
  periodEndMonth: string | null;
  baseRentAmount: string | null;
  penaltyAmount: string | null;
  miscCostAmount: string | null;
  miscCostReason: string | null;
  miscRebateAmount: string | null;
  miscRebateReason: string | null;
  collectedBy: string;
  verificationUrl: string;
  tvNumber: string | null;
  tvDate: string | null;
}

export async function fetchShopReceiptReprintAdmin(receiptNo: string): Promise<PrintableShopReceiptHistory> {
  const res = await fetch(`${API_BASE_URL}/shops/rent-payments/${encodeURIComponent(receiptNo)}/print`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this receipt.");
  return res.json();
}

export interface ShopPaymentHistoryEntry {
  receiptNo: string;
  formattedReceiptNo: string;
  date: string;
  amountReceived: string;
  paymentMode: string;
}

export async function fetchShopPaymentHistoryAdmin(shopNo: string): Promise<ShopPaymentHistoryEntry[]> {
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/rent-payments/history`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load payment history.");
  const data: { history: ShopPaymentHistoryEntry[] } = await res.json();
  return data.history;
}

export async function fetchPrintableAgreementAdmin(agreementId: number) {
  const res = await fetch(`${API_BASE_URL}/shops/agreements/${agreementId}/print`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the agreement.");
  return res.json();
}

export interface ViolationNotice {
  id: number;
  shop_no: string;
  agreement_id: number | null;
  violation_category: string;
  description: string;
  issued_by: string;
  issued_date: string;
  status: "issued" | "resolved" | "escalated";
  resolved_notes: string | null;
  resolved_at: string | null;
}

export async function fetchViolationNoticesAdmin(shopNo: string): Promise<{ notices: ViolationNotice[] }> {
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/violation-notices`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load violation notices.");
  return res.json();
}

export async function fetchPrintableDemandNoticeAdmin(demandNo: string) {
  const res = await fetch(`${API_BASE_URL}/shops/rent-demands/${encodeURIComponent(demandNo)}/print`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the demand notice.");
  return res.json();
}

export interface PrintableViolationNotice {
  id: number;
  shopNo: string;
  marketName: string | null;
  location: string;
  violationCategory: string;
  description: string;
  issuedBy: string;
  issuedDate: string;
  status: "issued" | "resolved" | "escalated";
  resolvedNotes: string | null;
  resolvedAt: string | null;
  verificationUrl: string;
}

export async function fetchPrintableViolationNoticeAdmin(id: number): Promise<PrintableViolationNotice> {
  const res = await fetch(`${API_BASE_URL}/shops/violation-notices/${id}/print`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this violation notice.");
  return res.json();
}
// ---------------------------------------------------------------------------
// Shop rental preferences (market/size/bid intake, before a specific
// shop is picked - see the "Apply for a New Rental Shop" page). An
// admin views which pending preferences match a given vacant shop and
// manually allots one, which creates a normal rental application that
// still goes through the existing 5-stage approval chain above.
// ---------------------------------------------------------------------------

export type ShopRentalPreferenceStatus = "pending" | "allotted" | "rejected" | "withdrawn";

export interface ShopRentalPreferenceSummary {
  id: number;
  applicant_name: string;
  applicant_relation_name: string | null;
  applicant_mobile: string | null;
  applicant_business_name: string | null;
  applicant_property_holding_no: string | null;
  min_area_sqft: string;
  max_area_sqft: string;
  bid_amount: string;
  status: ShopRentalPreferenceStatus;
  allotted_shop_no: string | null;
  allotted_application_id: number | null;
  requested_by: string;
  requested_at: string;
  decided_by: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  markets: string[];
}

export async function fetchRentalPreferences(status?: ShopRentalPreferenceStatus): Promise<ShopRentalPreferenceSummary[]> {
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-preferences?${params.toString()}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load rental preferences.");
  const data: { preferences: ShopRentalPreferenceSummary[] } = await res.json();
  return data.preferences;
}

export interface ShopSummaryForAllotment {
  shop_no: string;
  market_name: string | null;
  // location was NOT NULL until migration 043_shop_fields_optional.sql
  // dropped that constraint - genuinely null for some shops now, hence
  // the (s.location ?? "") guards wherever this gets searched/filtered.
  location: string | null;
  area_sqft: string | null;
  status: string;
}

/** Every shop, for the admin to pick a vacant one from - filter client-side, since there's no dedicated admin vacant-shops endpoint. */
export async function fetchAllShopsForAdmin(): Promise<ShopSummaryForAllotment[]> {
  const res = await fetch(`${API_BASE_URL}/admin/shops`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load shops.");
  const data: { shops: ShopSummaryForAllotment[] } = await res.json();
  return data.shops;
}

/** Every pending preference that matches a specific vacant shop's market and size, ranked by bid as a starting guide - the admin still picks manually. */
export async function fetchPreferencesMatchingShop(
  shopNo: string,
): Promise<{ shop: ShopSummaryForAllotment; matches: ShopRentalPreferenceSummary[] }> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-preferences/matching?shopNo=${encodeURIComponent(shopNo)}`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not load matching preferences.");
  }
  return res.json();
}

/** The manual allotment decision - creates a normal shop_rental_applications row that still goes through the full existing approval chain. */
export async function allotRentalPreference(preferenceId: number, shopNo: string): Promise<ShopRentalPreferenceSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-preferences/${preferenceId}/allot`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ shopNo }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not allot this preference.");
  }
  const data: { preference: ShopRentalPreferenceSummary } = await res.json();
  return data.preference;
}

export async function rejectRentalPreference(id: number, notes: string): Promise<ShopRentalPreferenceSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-rental-preferences/${id}/reject`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not reject this preference.");
  }
  const data: { preference: ShopRentalPreferenceSummary } = await res.json();
  return data.preference;
}

// ---------------------------------------------------------------------------
// Shop bulk upload (commissioner only)
// ---------------------------------------------------------------------------

export interface ShopCsvImportResult {
  shopsCreated: number;
  agreementsCreated: number;
  errors: { row: number; message: string }[];
}

export async function uploadShopsCsv(csvContent: string): Promise<ShopCsvImportResult> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/bulk-upload`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ csvContent }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Upload failed.");
  }
  return res.json();
}

// ---------------------------------------------------------------------------
// Shop publication approval (Stall Prabhari -> City Manager -> Deputy
// Commissioner) - gates a newly-entered shop from appearing in the
// public "Apply for a New Rental Shop" listing until all 3 stages
// have reviewed it.
// ---------------------------------------------------------------------------

export interface ShopPendingPublication {
  shopNo: string;
  marketName: string | null;
  location: string;
  ward: string | null;
  areaSqft: string | null;
  publicationStage: "stall_prabhari" | "city_manager" | "deputy_commissioner" | "approved";
  createdBy: string;
  createdDate: string;
}

/** Only returns shops sitting at the calling admin's own stage - filtered server-side. */
export async function fetchShopsPendingPublication(): Promise<ShopPendingPublication[]> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/pending-publication`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load shops pending publication approval.");
  const data: { shops: ShopPendingPublication[] } = await res.json();
  return data.shops;
}

export async function approveShopPublication(shopNo: string): Promise<ShopPendingPublication> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/${encodeURIComponent(shopNo)}/approve-publication`, {
    method: "POST",
    headers: authHeaders(),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not approve this shop for publication.");
  }
  const data: { shop: ShopPendingPublication } = await res.json();
  return data.shop;
}

// ---------------------------------------------------------------------------
// Shop edit requests - an operator's proposed edit to an existing
// shop's own details, approved through Stall Prabhari -> City Manager
// -> Deputy Commissioner before it's applied. Mirrors the property/
// holding change-request pattern (fetchChangeRequests in admin-api.ts).
// ---------------------------------------------------------------------------

export type ShopEditRequestStatus = "pending" | "approved" | "rejected";

export interface ShopEditRequestSummary {
  id: number;
  shop_no: string;
  requested_by: string;
  requested_at: string;
  status: ShopEditRequestStatus;
  current_stage: string;
  change_reason: string;
  proposed_data: Record<string, unknown>;
  reviewed_by: string | null;
  reviewed_role: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
}

export async function fetchShopEditRequests(opts: {
  status?: ShopEditRequestStatus;
  myStage?: boolean;
}): Promise<{ requests: ShopEditRequestSummary[]; myRole: string; stageOrder: string[] }> {
  const params = new URLSearchParams();
  if (opts.status) params.set("status", opts.status);
  if (opts.myStage) params.set("myStage", "true");
  const res = await fetch(`${API_BASE_URL}/admin/shop-edit-requests?${params.toString()}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load shop edit requests.");
  return res.json();
}

export interface ShopEditRequestApproval {
  id: number;
  edit_request_id: number;
  stage: string;
  decision: "approved" | "rejected";
  decided_by_username: string;
  decided_by_display_name: string;
  decided_at: string;
  notes: string | null;
}

export interface ShopEditRequestDetail {
  request: ShopEditRequestSummary;
  currentShop: Record<string, unknown> | null;
  currentAgreement?: Record<string, unknown> | null;
  baseline?: { taken_at: string; shop: Record<string, unknown> | null; agreement: Record<string, unknown> | null } | null;
  approvalHistory: ShopEditRequestApproval[];
}

export async function fetchShopEditRequestDetail(id: number): Promise<ShopEditRequestDetail> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-edit-requests/${id}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this edit request.");
  return res.json();
}

export async function approveShopEditRequest(id: number, notes?: string): Promise<ShopEditRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-edit-requests/${id}/approve`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not approve this request.");
  }
  const data: { request: ShopEditRequestSummary } = await res.json();
  return data.request;
}

export async function rejectShopEditRequest(id: number, notes: string): Promise<ShopEditRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-edit-requests/${id}/reject`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not reject this request.");
  }
  const data: { request: ShopEditRequestSummary } = await res.json();
  return data.request;
}

/** Commissioner only - blocked server-side if the shop has any real financial/legal history (rent payments, demand notices, or violation notices) on file. */
export async function deleteShopAdmin(shopNo: string, confirmationPhrase: string): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/${encodeURIComponent(shopNo)}`, {
    method: "DELETE",
    headers: authHeaders(),
    body: JSON.stringify({ confirmationPhrase }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not delete this shop.");
  }
}

// ---------------------------------------------------------------------------
// Demand notice cancel/supersede and receipt cancel - a fixed 2-stage
// chain (Stall Prabhari, then City Manager only). Mirrors the shop
// edit request pattern above.
// ---------------------------------------------------------------------------

export type ShopDemandActionType = "cancel_demand" | "supersede_demand" | "cancel_receipt";
export type ShopDemandActionStatus = "pending" | "approved" | "rejected";

export interface ShopDemandActionRequestSummary {
  id: number;
  action_type: ShopDemandActionType;
  target_id: string;
  shop_no: string;
  reason: string;
  requested_by: string;
  requested_at: string;
  status: ShopDemandActionStatus;
  current_stage: "stall_prabhari" | "city_manager";
  reviewed_by: string | null;
  reviewed_role: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
}

export async function fetchDemandActionRequests(opts: {
  status?: ShopDemandActionStatus;
  myStage?: boolean;
}): Promise<{ requests: ShopDemandActionRequestSummary[]; myRole: string; stageOrder: string[] }> {
  const params = new URLSearchParams();
  if (opts.status) params.set("status", opts.status);
  if (opts.myStage) params.set("myStage", "true");
  const res = await fetch(`${API_BASE_URL}/admin/shop-demand-actions?${params.toString()}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load demand action requests.");
  return res.json();
}

export interface ShopDemandActionApproval {
  id: number;
  request_id: number;
  stage: string;
  decision: "approved" | "rejected";
  decided_by_username: string;
  decided_by_display_name: string;
  decided_at: string;
  notes: string | null;
}

export interface ShopDemandActionRequestDetail {
  request: ShopDemandActionRequestSummary;
  approvalHistory: ShopDemandActionApproval[];
}

export async function fetchDemandActionRequestDetail(id: number): Promise<ShopDemandActionRequestDetail> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-demand-actions/${id}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this request.");
  return res.json();
}

export async function approveDemandActionRequest(id: number, notes?: string): Promise<ShopDemandActionRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-demand-actions/${id}/approve`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not approve this request.");
  }
  const data: { request: ShopDemandActionRequestSummary } = await res.json();
  return data.request;
}

export async function rejectDemandActionRequest(id: number, notes: string): Promise<ShopDemandActionRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-demand-actions/${id}/reject`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not reject this request.");
  }
  const data: { request: ShopDemandActionRequestSummary } = await res.json();
  return data.request;
}

// --- Shop inspections (city_manager / deputy_commissioner only) ---

/** Kept in sync with SHOP_IRREGULARITY_OPTIONS in the backend's shopInspection.controller.ts - this fixed list rarely changes, so it's inlined here rather than fetched, matching how other short fixed option lists in this app are handled on the frontend. */
export const SHOP_IRREGULARITY_OPTIONS = [
  "Encroachment",
  "Damage to public property",
  "Non-timely payment of rent",
  "Unauthorised change to building plan",
  "Prevention of subletting",
  "Business without trade license",
] as const;

export interface ShopInspection {
  id: number;
  shop_no: string;
  irregularities: string[];
  comments: string | null;
  inspected_by: string;
  inspected_role: string;
  inspected_at: string;
}

/** Records a shop inspection - city_manager or deputy_commissioner only. An empty irregularities array is a valid "no issues found" inspection. */
export async function createShopInspection(shopNo: string, irregularities: string[], comments: string | null): Promise<ShopInspection> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/${encodeURIComponent(shopNo)}/inspections`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ irregularities, comments }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not record this inspection.");
  }
  const data: { inspection: ShopInspection } = await res.json();
  return data.inspection;
}

/** Inspection history for one shop, most recent first. */
export async function fetchShopInspections(shopNo: string): Promise<ShopInspection[]> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/${encodeURIComponent(shopNo)}/inspections`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load inspection history for this shop.");
  const data: { inspections: ShopInspection[] } = await res.json();
  return data.inspections;
}

// --- Shop agreement document approval (Stall Prabhari / City Manager / Deputy Commissioner review queue) ---

export interface ShopAgreementDocumentRequestSummary {
  id: number;
  shop_no: string;
  file_name: string;
  file_size: number;
  is_change: boolean;
  uploaded_by: string;
  uploaded_at: string;
  status: "pending" | "approved" | "rejected";
  current_stage: "stall_prabhari" | "city_manager" | "deputy_commissioner" | "commissioner";
  decided_at: string | null;
  rejected_by: string | null;
  rejected_role: string | null;
  rejection_reason: string | null;
  agreement_number?: string | null;
  agreement_date?: string | null;
}

/** Every pending agreement-document request currently sitting at the calling admin's own stage - empty for any role outside the 3-stage chain. */
export async function fetchShopAgreementDocumentRequestQueue(): Promise<ShopAgreementDocumentRequestSummary[]> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-document-requests`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the document review queue.");
  const data: { requests: ShopAgreementDocumentRequestSummary[] } = await res.json();
  return data.requests;
}

/** The PDF bytes of a request still under review, as a viewable blob URL - for the reviewer to actually look at it before deciding. */
export async function fetchShopAgreementDocumentRequestBlobUrl(requestId: number): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-document-requests/${requestId}/file`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load this document.");
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function approveShopAgreementDocumentRequest(id: number, notes: string | null): Promise<ShopAgreementDocumentRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-document-requests/${id}/approve`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ notes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not approve this document.");
  }
  const data: { request: ShopAgreementDocumentRequestSummary } = await res.json();
  return data.request;
}

export async function rejectShopAgreementDocumentRequest(id: number, reason: string): Promise<ShopAgreementDocumentRequestSummary> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-document-requests/${id}/reject`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not reject this document.");
  }
  const data: { request: ShopAgreementDocumentRequestSummary } = await res.json();
  return data.request;
}

// ---------------------------------------------------------------------
// Shop-wise report (Commissioner/City Manager) + shop flags -> Stall
// Prabhari. See shopReport.controller.ts / shopFlag.controller.ts.
// ---------------------------------------------------------------------

export interface ShopDetail {
  shop_no: string;
  market_name: string | null;
  market_shop_number: string | null;
  location: string;
  ward: string | null;
  area_sqft: string | null;
  total_area_sqft: string | null;
  built_up_area_sqft: string | null;
  status: "vacant" | "occupied" | "under_notice" | "terminated";
  publication_stage: "stall_prabhari" | "city_manager" | "deputy_commissioner" | "approved";
  created_by: string;
  created_date: string;
  last_modified_by: string | null;
  last_modified_date: string | null;
}

export interface ShopAgreementHistoryEntry {
  id: number;
  shop_no: string;
  agreement_number: string | null;
  holder_name: string;
  holder_mobile: string | null;
  holder_address: string | null;
  business_name: string | null;
  base_monthly_rent: string;
  agreement_start_date: string | null;
  agreement_end_date: string | null;
  security_deposit: string;
  rent_paid_till_month: string | null;
  status: "active" | "expired" | "terminated";
  created_by: string;
  created_date: string;
  last_modified_by: string | null;
  last_modified_date: string | null;
  // The rest of the agreement record (all shown in the shop-wise report).
  agreement_holder_name?: string | null;
  demand_register_holder_name?: string | null;
  holder_relation_type?: string | null;
  holder_relation_name?: string | null;
  id_proof_number?: string | null;
  agreement_rent?: string | null;
  demand_register_rent?: string | null;
  rent_pre_2019?: string | null;
  rent_2019_20?: string | null;
  rent_2020_21_onwards?: string | null;
  misc_cost?: string | null;
  misc_cost_reason?: string | null;
  misc_rebate?: string | null;
  misc_rebate_reason?: string | null;
  joint_holder_name?: string | null;
  joint_holder_relation?: string | null;
  joint_holder_id_proof_number?: string | null;
  notes?: string | null;
  data_status?: string | null;
  present_occupant_name?: string | null;
  present_occupant_aadhaar?: string | null;
  present_occupant_years_approx?: string | null;
}

export interface ShopFlag {
  id: number;
  shop_no: string;
  flagged_by_username: string;
  flagged_by_display_name: string;
  flagged_by_role: string;
  remarks: string;
  flagged_at: string;
  status: "open" | "resolved";
  resolved_by_username: string | null;
  resolved_by_display_name: string | null;
  resolved_at: string | null;
  resolution_notes: string | null;
}

export interface ShopReport {
  shop: ShopDetail;
  agreements: ShopAgreementHistoryEntry[];
  editRequests: ShopEditRequestSummary[];
  flags: ShopFlag[];
  /** Rent due now (active agreement), recalculated on every load. */
  pendingRent?: {
    pendingMonths: { month: string; baseRent: string; penalty: string; total: string }[];
    totalBase: string;
    totalPenalty: string;
    totalPending: string;
    note: string;
  } | null;
  demands?: {
    demandNo: string;
    formattedDemandNo: string;
    demandDate: string;
    periodStartMonth: string;
    periodEndMonth: string;
    totalAmountDemanded: string;
    settled: boolean;
    cancelled: boolean;
    superseded: boolean;
  }[];
  payments?: { receiptNo: string; formattedReceiptNo: string; date: string; amountReceived: string; paymentMode: string; cancelled: boolean }[];
  escalationPeriods?: {
    id: number;
    period_start_date: string;
    period_end_date: string | null;
    base_rent: string;
    escalation_percent: string | null;
    escalation_interval_years: number | null;
    source_note: string;
  }[];
  inspections?: { id: number; irregularities: string[] | null; comments: string | null; inspected_by: string; inspected_role: string; inspected_at: string }[];
  violations?: {
    id: number;
    violation_category: string;
    description: string | null;
    issued_by: string;
    issued_date: string;
    status: string;
    resolved_notes: string | null;
    resolved_at: string | null;
  }[];
  /** Rent notice service by the Stall Prabhari (shop rent notices). */
  noticeServices?: {
    id: number;
    demand_no: string;
    outcome: "served" | "refused" | "disputed" | "shop_closed" | "other_person";
    other_person_name: string | null;
    notes: string | null;
    served_on: string;
    recorded_by_name: string;
    followup_notice_no: string | null;
    followup_received: boolean;
  }[];
  agreementRequests?: {
    id: number;
    requested_by: string;
    requested_at: string;
    status: string;
    change_reason: string | null;
    current_stage: string | null;
    reviewed_by: string | null;
    reviewed_role: string | null;
    reviewed_at: string | null;
    review_notes: string | null;
    revert_comment: string | null;
  }[];
}

export async function fetchShopReport(shopNo: string): Promise<ShopReport> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/${encodeURIComponent(shopNo)}/report`, { headers: authHeaders() });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not load this shop's report.");
  }
  return res.json();
}

export async function createShopFlag(shopNo: string, remarks: string): Promise<ShopFlag> {
  const res = await fetch(`${API_BASE_URL}/admin/shops/${encodeURIComponent(shopNo)}/flags`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ remarks }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not record this flag.");
  }
  const data: { flag: ShopFlag } = await res.json();
  return data.flag;
}

/** Stall Prabhari's worklist - every shop flag still awaiting a response, oldest first. */
export async function fetchOpenShopFlags(): Promise<ShopFlag[]> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-flags/open`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load flagged shops.");
  const data: { flags: ShopFlag[] } = await res.json();
  return data.flags;
}

export async function resolveShopFlag(id: number, resolutionNotes: string): Promise<ShopFlag> {
  const res = await fetch(`${API_BASE_URL}/admin/shop-flags/${id}/resolve`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ resolutionNotes }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not save this response.");
  }
  const data: { flag: ShopFlag } = await res.json();
  return data.flag;
}

// ---------------------------------------------------------------------------
// A shop's agreement document (the signed PDF), seen from an admin login.
// ---------------------------------------------------------------------------

export interface AdminShopAgreementDocumentMeta {
  file_name: string;
  uploaded_by: string;
  uploaded_at: string;
}

export interface AdminShopAgreementPendingRequest {
  file_name: string;
  status: string;
  current_stage: AdminRole;
  agreement_number?: string | null;
  agreement_date?: string | null;
  uploaded_by?: string;
  uploaded_at?: string;
}

export async function fetchAdminShopAgreementDocument(
  shopNo: string,
): Promise<{ document: AdminShopAgreementDocumentMeta | null; pending: AdminShopAgreementPendingRequest | null }> {
  const sn = encodeURIComponent(shopNo);
  const [a, b] = await Promise.all([
    fetch(`${API_BASE_URL}/shops/${sn}/agreement-document`, { headers: authHeaders() }),
    fetch(`${API_BASE_URL}/shops/${sn}/agreement-document/pending-request`, { headers: authHeaders() }),
  ]);
  if (!a.ok) throw new Error("Could not check the agreement document.");
  const doc: { document: AdminShopAgreementDocumentMeta | null } = await a.json();
  const pend: { request: AdminShopAgreementPendingRequest | null } = b.ok ? await b.json() : { request: null };
  return { document: doc.document, pending: pend.request };
}

/** The approved agreement PDF (`pending`: the one still in review), as an object URL. */
export async function fetchAdminShopAgreementBlobUrl(shopNo: string, pending = false): Promise<string> {
  const path = pending ? "agreement-document/pending-request/file" : "agreement-document/file";
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/${path}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the agreement document.");
  return URL.createObjectURL(await res.blob());
}

/** One row of the agreement document register: the approved copy and/or an upload still in review. */
export interface ShopAgreementDocumentRegisterRow {
  shop_no: string;
  market_name: string | null;
  approved_id?: number | null;
  approved_file_name: string | null;
  approved_file_size: number | null;
  approved_uploaded_by: string | null;
  approved_uploaded_at: string | null;
  approved_agreement_number?: string | null;
  approved_agreement_date?: string | null;
  approved_by?: string | null;
  agreement_count?: number;
  pending_file_name: string | null;
  pending_file_size: number | null;
  pending_uploaded_by: string | null;
  pending_uploaded_at: string | null;
  pending_stage: "stall_prabhari" | "city_manager" | "deputy_commissioner" | "commissioner" | null;
  pending_agreement_number?: string | null;
  pending_agreement_date?: string | null;
}

/** One saved (approved, permanent) agreement of a shop. */
export interface ShopAgreementDoc {
  id: number;
  shop_no: string;
  file_name: string;
  file_size: number;
  uploaded_by: string;
  uploaded_at: string;
  agreement_number: string | null;
  agreement_date: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

/** Every agreement saved for the shop (latest first). */
export async function fetchShopAgreementDocs(shopNo: string): Promise<ShopAgreementDoc[]> {
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/agreement-documents`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the shop's agreements.");
  return ((await res.json()) as { documents: ShopAgreementDoc[] }).documents;
}

/** One saved agreement's PDF as an object URL. */
export async function fetchShopAgreementDocUrl(shopNo: string, id: number): Promise<string> {
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/agreement-documents/${id}/file`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the agreement.");
  return URL.createObjectURL(await res.blob());
}

/** Stall Prabhari: uploads an agreement (PDF) with its number and date - for the Municipal Commissioner's approval. */
export async function uploadShopAgreementDocAdmin(shopNo: string, file: File, agreementNumber: string, agreementDate: string): Promise<void> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] ?? "");
    r.onerror = () => reject(new Error("Could not read the file."));
    r.readAsDataURL(file);
  });
  const res = await fetch(`${API_BASE_URL}/shops/${encodeURIComponent(shopNo)}/agreement-document`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({ fileName: file.name, fileDataBase64: base64, agreementNumber, agreementDate }),
  });
  if (!res.ok) {
    const b = await res.json().catch(() => ({}));
    throw new Error((b as { error?: string }).error || "Could not upload the agreement.");
  }
}

export async function fetchShopAgreementDocumentRegister(q?: string): Promise<ShopAgreementDocumentRegisterRow[]> {
  const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
  const res = await fetch(`${API_BASE_URL}/admin/shop-agreement-documents${qs}`, { headers: authHeaders() });
  if (!res.ok) throw new Error("Could not load the agreement documents.");
  return ((await res.json()) as { documents: ShopAgreementDocumentRegisterRow[] }).documents;
}
