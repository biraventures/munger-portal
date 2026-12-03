import { getOperatorToken } from "./auth";
import { prepareUpload } from "./upload-limits";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_PROPERTY_TAX_API_URL || "http://localhost:4000/api/v1";

function operatorAuthHeaders(): HeadersInit {
  const token = getOperatorToken();
  if (!token) throw new Error("Not logged in — please log in again.");
  return { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };
}

export type TradeLicenseApplicationType = "new" | "renewal";
export type TradeLicenseEntityType = "fully_owned" | "partnership" | "pvt_limited" | "public_ltd";
export type TradeLicenseAreaOwnership = "self_owned" | "rented";
export type TradeLicenseTurnoverBracket = "upto_10L" | "above_10L";

export interface TradeLicenseApplicationInput {
  applicationType: TradeLicenseApplicationType;
  bplProofAttached: boolean;
  applicantName: string;
  relationType?: string | null;
  relationName?: string | null;
  entityName: string;
  entityNameHindi?: string | null;
  entityType?: TradeLicenseEntityType | null;
  completeAddress: string;
  holdingNo?: string | null;
  /** The trade licence notice the business received, if any - credits the application to that Tax Collector. */
  noticeNo?: string | null;
  holdingReceiptAttached: boolean;
  typeOfBusiness?: string | null;
  durationYears: number;
  tanOrGstrNumber?: string | null;
  panNumber?: string | null;
  mobile?: string | null;
  email?: string | null;
  commercialAreaSqft?: number | null;
  areaOwnership?: TradeLicenseAreaOwnership | null;
  houseownerName?: string | null;
  annualTurnoverBracket?: TradeLicenseTurnoverBracket | null;
  isBpl?: boolean | null;
  isGstRegistered?: boolean | null;
  firmPanNumber?: string | null;
  businessCategory?: string | null;
  isNnmShop?: boolean | null;
  nnmShopNo?: string | null;
  documents?: { id: string; token: string }[];
}

/**
 * Type of business - the non-residential holding use types (the value is the exact wording used on property records,
 * so a licence can later be matched to its holding), plus Others.
 */
export const BUSINESS_CATEGORIES: { value: string; label: string }[] = [
  {
    value: "cottage industry/shop(upto 500 sq ft)/Godown(below 1000 sq ft)",
    label: "Cottage industry / shop (up to 500 sq ft) / godown (below 1000 sq ft)",
  },
  {
    value: "shops(250 sq ft and above), showroom, shopping mall, cinema, multiplex, dispensary, lab, restaurant, guest house",
    label: "Shop (250 sq ft and above), showroom, mall, cinema, dispensary, lab, restaurant, guest house",
  },
  { value: "Hotel, bar, club, healthclub, marriage hall", label: "Hotel, bar, club, health club, marriage hall" },
  {
    value: "commercial office, financial institutions, banks, insurance office, pvt hospitaland nursing home",
    label: "Commercial office, bank, financial institution, insurance office, private hospital / nursing home",
  },
  { value: "industry, workshop, storage, godown, warehouse", label: "Industry, workshop, storage, godown, warehouse" },
  { value: "commercial est. , State and Central undertakings", label: "Commercial establishment, State / Central undertaking" },
  { value: "Coaching classes, guidance and training centres and their hostels", label: "Coaching class, guidance / training centre and hostel" },
  {
    value: "pvt school, pvt college, pvt research institutes,other pvt institutes and their hostels",
    label: "Private school, college, research or other institute and hostel",
  },
  { value: "Others", label: "Others" },
];

export function businessCategoryLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return BUSINESS_CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export type TradeLicenseDocType = "holding_receipt" | "bpl_proof" | "gstr_3b" | "pan_applicant" | "pan_firm" | "shop_photo" | "premises_agreement";

export interface TradeLicenseDocument {
  id: string;
  doc_type: TradeLicenseDocType;
  label: string;
  file_name: string;
  mime_type: string;
  size_bytes: string;
  uploaded_at: string;
}

/**
 * Uploads one document before the application is submitted; returns the {id, token} the submission must carry.
 * A photo is shrunk to at most 750 KB first; a PDF must be at most 2 MB.
 */
export async function uploadTradeLicenseDocument(file: File, docType: TradeLicenseDocType): Promise<{ id: string; token: string }> {
  const { blob: body, name, type } = await prepareUpload(file);
  const res = await fetch(`${API_BASE_URL}/trade-license-applications/documents?type=${docType}&fileName=${encodeURIComponent(name)}`, {
    method: "POST",
    headers: { "Content-Type": type || "application/octet-stream" },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || (res.status === 413 ? "The file is too large." : `Upload failed (error ${res.status}).`));
  return { id: String(json.id), token: json.token };
}

/** Operator only - opens an uploaded document in a new tab. */
export async function openOperatorTradeLicenseDocument(applicationId: number, docId: string): Promise<void> {
  const token = getOperatorToken();
  if (!token) throw new Error("Not logged in — please log in again.");
  await openBlob(`${API_BASE_URL}/trade-license-applications/${applicationId}/documents/${docId}`, token);
}

/** Fetches a file with the login token and shows it in a new tab. */
export async function openBlob(url: string, token: string): Promise<void> {
  const win = window.open("", "_blank");
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    win?.close();
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not open the document.");
  }
  const objectUrl = URL.createObjectURL(await res.blob());
  if (win) win.location.href = objectUrl;
  else window.location.href = objectUrl;
}

export interface SubmitResult {
  applicationId: number;
  applicationNumber: string;
  status: "pending";
}

/** Public — a citizen applying directly, no login required. */
export async function submitPublicTradeLicenseApplication(input: TradeLicenseApplicationInput): Promise<SubmitResult> {
  const res = await fetch(`${API_BASE_URL}/trade-license-applications/public`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not submit application.");
  }
  return res.json();
}

/** Operator only — recording an application that was received offline (on paper). */
export async function submitOperatorTradeLicenseApplication(input: TradeLicenseApplicationInput): Promise<SubmitResult> {
  const res = await fetch(`${API_BASE_URL}/trade-license-applications`, {
    method: "POST",
    headers: operatorAuthHeaders(),
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not submit application.");
  }
  return res.json();
}

export interface RenewalAutofill {
  found: boolean;
  applicantName?: string;
  relationType?: string | null;
  relationName?: string | null;
  email?: string | null;
  entityName?: string;
  entityNameHindi?: string | null;
  entityType?: string | null;
  typeOfBusiness?: string | null;
  completeAddress?: string;
  commercialAreaSqft?: string | null;
  areaOwnership?: string | null;
  houseownerName?: string | null;
  tanOrGstrNumber?: string | null;
  panNumber?: string | null;
  firmPanNumber?: string | null;
  businessCategory?: string | null;
  isGstRegistered?: boolean | null;
  isNnmShop?: boolean | null;
  nnmShopNo?: string | null;
  previousApplicationId?: number;
}

/** Public — prefills a renewal form from the last application on file for a holding number. */
export async function fetchRenewalAutofill(holdingNo: string, mobile: string): Promise<RenewalAutofill> {
  const res = await fetch(`${API_BASE_URL}/trade-license-applications/renewal-autofill?holdingNo=${encodeURIComponent(holdingNo)}&mobile=${encodeURIComponent(mobile)}`);
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body && typeof body.error === "string" && body.error) || "Could not check for existing records.");
  }
  return res.json();
}

export interface TradeLicenseApplicationDetail {
  application: {
    id: number;
    application_number: string;
    application_type: TradeLicenseApplicationType;
    applicant_name: string;
    relation_type: string | null;
    relation_name: string | null;
    mobile: string | null;
    email: string | null;
    entity_name: string;
    entity_name_hindi: string | null;
    entity_type: TradeLicenseEntityType | null;
    type_of_business: string | null;
    complete_address: string;
    holding_no: string | null;
    commercial_area_sqft: string | null;
    area_ownership: TradeLicenseAreaOwnership | null;
    houseowner_name: string | null;
    duration_years: number | null;
    annual_turnover_bracket: TradeLicenseTurnoverBracket | null;
    tan_or_gstr_number: string | null;
    pan_number: string | null;
    bpl_proof_attached: boolean;
    holding_receipt_attached: boolean;
    status: "pending" | "approved" | "rejected";
    current_stage: string;
    requested_by: string;
    /** "notice" = came in against a Tax Collector's notice (credited to him); "automatic" = no notice. */
    source?: "notice" | "automatic";
    tl_notice_no?: string | null;
    credited_collector_name?: string | null;
    requested_at: string;
    reviewed_by: string | null;
    reviewed_role: string | null;
    reviewed_at: string | null;
    review_notes: string | null;
    is_bpl: boolean | null;
    is_gst_registered: boolean | null;
    firm_pan_number: string | null;
    business_category: string | null;
    is_nnm_shop: boolean | null;
    nnm_shop_no: string | null;
    license_issued_on: string | null;
    license_valid_till: string | null;
    /** TLA_____ (turnover up to Rs 10 lakh) / TLB_____ (above), given at final approval. */
    license_number?: string | null;
  };
  documents?: TradeLicenseDocument[];
  checklist: {
    id: number;
    application_id: number;
    document_name: string;
    submitted: boolean;
    comments: string | null;
    checked_by: string | null;
    checked_at: string | null;
  }[];
  approvalHistory: {
    id: number;
    stage: string;
    decision: "approved" | "rejected";
    admin_display_name: string;
    notes: string | null;
    decided_at: string;
  }[];
}

/** Operator only — find an application by its citizen-visible number, to manage its document checklist. */
export async function fetchTradeLicenseApplicationByNumber(applicationNumber: string): Promise<TradeLicenseApplicationDetail> {
  const res = await fetch(`${API_BASE_URL}/trade-license-applications/by-number/${encodeURIComponent(applicationNumber)}`, {
    headers: operatorAuthHeaders(),
  });
  if (res.status === 404) throw new Error(`No application found with number ${applicationNumber}.`);
  if (!res.ok) throw new Error("Could not load this application.");
  return res.json();
}

/** Operator only — tick/untick a document as submitted, with a comment. */
export async function updateChecklistItem(
  checklistItemId: number,
  submitted: boolean,
  comments: string | null,
): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/trade-license-applications/checklist/${checklistItemId}`, {
    method: "PUT",
    headers: operatorAuthHeaders(),
    body: JSON.stringify({ submitted, comments }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not update checklist item.");
  }
}
/** The details on a trade licence notice, from the signed link in its QR code - to fill in the application form. */
export interface NoticePrefill {
  noticeNo: string;
  applicantName: string;
  entityName: string;
  completeAddress: string;
  holdingNo: string;
  mobile: string;
  /** An application already made against this notice. */
  alreadyApplied: string | null;
}

export async function fetchNoticePrefill(notice: string, sig: string): Promise<NoticePrefill> {
  const res = await fetch(
    `${API_BASE_URL}/trade-license-applications/notice-prefill?notice=${encodeURIComponent(notice)}&sig=${encodeURIComponent(sig)}`,
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Could not read the notice.");
  return body as NoticePrefill;
}
