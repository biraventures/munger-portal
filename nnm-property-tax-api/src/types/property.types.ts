export type WaterConnectionStatus = "multiple" | "single_wtp" | "single_submersible" | "connected_no_water" | "none";

export interface PropertyRow {
  holding_no: string;
  /** Flagged after an owner objection - no demand, no payment, hidden from public search. See propertyDispute.service.ts. */
  is_disputed: boolean;
  dispute_remarks: string | null;
  /** Name of the data set this holding was created from (bulk upload) - see migration 108. */
  data_source: string | null;
  old_holding_no: string | null;
  old_pid: string | null;
  khesra_no: string | null;
  survey_sheet_no: string | null;
  khata_no: string | null;
  aadhaar_number: string | null;
  owner_name: string;
  relation_type: string | null;
  relation_name: string | null;
  mobile_no: string | null;
  area_sqft: string; // numeric columns come back as strings from `pg` — parse with Number()/num_()
  address: string;
  ward: string | null;
  zone: string | null;
  pincode: string | null;
  assessment_year: string;
  road_type: "PMR" | "MR" | "OR";
  vacant_area_sqft: string;
  rain_water_harvesting: boolean;
  solar_rooftop: boolean;
  arrear_tax: string;
  solid_waste_charge_type: string | null;
  solid_waste_months: number;
  /** User charge paid through this assessment year (migration 124). NULL = unknown: treated as paid till 2025-2026. */
  solid_waste_paid_till_year?: string | null;
  solid_waste_charge: string;
  /** Registered as a Bulk Waste Generator (SPCB) - solid waste user charge is not levied (migration 098). */
  is_bwg: boolean;
  /** Holding is in a slum area (migration 115). The below-250-sqft relief applies only to slum holdings. */
  is_slum: boolean;
  /** Exempt from holding tax from tax_exempt_from_year onward (migration 118). Solid waste user charge still applies. */
  is_tax_exempt?: boolean;
  tax_exempt_category?: string | null;
  tax_exempt_order_no?: string | null;
  tax_exempt_order_date?: string | null; // YYYY-MM-DD
  tax_exempt_from_year?: string | null; // YYYY-YYYY
  tax_exempt_remarks?: string | null;
  tax_exempt_order_doc_id?: string | null;
  penal_charge: string;
  water_charge: string;
  boring_charge: string;
  form_fee: string;
  misc_cost: string;
  misc_cost_reason: string | null;
  misc_rebate: string;
  misc_rebate_reason: string | null;
  penalty: string;
  outstanding_demand: string;
  arv: string;
  /** Notional ARV of vacant land (tax x 100/9), stored separately from the built-up `arv`. */
  vacant_arv: string;
  tax_payable: string;
  holding_creation_year: string;
  tax_paid_till_year: string | null;
  present_holding_name: string | null;
  present_category: string | null;
  created_by: string;
  created_date: Date;
  last_modified_by: string | null;
  last_modified_date: Date | null;
  survey_status: "to_be_surveyed" | "surveyed" | null;
  /** Missing total area and/or floors - tax collection blocked until resurveyed (migration 123). */
  resurvey_required?: boolean;
  resurvey_reason?: string | null;
  surveyor_name: string | null;
  surveyor_id_number: string | null;
  survey_date: string | null;
  /** GPS of the holding (migration 101); numeric comes back as string from pg. */
  latitude: string | null;
  longitude: string | null;
  /** Tap water connection, recorded by a Tax Collector (migration 103). */
  water_connection_status: WaterConnectionStatus | null;
  water_connection_count: number | null;
  collector_details_by: string | null;
  collector_details_at: Date | null;
}

export interface FloorRow {
  id: number;
  holding_no: string;
  floor_label: string;
  buildup_sqft: string;
  const_type: "RCC" | "Asbestos" | "Other";
  usage_type: string;
  occupancy: "self" | "rented";
  year_built: string | null;
  closing_year: string | null;
  floor_arv: string;
  floor_tax: string;
}

export interface TaxHistoryStageRow {
  id: number;
  holding_no: string;
  period_of_assessment: string;
  start_year_used: number;
  closing_year: number;
  arv_in_period: string;
  tax_rate_in_period: string;
  annual_tax_amount: string;
  years_count: number;
  total_amount: string;
  override_reason: string | null;
  override_remarks: string | null;
  added_by: string;
  added_date: Date;
  auto_generated: boolean;
}

export interface FloorBreakdownEntry {
  floor: string;
  demolished?: boolean;
  area?: number;
  constType?: string;
  usage?: string;
  occupancy?: string;
  category?: string;
  rate?: number;
  useFactor?: number;
  occFactor?: number;
  floorArv?: string;
  floorTax?: string;
  error?: string | null;
}

export interface TaxCalculationResult {
  arv: string;
  arvBuilt: string;
  baseTax: string;
  rebate: string;
  rebateReason: string;
  currentTax: string;
  netTax: string;
  breakdown: FloorBreakdownEntry[];
  vacant: {
    declaredArea: string;
    taxableArea: string;
    groundFloorBuiltArea: string;
    totalPlotArea: string;
    rate: number;
    tax: string;
    /** Notional ARV of the vacant land = tax x 100/9 (display only). Absent on older frozen notices. */
    arv?: string;
  };
}

/**
 * A frozen copy of the floor-wise breakdown as it appeared on a demand
 * notice/receipt at the moment it was generated — stored as JSONB on
 * demand_notices/transactions (migration 086) so a reprint can show the
 * same per-floor table originally shown, unaffected by later floor
 * edits. `collapsed`/`groundFloorBuiltArea` mirror the same
 * reverse-solved-area fallback the live notice/receipt views use (see
 * notice-view.tsx/receipt-view.tsx): when true, the original document
 * showed a single "Total Built-up Area" line instead of `rows`, because
 * the per-floor split couldn't be shown without looking like an error.
 */
export interface FrozenFloorBreakdown {
  collapsed: boolean;
  groundFloorBuiltArea: string;
  rows: FloorBreakdownEntry[];
}

export interface RebateOrLateFeeResult {
  rebate: number;
  lateFee: number;
  net: number;
}

export interface ArrearsSummary {
  totalPending: number;
  penalty: number;
  stagesConsidered: number;
  note: string;
}

export interface PropertySearchResult {
  found: boolean;
  message?: string;
  property?: PropertyRow & {
    currentTax: string;
    rebate: string;
    arv: string;
    builtArv: string;
    vacantTax: string;
    vacantRate: number;
    declaredVacantArea: string;
    taxableVacantArea: string;
    groundFloorBuiltArea: string;
    solidWasteCharge: string;
    currentYearTiming: RebateOrLateFeeResult;
	currentCyclePaid: boolean;
    paidThroughYear: string | null;
    pendingArrearsTotal: string;
	autoPenalty: string;
    totalPayable: string;
    /** Live unsettled demand notices - so a lookup never reads as plain "no dues" while one is outstanding. */
    /** True when the holding is not a Bulk Waste Generator and has no recognised solid waste user type on record. */
    solidWasteTypeMissing: boolean;
    /** True when the user charge is above ₹1,000 a year - only then may it be left out of a payment. */
    userChargeOptional: boolean;
    pendingDemandNotices: { demandNo: string; noticeDate: Date; assessmentYear: string | null; totalAmountDemanded: string }[];
    /** Public search only: why online payment is not available (documents not yet uploaded); null when it is. */
    onlinePaymentBlockedReason?: string | null;
    /** Why no demand notice / payment can be taken now (a pending year has no assessment - e.g. pre-2011 ARV); null when fine. */
    paymentHold?: string | null;
    /** A property discrepancy reported on the holding is not yet resolved - no tax is collected meanwhile. */
    discrepancyPending?: boolean;
  };
  floors?: FloorRow[];
  taxCalc?: TaxCalculationResult;
  taxHistory?: TaxHistoryStageRow[];
  arrears?: ArrearsSummary;
}

export type MigratedHoldingSurveyStatus =
  | "pending_assignment"
  | "assigned_to_surveyor"
  | "assigned_to_tax_surveyor"
  | "forwarded_to_operator"
  | "pending_verification"
  | "verified_by_tax_daroga"
  | "finalized";

export interface MigratedHoldingSurveyEventRow {
  id: number;
  holding_no: string;
  event_type: string;
  actor_username: string | null;
  actor_display_name: string | null;
  actor_role: string | null;
  notes: string | null;
  created_at: string;
}

export interface MigratedHoldingSurveyRow {
  id: number;
  holding_no: string;
  ward: string | null;
  status: MigratedHoldingSurveyStatus;
  old_arv_pre_1996: string | null;
  old_arv_1997_2010: string | null;
  old_arv_2011_2020: string | null;
  old_last_payment_year: string | null;
  old_tax_status: string | null;
  old_remarks: string | null;
  assigned_by_username: string | null;
  assigned_by_display_name: string | null;
  assigned_by_role: "deputy_commissioner" | "city_manager" | null;
  assigned_to_tax_daroga_username: string | null;
  assigned_to_tax_daroga_display_name: string | null;
  assigned_to_tax_surveyor_username: string | null;
  assigned_to_tax_surveyor_display_name: string | null;
  assigned_to_tax_surveyor_at: string | null;
  revision_count: number;
  assigned_at: string | null;
  surveyor_name: string | null;
  surveyor_id_number: string | null;
  survey_date: string | null;
  surveyor_recorded_at: string | null;
  operator_entered_by: string | null;
  operator_entered_at: string | null;
  tax_daroga_verified_by: string | null;
  tax_daroga_verified_at: string | null;
  final_verified_by_username: string | null;
  final_verified_by_display_name: string | null;
  final_verified_by_role: "deputy_commissioner" | "city_manager" | null;
  final_verified_at: string | null;
  created_by: string;
  created_date: string;
}

export interface PropertyResurveyFlagRow {
  id: number;
  holding_no: string;
  flagged_by_username: string;
  flagged_by_display_name: string;
  remarks: string;
  flagged_at: string;
  status: "open" | "reviewed" | "dismissed";
  reviewed_by_username: string | null;
  reviewed_by_display_name: string | null;
  reviewed_at: string | null;
  review_notes: string | null;
}
