import type { FloorChangeSpec, FloorSnapshot } from "../utils/floorTimeline";
export interface FloorInput {
  floorLabel: string;
  buildupSqft: number;
  constType: "RCC" | "Asbestos" | "Other";
  usageType: string;
  occupancy: "self" | "rented";
  yearBuilt?: string | null;
  closingYear?: string | null;
  /** Floor changes: the recorded floor this row comes from (several rows, same source = the floor was split). */
  source?: FloorSnapshot | null;
  /** Floor changes: how this row's change applies - from a year (past kept) or a correction. */
  change?: FloorChangeSpec | null;
}

/**
 * How a change to the floors (use, construction, area, floors added / removed) is to be applied:
 *  - from_year: it really changed from `effectiveYear` - earlier years keep the old floors (timeline);
 *  - correction: the record was always wrong - the floors are replaced for every year.
 */
export interface FloorChangeInput {
  /** Per-floor statements (each row's `change`, plus `removed`). Older requests have one kind for the whole edit. */
  mode?: "per_floor";
  kind?: "from_year" | "correction";
  effectiveYear?: string | null;
  reason: string;
  /** Recorded floors removed: from which year they no longer exist, or a correction (never existed). */
  removed?: { floor: FloorSnapshot; kind: "from_year" | "correction"; effectiveYear?: string | null }[];
}

export interface TaxExemptionInput {
  isExempt: boolean;
  category?: string | null;
  orderNo?: string | null;
  orderDate?: string | null; // YYYY-MM-DD
  fromYear?: string | null; // YYYY-YYYY
  remarks?: string | null;
  orderDocId?: string | null;
}

export interface PropertySaveInput {
  oldHoldingNo?: string | null;
  oldPid?: string | null;
  khesraNo?: string | null;
  surveySheetNo?: string | null;
  khataNo?: string | null;
  aadhaarNumber?: string | null;
  /** Field reports only: the original owner has died, so the Aadhaar number is not required. */
  ownerDeceased?: boolean;
  /** Field reports only: the owner does not agree to give Aadhaar details, so the number is not required. */
  aadhaarRefused?: boolean;
  /** Old (MUNG-MIG-) holding survey only: the owner refused to give the old tax receipt, so the tax paid till year stays
   *  as it is (a survey with the receipt states the year from it). */
  receiptRefused?: boolean;
  /** Required whenever the floors change (see FloorChangeInput). */
  floorChange?: FloorChangeInput | null;
  /** Operator's change request only, not stored in proposed_data: photo of the premises (required for a use change). */
  premisesPhotoBase64?: string | null;
  premisesPhotoMimeType?: string | null;
  ownerName: string;
  relationType?: "S/O" | "D/O" | "W/O" | "C/O" | null;
  relationName?: string | null;
  mobileNo?: string | null;
  areaSqft: number;
  address: string;
  ward?: string | null;
  zone?: string | null;
  pincode?: string | null;
  assessmentYear: string;
  roadType: "PMR" | "MR" | "OR";
  vacantAreaSqft?: number;
  rainWaterHarvesting?: boolean;
  arrearTax?: number;
  solidWasteChargeType?: string | null;
  solidWasteMonths?: number;
  /** User charge paid through this assessment year, e.g. "2023-2024". undefined = keep stored; null/"" = unknown (charged from 2026-27). */
  solidWastePaidTillYear?: string | null;
  /** Registered as a Bulk Waste Generator - no solid waste user charge. */
  isBwg?: boolean;
  isSlum?: boolean;
  /**
   * Holding tax exemption. Omitted = keep whatever is stored (same rule as isSlum).
   * Can only be set on an EXISTING holding, so it always goes through the change request chain.
   */
  taxExemption?: TaxExemptionInput;
  penalCharge?: number;
  waterCharge?: number;
  boringCharge?: number;
  formFee?: number;
  miscCost?: number;
  miscCostReason?: string | null;
  miscRebate?: number;
  miscRebateReason?: string | null;
  /** Folds into current-year net tax before rebate/late-fee timing — see Code.gs's computeTotals_(). */
  penalty?: number;
  outstandingDemand?: number;
  holdingCreationYear: string;
  taxPaidTillYear?: string | null;
  presentHoldingName?: string | null;
  presentCategory?: string | null;
  floors: FloorInput[];
  /** Required when updating an existing holding — not on first creation. */
  changeBasis?: "Resurvey/Reassessment" | "New Self-Assessment" | "Mutation" | "Minor Clerical Editing" | null;
  changeReference?: string | null;
}
